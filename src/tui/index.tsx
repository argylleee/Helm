import { Box, Text, render, useApp, useInput, useWindowSize } from "ink";
import { useEffect, useRef, useState } from "react";
import type {
  ApplicationEvent,
  Config,
  DiscoveredModel,
  Report,
  RunOptions,
  RunPlan,
  RunRecord,
} from "../domain/contracts.js";
import { safeError } from "../domain/errors.js";
import { sanitize } from "../domain/util.js";

export type SuiteProposal = {
  suites: string[];
  reasons: string[];
  assumptions: string[];
  supported: boolean;
};
export interface TuiService {
  readonly demo?: boolean;
  config: Config;
  models(): Promise<{ models: DiscoveredModel[]; warnings: string[] }>;
  propose(task: string): SuiteProposal;
  plan(
    suites: string[],
    modelKeys: string[],
    options: RunOptions,
    generationIds?: string[],
  ): Promise<RunPlan>;
  run(
    plan: RunPlan,
    signal: AbortSignal,
    onEvent?: (event: ApplicationEvent) => void,
  ): Promise<Report>;
  history(): Promise<RunRecord[]>;
  results(id: string): Promise<Report>;
  doctor(): Promise<unknown>;
  update(action: "check" | "apply"): Promise<unknown>;
  configure?(changes: Partial<Config>): Promise<Config>;
  exportReport?(id: string, format: "json" | "markdown" | "html"): Promise<{ path: string }>;
  close(): Promise<void>;
}
export const defaultOptions: RunOptions = {
  profile: "quick",
  mode: "mixed",
  taskCap: 12,
  repeats: 1,
  concurrency: 1,
  timeoutMs: 60000,
  deadlineMs: 1800000,
  maxRequests: 4096,
  maxOutputTokens: 1024,
  seed: 42,
  allowRemote: false,
};
type Screen =
  | "home"
  | "proposal"
  | "models"
  | "review"
  | "running"
  | "results"
  | "history"
  | "settings"
  | "registry"
  | "doctor"
  | "help"
  | "benchmarks";
const commands = [
  "home",
  "benchmark",
  "models",
  "history",
  "results",
  "settings",
  "update",
  "doctor",
  "help",
  "exit",
];
const clean = (value: unknown) =>
  sanitize(typeof value === "string" ? value : (JSON.stringify(value, null, 2) ?? "Unavailable"));
const percent = (value: number | null) =>
  value === null ? "unknown" : `${(value * 100).toFixed(1)}%`;

export function App({
  service,
  width,
  plain = false,
}: {
  service: TuiService;
  width?: number;
  plain?: boolean;
}) {
  const { exit, suspendTerminal } = useApp();
  const dimensions = useWindowSize();
  const columns = width ?? dimensions.columns ?? 80;
  const narrow = columns < 60;
  const color = plain || process.env.NO_COLOR !== undefined ? undefined : "cyan";
  const [screen, setScreen] = useState<Screen>("home");
  const [composer, setComposerState] = useState("");
  const composerRef = useRef("");
  const setComposer = (value: string | ((previous: string) => string)) => {
    const next = typeof value === "function" ? value(composerRef.current) : value;
    composerRef.current = next;
    setComposerState(next);
  };
  const [palette, setPalette] = useState(false);
  const [filter, setFilter] = useState("");
  const [cursor, setCursor] = useState(0);
  const [proposal, setProposal] = useState<SuiteProposal>();
  const [models, setModels] = useState<DiscoveredModel[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [options, setOptions] = useState<RunOptions>({ ...defaultOptions });
  const [plan, setPlan] = useState<RunPlan>();
  const [advancedReview, setAdvancedReview] = useState(false);
  const [report, setReport] = useState<Report>();
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [evidence, setEvidence] = useState(false);
  const [evidencePage, setEvidencePage] = useState(0);
  const [modelFilter, setModelFilter] = useState("");
  const [searchingModels, setSearchingModels] = useState(false);
  const [settings, setSettings] = useState<Config>(service.config);
  const [exportPath, setExportPath] = useState("");
  const controller = useRef<AbortController | null>(null);
  const active = useRef(false);
  const mounted = useRef(true);
  const cancelling = useRef(false);
  const quitAfterRun = useRef(false);
  const screenBeforePalette = useRef<Screen>("home");
  const cursorBeforePalette = useRef(0);
  useEffect(
    () => () => {
      mounted.current = false;
      controller.current?.abort();
    },
    [],
  );
  const failure = (cause: unknown) => {
    if (mounted.current) setError(clean(safeError(cause).message));
  };
  const operation = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (cause) {
      failure(cause);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const navigate = (target: Screen) => {
    if (active.current) {
      setError("Cancel the active run before leaving; partial results will be saved.");
      return;
    }
    setCursor(0);
    setError("");
    setScreen(target);
    setDetails("");
    setSearchingModels(false);
    if (target === "models")
      void operation(async () => {
        const result = await service.models();
        setModels(result.models);
        setWarnings(result.warnings);
      });
    if (target === "history")
      void operation(async () => {
        setRuns(await service.history());
      });
    if (target === "doctor")
      void operation(async () => {
        setDetails(clean(await service.doctor()));
      });
    if (target === "registry")
      void operation(async () => {
        setDetails(clean(await service.update("check")));
      });
  };
  const runCommand = (raw: string) => {
    const [cmd, ...args] = raw.trim().split(/\s+/);
    if (cmd === "exit") {
      if (active.current) {
        controller.current?.abort();
        quitAfterRun.current = true;
      } else exit();
      return;
    }
    if (cmd === "ask") {
      navigate("home");
      setComposer(args.join(" "));
      if (args.length) {
        try {
          setProposal(service.propose(args.join(" ")));
          setScreen("proposal");
        } catch (cause) {
          failure(cause);
        }
      }
      return;
    }
    if (cmd === "benchmark" || cmd === "benchmarks") {
      navigate("benchmarks");
      return;
    }
    if (cmd === "results") {
      void operation(async () => {
        setReport(await service.results(args.join(" ") || "latest"));
        setEvidencePage(0);
        setScreen("results");
      });
      return;
    }
    const mapped =
      cmd === "update" ? "registry" : cmd === "config" ? "settings" : cmd === "helm" ? "home" : cmd;
    if (
      [
        "home",
        "models",
        "benchmarks",
        "history",
        "settings",
        "registry",
        "doctor",
        "help",
      ].includes(mapped!)
    )
      navigate(mapped as Screen);
    else setError("Unknown command. Use /help.");
  };
  const submit = () => {
    if (!composerRef.current.trim()) {
      navigate("benchmarks");
      return;
    }
    if (composerRef.current.startsWith("/")) {
      runCommand(composerRef.current.slice(1));
      setComposer("");
      return;
    }
    try {
      const result = service.propose(composerRef.current);
      setProposal(result);
      setScreen("proposal");
      setCursor(0);
    } catch (cause) {
      failure(cause);
    }
  };
  const buildPlan = (modelKeys = selected) =>
    void operation(async () => {
      if (!proposal?.supported) {
        setError("Choose a supported suite before starting.");
        return;
      }
      const next = await service.plan(proposal.suites, modelKeys, options);
      setPlan(next);
      setScreen("review");
      setAdvancedReview(false);
      setCursor(0);
    });
  const start = () => {
    if (!plan || busy || active.current) return;
    if (
      plan.models.some((model) => model.isLocal !== true && model.harness !== "fixture") &&
      !options.allowRemote
    ) {
      setError(
        "Remote models require explicit consent. Toggle remote authorization, then rebuild the review.",
      );
      return;
    }
    controller.current = new AbortController();
    setReport(undefined);
    setExportPath("");
    setEvidence(false);
    setEvidencePage(0);
    active.current = true;
    cancelling.current = false;
    setScreen("running");
    setError("");
    setProgress({ completed: 0, total: plan.requestCount });
    void service
      .run(plan, controller.current.signal, (event) => {
        if (mounted.current)
          setProgress((previous) => ({
            completed: event.completed ?? previous.completed,
            total: event.total ?? previous.total,
          }));
      })
      .then((result) => {
        if (mounted.current) {
          setReport(result);
          setScreen("results");
        }
      })
      .catch(failure)
      .finally(() => {
        active.current = false;
        controller.current = null;
        if (mounted.current) {
          if (quitAfterRun.current) exit();
          else setScreen("results");
        }
      });
  };
  const visibleCommands = commands.filter((command) => command.includes(filter.toLowerCase()));
  useInput((input, key) => {
    if (key.ctrl && input === "c") {
      if (active.current) {
        if (cancelling.current) {
          quitAfterRun.current = true;
          setError("Waiting for cancellation and persisted results before exit.");
        } else {
          cancelling.current = true;
          controller.current?.abort();
          setError("Cancelling; saving partial results.");
        }
      } else exit();
      return;
    }
    if (key.ctrl && input === "l") {
      void suspendTerminal(async () => {}).catch(failure);
      return;
    }
    if (palette) {
      if (key.escape) {
        setPalette(false);
        setFilter("");
        setScreen(screenBeforePalette.current);
        setCursor(cursorBeforePalette.current);
        return;
      }
      if (key.upArrow || key.downArrow || key.tab) {
        const delta = key.upArrow || (key.tab && key.shift) ? -1 : 1;
        setCursor(
          (previous) =>
            (previous + delta + Math.max(1, visibleCommands.length)) %
            Math.max(1, visibleCommands.length),
        );
        return;
      }
      if (key.return) {
        const chosen = visibleCommands[cursor];
        setPalette(false);
        setFilter("");
        if (chosen) runCommand(chosen);
        return;
      }
      if (key.backspace || key.delete) setFilter((previous) => previous.slice(0, -1));
      else if (!key.ctrl && !key.meta) {
        setFilter((previous) => previous + sanitize(input));
        setCursor(0);
      }
      return;
    }
    if (input === "/" && composer === "" && !active.current && !searchingModels) {
      screenBeforePalette.current = screen;
      cursorBeforePalette.current = cursor;
      setPalette(true);
      setCursor(0);
      return;
    }
    if (input === "?" && screen !== "home") {
      navigate("help");
      return;
    }
    if (key.escape) {
      if (active.current) {
        setError("Ctrl+C cancels and saves the run.");
        return;
      }
      if (searchingModels) {
        setSearchingModels(false);
        setModelFilter("");
      } else if (evidence) setEvidence(false);
      else navigate("home");
      return;
    }
    if (busy || active.current) return;
    if (screen === "models" && searchingModels) {
      if (key.return) setSearchingModels(false);
      else if (key.backspace || key.delete) setModelFilter((previous) => previous.slice(0, -1));
      else if (!key.ctrl && !key.meta)
        setModelFilter((previous) => (previous + sanitize(input)).slice(0, 256));
      setCursor(0);
      return;
    }
    if (
      screen === "results" &&
      evidence &&
      (key.upArrow || key.downArrow || key.pageUp || key.pageDown)
    ) {
      const pages = Math.max(1, Math.ceil((report?.run.trials.length ?? 0) / 10));
      const delta = key.upArrow || key.pageUp ? -1 : 1;
      setEvidencePage((previous) => (previous + delta + pages) % pages);
      return;
    }
    const choiceCount =
      screen === "models"
        ? filteredModels.length
        : screen === "history"
          ? runs.length
          : screen === "review"
            ? advancedReview
              ? 10
              : 1
            : screen === "benchmarks"
              ? 4
              : screen === "settings"
                ? 4
                : 1;
    if (key.upArrow || key.downArrow || key.tab) {
      const delta = key.upArrow || (key.tab && key.shift) ? -1 : 1;
      setCursor(
        (previous) => (previous + delta + Math.max(1, choiceCount)) % Math.max(1, choiceCount),
      );
      return;
    }
    if (screen === "home") {
      if (key.return) submit();
      else if (key.backspace || key.delete) setComposer((previous) => previous.slice(0, -1));
      else if (!key.ctrl && !key.meta)
        setComposer((previous) => (previous + sanitize(input)).slice(0, 4096));
    } else if (screen === "proposal" && key.return && proposal?.supported) navigate("models");
    else if (screen === "benchmarks" && key.return) {
      const suite = ["coding", "reasoning", "instruction", "structured"][cursor]!;
      setProposal({
        suites: [suite],
        reasons: ["Suite selected explicitly."],
        assumptions: ["Static curated tasks only."],
        supported: true,
      });
      navigate("models");
    } else if (screen === "models") {
      if (input === "r") {
        navigate("models");
        return;
      }
      if (input === "f") {
        setSearchingModels(true);
        return;
      }
      if (input === " ") {
        const model = filteredModels[cursor];
        if (!model) return;
        const id = `${model.provider}/${model.modelId}`;
        if (["catalog_only", "unavailable"].includes(model.availability)) {
          setError("This model is not executable. Catalog-only harnesses remain gated.");
          return;
        }
        setSelected((previous) =>
          previous.includes(id)
            ? previous.filter((value) => value !== id)
            : previous.length < 8
              ? [...previous, id]
              : previous,
        );
      }
      if (key.return) {
        if (!proposal?.supported) {
          navigate("benchmarks");
          return;
        }
        if (selected.length) buildPlan();
        else {
          const highlighted = filteredModels[cursor];
          if (highlighted && !["catalog_only", "unavailable"].includes(highlighted.availability)) {
            const keys = [`${highlighted.provider}/${highlighted.modelId}`];
            setSelected(keys);
            buildPlan(keys);
          } else setError("Choose an available model before continuing.");
        }
      }
    } else if (screen === "review") {
      if (input === "a") {
        setAdvancedReview((previous) => !previous);
        setCursor(0);
        return;
      }
      if (!advancedReview) {
        if (key.return) {
          if (plan && JSON.stringify(plan.options) === JSON.stringify(options)) start();
          else buildPlan();
        }
        return;
      }
      const fields = [
        "profile",
        "mode",
        "taskCap",
        "repeats",
        "timeoutMs",
        "concurrency",
        "maxRequests",
        "maxOutputTokens",
        "allowRemote",
        "start",
      ];
      const field = fields[cursor];
      if (key.return || input === " " || key.leftArrow || key.rightArrow) {
        if (field === "start") {
          if (plan && JSON.stringify(plan.options) === JSON.stringify(options)) start();
          else buildPlan();
          return;
        }
        const delta = key.leftArrow ? -1 : 1;
        setOptions((previous) => {
          const next = { ...previous };
          if (field === "profile") {
            next.profile = previous.profile === "quick" ? "standard" : "quick";
            next.taskCap = next.profile === "quick" ? 12 : 24;
            next.repeats = next.profile === "quick" ? 1 : 2;
          } else if (field === "mode") {
            const modes = ["mixed", "stable", "fresh"] as const;
            next.mode = modes[(modes.indexOf(previous.mode) + 1) % 3]!;
          } else if (field === "allowRemote")
            next.allowRemote = !previous.allowRemote && !settings.offline;
          else if (field === "taskCap")
            next.taskCap = Math.min(128, Math.max(1, previous.taskCap + delta));
          else if (field === "repeats")
            next.repeats = Math.min(5, Math.max(1, previous.repeats + delta));
          else if (field === "timeoutMs")
            next.timeoutMs = Math.min(300000, Math.max(1000, previous.timeoutMs + delta * 1000));
          else if (field === "concurrency")
            next.concurrency = Math.min(4, Math.max(1, previous.concurrency + delta));
          else if (field === "maxRequests")
            next.maxRequests = Math.min(4096, Math.max(1, previous.maxRequests + delta * 12));
          else if (field === "maxOutputTokens")
            next.maxOutputTokens = Math.min(
              32768,
              Math.max(1, previous.maxOutputTokens + delta * 128),
            );
          return next;
        });
      }
    } else if (screen === "history" && key.return && runs[cursor])
      void operation(async () => {
        setReport(await service.results(runs[cursor]!.id));
        setScreen("results");
      });
    else if (screen === "results" && input === "e") {
      setEvidence((previous) => !previous);
      setEvidencePage(0);
    } else if (screen === "results" && ["j", "m", "h"].includes(input) && report)
      void operation(async () => {
        if (!service.exportReport) {
          setError("Export unavailable in this host. Use helm-eval results --format.");
          return;
        }
        const format = input === "j" ? "json" : input === "m" ? "markdown" : "html";
        setExportPath((await service.exportReport(report.run.id, format)).path);
      });
    else if (screen === "settings" && (key.return || input === " "))
      void operation(async () => {
        if (!service.configure) {
          setError("Persistent settings unavailable in this host. Use helm-eval config.");
          return;
        }
        const field = settingFields[cursor]!;
        const next = await service.configure({ [field]: !settings[field] });
        setSettings(next);
        if (next.offline) setOptions((previous) => ({ ...previous, allowRemote: false }));
      });
    else if (screen === "registry" && input === "a")
      void operation(async () => {
        setDetails(clean(await service.update("apply")));
      });
  });

  const filteredModels = models.filter((model) =>
    `${model.provider}/${model.modelId}`.toLowerCase().includes(modelFilter.toLowerCase()),
  );
  const settingFields = ["offline", "retainResponses", "reducedMotion", "autoUpdate"] as const;

  const reviewFields = [
    "profile",
    "mode",
    "taskCap",
    "repeats",
    "timeoutMs",
    "concurrency",
    "maxRequests",
    "maxOutputTokens",
    "allowRemote",
  ] as const;
  return (
    <Box
      flexDirection="column"
      width={Math.max(20, columns - 1)}
      borderStyle={plain || narrow ? undefined : "round"}
      paddingX={narrow ? 0 : 1}
    >
      <Text bold color={color}>
        HELM / {screen}{" "}
        {service.demo ? "[DEMO · SYNTHETIC]" : settings.offline ? "[OFFLINE]" : "[LOCAL-FIRST]"}
      </Text>
      <Text>
        {columns >= 80
          ? "Reproducible model evidence · Curated tasks · No telemetry"
          : "Curated tasks · Recorded evidence"}
      </Text>
      {palette ? (
        <Box flexDirection="column">
          <Text bold>Command palette / {filter}</Text>
          {visibleCommands.map((command, index) => (
            <Text key={command}>
              {cursor === index ? ">" : " "} /{command}
            </Text>
          ))}
          <Text>Esc: restore previous focus</Text>
        </Box>
      ) : (
        <>
          {screen === "home" && (
            <>
              <Text>Describe what to test, or type /benchmark to choose a category.</Text>
              {service.demo && (
                <Text>Demo answers only. Enter with an empty prompt to choose a benchmark.</Text>
              )}
              <Text>&gt; {clean(composer)}▌</Text>
              <Text>/benchmark /models /history /doctor /help</Text>
            </>
          )}
          {screen === "proposal" && (
            <>
              <Text bold>
                {proposal?.supported
                  ? `Proposed: ${proposal.suites.join(" + ")}`
                  : "No validated benchmark pack matches this workflow yet."}
              </Text>
              {proposal?.reasons.map((reason) => (
                <Text key={reason}>{clean(reason)}</Text>
              ))}
              {proposal?.assumptions.map((reason) => (
                <Text key={reason}>Limit: {clean(reason)}</Text>
              ))}
              <Text>Enter: choose models · Esc: home</Text>
            </>
          )}
          {screen === "benchmarks" && (
            <>
              {["coding", "reasoning", "instruction", "structured"].map((suite, index) => (
                <Text key={suite}>
                  {cursor === index ? ">" : " "} {suite}
                </Text>
              ))}
              <Text>Enter: select suite</Text>
            </>
          )}
          {screen === "models" && (
            <>
              <Text>
                Enter: continue · Space: select models to compare · f: search · r: refresh
              </Text>
              <Text>Selected {selected.length}/8</Text>
              <Text>
                Search: {clean(modelFilter)}
                {searchingModels ? "▌ Enter: finish · Esc: clear" : ""}
              </Text>
              {models.length === 0 && !busy && (
                <Text>
                  No models discovered. Start Ollama or LM Studio, then press r to refresh. For a
                  demo, run npm run demo.
                </Text>
              )}
              {models.length > 0 && filteredModels.length === 0 && (
                <Text>No models match this search.</Text>
              )}
              {filteredModels.map((model, index) => {
                const id = `${model.provider}/${model.modelId}`;
                return (
                  <Text key={id}>
                    {cursor === index ? ">" : " "} [{selected.includes(id) ? "x" : " "}]{" "}
                    {clean(model.harness === "fixture" ? model.displayName : id)}{" "}
                    {model.harness === "fixture"
                      ? "[SYNTHETIC FIXTURE · ready]"
                      : `${model.availability === "unknown" ? "not checked" : model.availability} · ${model.isLocal === true ? "local" : "remote/unknown location"}`}
                  </Text>
                );
              })}
              {models.some((model) => model.harness === "fixture") ? (
                <Text>Demo only: generated test answers, no real AI model or API call.</Text>
              ) : (
                <Text>Unchecked models are probed when you authorize the run.</Text>
              )}
            </>
          )}
          {screen === "review" && (
            <>
              <Text bold>
                Run review: {plan?.models.length ?? 0} models · {plan?.tasks.length ?? 0} tasks ·{" "}
                {plan?.requestCount ?? 0} total requests (including probes)
              </Text>
              <Text>
                Generations: {plan?.generations.map((generation) => generation.id).join(", ")}
              </Text>
              <Text>{plan?.models.map((model) => clean(model.displayName)).join(" vs ")}</Text>
              <Text>
                {options.profile === "quick" ? "Quick preview" : "Standard run"} · {options.taskCap}{" "}
                tasks per suite · {options.repeats} repeat(s) · timeout {options.timeoutMs / 1000}s
              </Text>
              {plan?.models.some((model) => model.harness === "fixture") && (
                <Text>DEMO: synthetic results. No real model performance is measured.</Text>
              )}
              {plan?.models.some((model) => model.isLocal !== true) && (
                <Text>Remote calls can incur charges. Press a to authorize remote usage.</Text>
              )}
              {advancedReview &&
                reviewFields.map((field, index) => (
                  <Text key={field}>
                    {cursor === index ? ">" : " "} {field}: {String(options[field])}
                  </Text>
                ))}
              <Text>
                {!advancedReview || cursor === 9 ? ">" : " "}{" "}
                {JSON.stringify(plan?.options) === JSON.stringify(options)
                  ? "Start benchmark"
                  : "Rebuild review with changed options"}
              </Text>
              <Text>
                {advancedReview
                  ? "Enter/Space: change · Tab: next · a: close advanced"
                  : "Enter: start benchmark · a: advanced limits · Esc: home"}
              </Text>
              {options.mode === "fresh" && <Text>Fresh mode has limited common evidence.</Text>}
              {plan?.warnings.map((warning) => (
                <Text key={warning}>Limit: {clean(warning)}</Text>
              ))}
            </>
          )}
          {screen === "running" && (
            <>
              <Text bold>
                RUNNING {progress.completed}/{progress.total} completed trials
              </Text>
              <Text>Ctrl+C: cancel and persist partial results</Text>
            </>
          )}
          {screen === "results" &&
            (report ? (
              <>
                <Text bold>
                  Run {report.run.id} / {report.run.status}
                </Text>
                <Text>
                  Generations:{" "}
                  {report.run.generations.map((generation) => generation.id).join(", ")}
                </Text>
                {report.summaries.map((summary) => (
                  <Text key={`${summary.harness}/${summary.model}`}>
                    {clean(summary.model)} [{summary.harness}] {percent(summary.correctness)} ·
                    valid {summary.valid}/{summary.scheduled} · median{" "}
                    {summary.medianLatencyMs === null
                      ? "unknown"
                      : `${summary.medianLatencyMs.toFixed(0)} ms`}
                  </Text>
                ))}
                <Text>{clean(report.recommendation.reason)}</Text>
                <Text>
                  Common tasks: {report.recommendation.commonTasks}; excluded trials:{" "}
                  {report.recommendation.excludedTrials}
                </Text>
                <Text>e: task evidence · j: export JSON · m: Markdown · h: HTML</Text>
                {evidence &&
                  report.run.trials
                    .slice(evidencePage * 10, evidencePage * 10 + 10)
                    .map((trial) => (
                      <Text
                        key={`${trial.provider}/${trial.modelId}/${trial.taskId}/${trial.trialIndex}`}
                      >
                        {clean(trial.taskId)} / {trial.status}:{" "}
                        {trial.evidence.map(clean).join("; ") ||
                          trial.error?.code ||
                          "No retained evidence"}
                      </Text>
                    ))}
                {evidence && (
                  <Text>
                    Evidence page {evidencePage + 1}/
                    {Math.max(1, Math.ceil(report.run.trials.length / 10))} · Up/Down or PgUp/PgDn
                  </Text>
                )}
                {exportPath && <Text>Export saved: {clean(exportPath)}</Text>}
              </>
            ) : (
              <Text>No result report available. Open History for durable run records.</Text>
            ))}
          {screen === "history" && (
            <>
              {runs.length === 0 && !busy && <Text>No recorded runs.</Text>}
              {runs.map((run, index) => (
                <Text key={run.id}>
                  {cursor === index ? ">" : " "} {clean(run.id)} {run.status} {run.trials.length}{" "}
                  trials
                </Text>
              ))}
              <Text>Enter: open immutable result</Text>
            </>
          )}
          {screen === "settings" && (
            <>
              <Text>Settings · Enter/Space: persist toggle</Text>
              {settingFields.map((field, index) => (
                <Text key={field}>
                  {cursor === index ? ">" : " "} {field}: {String(settings[field])}
                </Text>
              ))}
              <Text>
                Response retention keeps full model output. Keys remain environment references.
              </Text>
            </>
          )}
          {(screen === "registry" || screen === "doctor") && (
            <>
              <Text>{details || "Loading diagnostics…"}</Text>
              {screen === "registry" && (
                <Text>a: apply verified data update · Active runs remain pinned.</Text>
              )}
            </>
          )}
          {screen === "help" && (
            <>
              <Text>Enter: submit/select · Space: model toggle · Tab/Shift+Tab: focus</Text>
              <Text>Up/Down: navigate · /: palette · Esc: back · Ctrl+C: cancel/quit</Text>
              <Text>
                /benchmarks selects a curated suite. Remote calls require explicit run consent.
              </Text>
              <Text>
                Quick runs are preliminary. Recommendations require sufficient common evidence.
              </Text>
              <Text>No generated code execution. OpenCode execution remains gated.</Text>
            </>
          )}
        </>
      )}
      {busy && <Text>Loading…</Text>}
      {warnings.slice(0, 5).map((warning) => (
        <Text key={warning}>Warning: {clean(warning)}</Text>
      ))}
      {error && <Text bold>ERROR: {clean(error)}</Text>}
      <Text>
        {narrow
          ? "Enter select · Esc back · Ctrl+C quit"
          : "Enter: continue · Tab: select · /: commands · Esc: back · Ctrl+C: quit"}
      </Text>
    </Box>
  );
}

export async function launchTui(
  service: TuiService,
  options: { plain?: boolean } = {},
): Promise<void> {
  const instance = render(
    <App
      service={service}
      plain={options.plain || process.env.HELM_PLAIN === "1" || process.env.NO_COLOR !== undefined}
    />,
    { exitOnCtrlC: false },
  );
  try {
    await instance.waitUntilExit();
  } finally {
    instance.cleanup();
    await service.close();
  }
}
