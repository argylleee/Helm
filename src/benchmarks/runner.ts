import { randomUUID } from "node:crypto";
import { cpus, totalmem, platform, release } from "node:os";
import type {
  ApplicationEvent,
  ModelProvider,
  RunPlan,
  RunRecord,
  Trial,
  DiscoveredModel,
  Generation,
  RunOptions,
  ResultStore,
} from "../domain/contracts.js";
import { runOptionsSchema, trialSchema } from "../domain/schemas.js";
import { HelmError, safeError } from "../domain/errors.js";
import { digest, objectDigest, unavailableMetric } from "../domain/util.js";
import { evaluate } from "./evaluators.js";

export function shuffle<T>(values: T[], seed: number): T[] {
  let state = seed | 0 || 1;
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    const next = (state >>> 0) % (index + 1);
    [result[index], result[next]] = [result[next]!, result[index]!];
  }
  return result;
}
export function planRun(
  generations: Generation[],
  models: DiscoveredModel[],
  input: RunOptions,
): RunPlan {
  const options = runOptionsSchema.parse(input);
  if (!models.length || models.length > 8)
    throw new HelmError("InvalidInput", "Select between one and eight models.");
  if (new Set(models.map((model) => `${model.provider}/${model.modelId}`)).size !== models.length)
    throw new HelmError("InvalidInput", "Duplicate model selection.");
  for (const model of models) {
    if (model.availability === "catalog_only" || model.availability === "unavailable")
      throw new HelmError(
        "ModelCatalogOnly",
        "Selected model is catalog-only or unavailable. Explicitly probe it first.",
        { provider: model.provider },
      );
  }
  const tasks = generations.flatMap((generation) => {
    const eligible = generation.tasks.filter(
      (task) =>
        options.mode === "mixed" ||
        task.role === (options.mode === "stable" ? "anchor" : "dynamic"),
    );
    let selected = shuffle(eligible, options.seed);
    if (options.mode === "mixed") {
      const dynamicCount = Math.min(
        Math.floor(options.taskCap / 3),
        eligible.filter((task) => task.role === "dynamic").length,
      );
      selected = [
        ...shuffle(
          eligible.filter((task) => task.role === "anchor"),
          options.seed,
        ).slice(0, options.taskCap - dynamicCount),
        ...shuffle(
          eligible.filter((task) => task.role === "dynamic"),
          options.seed,
        ).slice(0, dynamicCount),
      ];
    }
    return selected
      .slice(0, options.taskCap)
      .map((task) => ({ task, generationId: generation.id }));
  });
  if (!tasks.length || tasks.length > 128)
    throw new HelmError(
      "BudgetExceeded",
      "Selection must contain 1–128 unique tasks across suites.",
    );
  if (new Set(tasks.map(({ task }) => task.id)).size !== tasks.length)
    throw new HelmError("InvalidInput", "Selected suites contain overlapping task identities.");
  const probes = models.filter((model) => model.availability !== "callable").length;
  const requestCount = tasks.length * models.length * options.repeats + probes;
  if (requestCount > options.maxRequests)
    throw new HelmError(
      "BudgetExceeded",
      `Planned ${requestCount} requests exceeds maxRequests ${options.maxRequests}; probes count toward the budget.`,
    );
  return {
    generations,
    models,
    options,
    tasks,
    requestCount,
    warnings: [
      ...(options.profile === "quick"
        ? ["Quick preview: preliminary evidence; no definitive best-model label."]
        : []),
      ...(models.some((model) => model.isLocal !== true && model.harness !== "fixture")
        ? ["Remote or unknown-locality models require explicit authorization before execution."]
        : []),
      ...(probes
        ? [`${probes} explicit callability probes are included in the request budget.`]
        : []),
      ...(models.some((model) => model.provider === "codex")
        ? [
            "Codex uses your platform allowance. The request budget counts harness invocations; native authentication recovery HTTP attempts are not observable. Output-token and temperature controls are unsupported; timeout and response bytes remain bounded.",
          ]
        : []),
      ...(new Set(models.map((model) => model.harness)).size > 1
        ? ["Different harnesses are shown separately and cannot share a ranking."]
        : []),
    ],
  };
}
export async function executeRun(
  plan: RunPlan,
  providers: ModelProvider[],
  store: ResultStore,
  signal: AbortSignal,
  onEvent: (event: ApplicationEvent) => void = () => {},
  retainResponses = false,
): Promise<RunRecord> {
  if (
    !plan.options.allowRemote &&
    plan.models.some((model) => model.isLocal !== true && model.harness !== "fixture")
  )
    throw new HelmError(
      "NetworkDisabled",
      "Remote or unknown-locality models require explicit authorization before execution.",
    );
  const deadline = AbortSignal.timeout(plan.options.deadlineMs);
  const internalAbort = new AbortController();
  const combined = AbortSignal.any([signal, deadline, internalAbort.signal]);
  const run: RunRecord = {
    schemaVersion: "1.0",
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    finishedAt: null,
    status: "running",
    generations: plan.generations,
    models: structuredClone(plan.models),
    options: plan.options,
    runtime: process.version,
    environment: {
      os: platform(),
      release: release(),
      cpuCount: cpus().length,
      ramBytes: totalmem(),
      requestedTrialCountPerModel: plan.tasks.length * plan.options.repeats,
      execution: plan.models.every((model) => model.harness === "fixture")
        ? "synthetic fixture"
        : "provider calls",
    },
    trials: [],
    warnings: [...plan.warnings],
  };
  await store.beginRun(run);
  const emit = (event: Omit<ApplicationEvent, "schemaVersion" | "runId">) => {
    try {
      onEvent({ schemaVersion: "1.0", runId: run.id, ...event });
    } catch {
      /* Observers cannot break persistence. */
    }
  };
  emit({
    type: "benchmark.started",
    total: plan.tasks.length * plan.models.length * plan.options.repeats,
    completed: 0,
  });
  const providerMap = new Map(providers.map((provider) => [provider.id, provider]));
  const modelErrors = new Map<string, ReturnType<typeof safeError>>();
  for (const model of run.models) {
    const provider = providerMap.get(model.provider);
    const probeTimeout = AbortSignal.timeout(plan.options.timeoutMs);
    try {
      if (combined.aborted)
        throw new HelmError(
          signal.aborted ? "Cancelled" : "BudgetExceeded",
          "Run cancelled or deadline exhausted before probe.",
        );
      if (!provider) throw new HelmError("ProviderUnavailable", "Provider adapter is unavailable.");
      if (model.availability !== "callable") {
        const probeSignal = AbortSignal.any([combined, probeTimeout]);
        const probed = await provider.probe(model, probeSignal);
        if (probed.availability !== "callable")
          throw new HelmError("ProviderUnavailable", "Callability probe did not establish access.");
        Object.assign(model, probed);
      }
    } catch (error) {
      modelErrors.set(
        `${model.provider}/${model.modelId}`,
        probeTimeout.aborted && !combined.aborted
          ? { code: "RequestTimeout", message: "Callability probe timed out.", retryable: false }
          : safeError(error),
      );
    }
  }
  const jobs: Array<RunPlan["tasks"][number] & { model: DiscoveredModel; repeat: number }> = [];
  for (let repeat = 0; repeat < plan.options.repeats; repeat++)
    for (const task of shuffle(plan.tasks, plan.options.seed + repeat))
      for (const model of shuffle(run.models, plan.options.seed + repeat + jobs.length))
        jobs.push({ ...task, model, repeat });
  let cursor = 0;
  let storageFailed = false;
  const worker = async () => {
    while (cursor < jobs.length && !storageFailed) {
      const job = jobs[cursor++]!;
      const { task, model, generationId } = job;
      const trialStarted = new Date().toISOString();
      const trial: Trial = {
        runId: run.id,
        provider: model.provider,
        modelId: model.modelId,
        taskId: task.id,
        taskDigest: objectDigest(task),
        generationId,
        trialIndex: job.repeat,
        status: "failed",
        correctness: null,
        elapsedMs: 0,
        inputTokens: unavailableMetric(model.provider),
        outputTokens: unavailableMetric(model.provider),
        evidence: [],
        responseDigest: null,
        parameters: {},
        error: null,
        startedAt: trialStarted,
        finishedAt: trialStarted,
      };
      const trialClock = performance.now();
      const taskTimeout = AbortSignal.timeout(plan.options.timeoutMs);
      emit({ type: "task.started", message: `${model.provider}/${model.modelId}: ${task.id}` });
      try {
        if (combined.aborted)
          throw new HelmError(
            signal.aborted ? "Cancelled" : "BudgetExceeded",
            signal.aborted ? "Run cancelled." : "Run deadline exhausted.",
          );
        const knownError = modelErrors.get(`${model.provider}/${model.modelId}`);
        if (knownError)
          throw new HelmError(knownError.code, knownError.message, { provider: model.provider });
        const provider = providerMap.get(model.provider)!;
        const taskSignal = AbortSignal.any([combined, taskTimeout]);
        const response = await provider.generate(
          {
            model,
            prompt: task.prompt,
            ...(task.system ? { system: task.system } : {}),
            temperature: 0,
            ...(model.provider === "codex"
              ? { reasoningEffort: plan.options.reasoningEffort ?? "low" }
              : {}),
            maxOutputTokens: plan.options.maxOutputTokens,
            timeoutMs: plan.options.timeoutMs,
          },
          taskSignal,
        );
        if (taskSignal.aborted)
          throw new HelmError(
            combined.aborted ? (signal.aborted ? "Cancelled" : "BudgetExceeded") : "RequestTimeout",
            "Request cancelled, timed out, or exceeded deadline.",
          );
        if (Buffer.byteLength(response.text) > 1024 * 1024)
          throw new HelmError("BudgetExceeded", "Model response exceeds 1 MiB.");
        const result = evaluate(task, response.text);
        Object.assign(trial, {
          status: result.valid ? "valid" : "failed",
          correctness: result.correctness,
          evidence: result.evidence,
          responseDigest: digest(response.text),
          inputTokens: response.inputTokens,
          outputTokens: response.outputTokens,
          parameters: {
            ...response.parameters,
            comparison: {
              ...(response.parameters.comparison
                ? { adapter: response.parameters.comparison }
                : {}),
              requested: response.parameters.requested ?? {},
              effective: response.parameters.effective ?? null,
              unsupported: response.parameters.unsupported ?? [],
            },
          },
        });
        if (retainResponses) trial.rawResponse = response.text;
      } catch (error) {
        trial.error = combined.aborted
          ? {
              code: signal.aborted ? "Cancelled" : "BudgetExceeded",
              message: signal.aborted ? "Run cancelled." : "Run deadline exhausted.",
              retryable: false,
            }
          : taskTimeout.aborted
            ? { code: "RequestTimeout", message: "Request timed out.", retryable: false }
            : safeError(error);
        trial.status =
          trial.error.code === "Cancelled"
            ? "cancelled"
            : modelErrors.has(`${model.provider}/${model.modelId}`) ||
                trial.error.code === "BudgetExceeded"
              ? "skipped"
              : "failed";
      }
      trial.elapsedMs = performance.now() - trialClock;
      trial.finishedAt = new Date().toISOString();
      const validated = trialSchema.parse(trial);
      if (storageFailed) break;
      try {
        await store.recordTrial(validated);
        run.trials.push(validated);
      } catch (error) {
        storageFailed = true;
        internalAbort.abort();
        throw error;
      }
      emit({ type: "task.finished", completed: run.trials.length, total: jobs.length });
    }
  };
  try {
    const outcomes = await Promise.allSettled(
      Array.from({ length: plan.options.concurrency }, worker),
    );
    if (outcomes.some((outcome) => outcome.status === "rejected"))
      throw new HelmError("StorageError", "A worker could not persist its trial.");
  } catch {
    run.status = "failed";
    run.warnings.push("Persistence failed; completed trials may be recovered from history.");
    throw new HelmError("StorageError", "Run could not persist results.", { runId: run.id });
  } finally {
    run.finishedAt = new Date().toISOString();
    if (run.status !== "failed")
      run.status = signal.aborted
        ? "cancelled"
        : run.trials.every((trial) => trial.status === "valid")
          ? "completed"
          : run.trials.some((trial) => trial.status === "valid")
            ? "partial"
            : "failed";
    await store.finalizeRun(run);
    emit({ type: "benchmark.finished", completed: run.trials.length, total: jobs.length });
  }
  return run;
}
