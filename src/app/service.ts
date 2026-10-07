import { join } from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import type {
  ApplicationEvent,
  Config,
  DiscoveredModel,
  ModelProvider,
  Registry,
  ResultStore,
  RunOptions,
  RunPlan,
  Report,
} from "../domain/contracts.js";
import { HelmError, safeError } from "../domain/errors.js";
import { objectDigest } from "../domain/util.js";
import { executeRun, planRun } from "../benchmarks/runner.js";
import { makeReport } from "../benchmarks/score.js";
import { selectSuites } from "../benchmarks/selector.js";
import { createProviders, FakeProvider, discovered } from "../providers/index.js";
import { LocalRegistry } from "../registry/index.js";
import { SqliteStore } from "../storage/index.js";
import { loadConfig, saveConfig } from "../config/config.js";
import { htmlReport, markdownReport, publicReport } from "../reports/render.js";

export class HelmService {
  private cachedModels: DiscoveredModel[] = [];
  private ready: Promise<void> | undefined;
  private backgroundUpdate: Promise<{ checked: boolean; message: string }> | undefined;
  private readonly updateAbort = new AbortController();
  constructor(
    readonly config: Config,
    readonly providers: ModelProvider[],
    readonly registry: Registry,
    readonly store: ResultStore,
    private readonly fixture = false,
  ) {}
  get demo(): boolean {
    return this.fixture;
  }
  get platform(): "codex" | "direct" | "fixture" {
    return this.fixture
      ? "fixture"
      : this.providers.some((provider) => provider.id === "codex")
        ? "codex"
        : "direct";
  }
  private initialize() {
    this.ready ??= this.store.initialize().then(async () => {
      await this.store.recoverInterrupted();
    });
    return this.ready;
  }
  async models() {
    const warnings: string[] = [];
    const results = await Promise.all(
      this.providers.map(async (provider) => {
        try {
          const models = await provider.discover();
          if (provider.id === "opencode")
            warnings.push(
              "OpenCode execution and default catalog subprocess are disabled until plugin/config isolation is verified.",
            );
          return models;
        } catch (error) {
          warnings.push(`${provider.id}: ${safeError(error).code}`);
          return [];
        }
      }),
    );
    this.cachedModels = results.flat();
    return { models: this.cachedModels, warnings };
  }
  async probe(modelKey: string, signal: AbortSignal) {
    const slash = modelKey.indexOf("/");
    const providerId = modelKey.slice(0, slash);
    const modelId = modelKey.slice(slash + 1);
    if (slash < 1 || !modelId)
      throw new HelmError("InvalidInput", "Model must use provider/model-id.");
    const provider = this.providers.find((entry) => entry.id === providerId);
    if (!provider) throw new HelmError("ProviderUnavailable", "Unknown provider.");
    const model =
      this.cachedModels.find((entry) => `${entry.provider}/${entry.modelId}` === modelKey) ??
      discovered(
        providerId,
        modelId,
        { modelId },
        providerId === "ollama"
          ? new URL(this.config.ollamaUrl).hostname === "127.0.0.1"
          : providerId === "lmstudio"
            ? new URL(this.config.lmstudioUrl).hostname === "127.0.0.1"
            : false,
        providerId === "codex"
          ? "codex-harness"
          : providerId === "opencode"
            ? "opencode-harness"
            : this.fixture
              ? "fixture"
              : "direct",
      );
    const result = await provider.probe(model, signal);
    this.cachedModels = [
      ...this.cachedModels.filter((entry) => `${entry.provider}/${entry.modelId}` !== modelKey),
      result,
    ];
    return result;
  }
  propose(task: string) {
    return selectSuites(task);
  }
  async plan(
    suites: string[],
    modelKeys: string[],
    options: RunOptions,
    generationIds?: string[],
  ): Promise<RunPlan> {
    if (!modelKeys.length)
      throw new HelmError("InvalidInput", "Select explicit models with --model provider/id.");
    if (this.config.offline && options.allowRemote) options = { ...options, allowRemote: false };
    const generations = await this.registry.resolve(suites, generationIds);
    if (modelKeys.some((key) => key.startsWith("codex/")) && !this.cachedModels.length)
      await this.models();
    const models = modelKeys.map((key) => {
      const existing = this.cachedModels.find(
        (model) => `${model.provider}/${model.modelId}` === key,
      );
      if (existing) return existing;
      const split = key.indexOf("/");
      const provider = key.slice(0, split);
      const modelId = key.slice(split + 1);
      if (split < 1 || !modelId || !this.providers.some((adapter) => adapter.id === provider))
        throw new HelmError("InvalidInput", `Unknown provider or invalid model selection: ${key}`);
      if (provider === "codex")
        throw new HelmError(
          "ModelCatalogOnly",
          "The selected Codex model was not discovered. Refresh models or check platform setup.",
          { provider },
        );
      const localUrl =
        provider === "ollama"
          ? this.config.ollamaUrl
          : provider === "lmstudio"
            ? this.config.lmstudioUrl
            : null;
      const isLocal = this.fixture
        ? true
        : localUrl
          ? ["localhost", "127.0.0.1", "[::1]"].includes(new URL(localUrl).hostname)
          : false;
      return discovered(
        provider,
        modelId,
        { modelId },
        isLocal,
        provider === "codex"
          ? "codex-harness"
          : provider === "opencode"
            ? "opencode-harness"
            : this.fixture
              ? "fixture"
              : "direct",
      );
    });
    return planRun(generations, models, options);
  }
  async run(
    plan: RunPlan,
    signal: AbortSignal,
    onEvent?: (event: ApplicationEvent) => void,
  ): Promise<Report> {
    await this.initialize();
    const adapters = this.fixture
      ? this.providers
      : createProviders(this.config, {
          allowRemote: plan.options.allowRemote,
          platform: this.providers.some((provider) => provider.id === "codex") ? "codex" : "direct",
        });
    const run = await executeRun(
      plan,
      adapters,
      this.store,
      signal,
      onEvent,
      this.config.retainResponses,
    );
    const report = makeReport(run);
    await this.store.recordRecommendation(run.id, report.recommendation);
    return report;
  }
  async history() {
    await this.initialize();
    return this.store.listRuns();
  }
  async results(id: string): Promise<Report> {
    await this.initialize();
    const run = id === "latest" ? (await this.store.listRuns(1))[0] : await this.store.getRun(id);
    if (!run) throw new HelmError("InvalidInput", "Run not found. Use history to list saved runs.");
    const report = makeReport(run);
    const recorded = await this.store.getRecommendation(run.id, "1.0");
    if (recorded) report.recommendation = recorded;
    return report;
  }
  async compare(ids: string[]) {
    if (ids.length < 2 || ids.length > 8)
      throw new HelmError("InvalidInput", "Compare needs between two and eight run IDs.");
    const reports = await Promise.all(ids.map((id) => this.results(id)));
    const first = reports[0]!;
    const anchors = first.run.generations.flatMap((generation) =>
      generation.tasks.filter((task) => task.role === "anchor").map(objectDigest),
    );
    const common = anchors.filter((hash) =>
      reports.every(
        (report) =>
          report.run.trials.some((trial) => trial.taskDigest === hash) &&
          report.run.generations.some((generation) =>
            generation.tasks.some((task) => task.role === "anchor" && objectDigest(task) === hash),
          ),
      ),
    );
    if (!common.length)
      throw new HelmError("IncompatibleComparison", "Runs share no identical anchors.");
    const fingerprints = reports.map((report) =>
      JSON.stringify({
        models: report.run.models
          .map((model) => ({
            key: `${model.provider}/${model.modelId}`,
            snapshot: model.snapshot,
            harness: model.harness,
            adapterVersion: model.adapterVersion,
          }))
          .sort((a, b) => a.key.localeCompare(b.key)),
        repeats: report.run.options.repeats,
        output: report.run.options.maxOutputTokens,
        reasoningEffort: report.run.options.reasoningEffort ?? null,
        parameters: [
          ...new Set(
            report.run.trials
              .filter((trial) => common.includes(trial.taskDigest) && trial.status === "valid")
              .map((trial) =>
                JSON.stringify({
                  model: `${trial.provider}/${trial.modelId}`,
                  comparison: trial.parameters.comparison ?? null,
                }),
              ),
          ),
        ].sort(),
        concurrency: report.run.options.concurrency,
        timeoutMs: report.run.options.timeoutMs,
        deadlineMs: report.run.options.deadlineMs,
      }),
    );
    if (new Set(fingerprints).size !== 1)
      throw new HelmError(
        "IncompatibleComparison",
        "Trend comparison requires matching model snapshots, harnesses, repeats and request conditions.",
      );
    return {
      schemaVersion: "1.0",
      mode: "shared-anchors",
      commonTasks: common.length,
      warnings: [
        "Only identical scheduled shared anchors are compared; changing dynamic tasks are excluded.",
        "Model identity snapshots do not prove immutable server-side model revisions unless supplied by the provider.",
      ],
      reports: reports.map((report) =>
        publicReport(
          makeReport({
            ...report.run,
            trials: report.run.trials.filter((trial) => common.includes(trial.taskDigest)),
            environment: {
              ...report.run.environment,
              requestedTrialCountPerModel: common.length * report.run.options.repeats,
            },
          }),
        ),
      ),
    };
  }
  async doctor() {
    const health = await Promise.all(
      this.providers.map(async (provider) => ({
        provider: provider.id,
        ...(await provider.health()),
      })),
    );
    return {
      runtime: process.version,
      supportedRuntime: Number(process.versions.node.split(".")[0]) === 24,
      dataDir: this.config.dataDir,
      offline: this.config.offline,
      registryConfigured: Boolean(this.config.registryUrl),
      registryGenerations: (await this.registry.list()).map((generation) => generation.id),
      providers: health,
      liveIntegration: "unverified unless separately tested",
      fixture: this.fixture,
      sqlite: "worker adapter; basic initialization checked on first persistence operation",
    };
  }
  async update(action: "check" | "apply", signal?: AbortSignal) {
    const result =
      action === "check" ? await this.registry.check(signal) : await this.registry.apply(signal);
    if (action === "apply" && "installed" in result && result.installed) {
      await this.initialize();
      await this.store.saveRegistry(result.release!, await this.registry.list());
    }
    return result;
  }
  autoUpdate(): Promise<{ checked: boolean; message: string }> {
    this.backgroundUpdate ??= this.performAutoUpdate().catch((error) => ({
      checked: false,
      message: safeError(error).code,
    }));
    return this.backgroundUpdate;
  }
  private async performAutoUpdate(): Promise<{ checked: boolean; message: string }> {
    if (!this.config.autoUpdate || this.config.offline || !this.config.registryUrl)
      return {
        checked: false,
        message: "Automatic updates inactive: offline, disabled, or registry unconfigured.",
      };
    const statePath = join(this.config.dataDir, "update-check.json");
    let last = 0;
    try {
      last = JSON.parse(await readFile(statePath, "utf8")).checkedAt;
    } catch {
      /* First check. */
    }
    if (Date.now() - last < this.config.updateIntervalHours * 3600000)
      return { checked: false, message: "Daily update interval not reached." };
    await mkdir(this.config.dataDir, { recursive: true });
    await writeFile(statePath, JSON.stringify({ checkedAt: Date.now() }), { mode: 0o600 });
    try {
      const result = await this.update(
        "apply",
        AbortSignal.any([this.updateAbort.signal, AbortSignal.timeout(20000)]),
      );
      return { checked: true, message: JSON.stringify(result) };
    } catch (error) {
      return { checked: true, message: safeError(error).code };
    }
  }
  async close() {
    this.updateAbort.abort();
    await this.backgroundUpdate;
    await this.store.close();
  }
  async configure(changes: Partial<Config>): Promise<Config> {
    const next = await loadConfig({ ...this.config, ...changes, dataDir: this.config.dataDir });
    await saveConfig(next);
    Object.assign(this.config, next);
    this.cachedModels = [];
    return next;
  }
  async exportReport(id: string, format: "json" | "markdown" | "html"): Promise<{ path: string }> {
    const report = publicReport(await this.results(id));
    const content =
      format === "markdown"
        ? markdownReport(report)
        : format === "html"
          ? htmlReport(report)
          : `${JSON.stringify(report, null, 2)}\n`;
    const directory = join(this.config.dataDir, "reports");
    await mkdir(directory, { recursive: true });
    const name = report.run.id.replace(/[^a-z0-9-]/gi, "_");
    const path = join(
      directory,
      `${name}-${Date.now()}.${format === "markdown" ? "md" : format === "html" ? "html" : "json"}`,
    );
    await writeFile(path, content, { flag: "wx", mode: 0o600 });
    return { path };
  }
}
export async function createService(
  config: Config,
  options: { fixture?: boolean; allowRemote?: boolean; platform?: "codex" | "direct" } = {},
): Promise<HelmService> {
  const registry = new LocalRegistry(config);
  const providers = options.fixture
    ? [
        new FakeProvider(
          (request) => {
            const task = fixtureTasks.find((entry) => entry.prompt === request.prompt);
            if (!task) return "OK";
            if (
              request.model.modelId === "baseline" &&
              Number.parseInt(objectDigest(task).slice(0, 2), 16) % 2 === 0
            )
              return "incorrect synthetic fixture";
            if (task.evaluator.type === "exact") return task.evaluator.expected;
            if (task.evaluator.type === "json") return JSON.stringify(task.evaluator.expected);
            return task.evaluator.includes.join(" ");
          },
          ["reference", "baseline"],
        ),
      ]
    : createProviders(config, { allowRemote: options.allowRemote, platform: options.platform });
  const fixtureTasks = options.fixture
    ? (await registry.list()).flatMap((generation) => generation.tasks)
    : [];
  return new HelmService(
    config,
    providers,
    registry,
    new SqliteStore(join(config.dataDir, "history.db")),
    Boolean(options.fixture),
  );
}
