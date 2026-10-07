import { isDeepStrictEqual } from "node:util";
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
import { providerStatus } from "../cli/text.js";

export type SuiteProposal = {
  suites: string[];
  reasons: string[];
  assumptions: string[];
  supported: boolean;
};
export interface TuiService {
  readonly platform?: "codex" | "direct" | "fixture";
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
  reasoningEffort: "low",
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
  const [diagnostics, setDiagnostics] = useState<unknown>();
  const [showDetails, setShowDetails] = useState(false);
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
    setShowDetails(false);
    setWarnings([]);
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
        const result = await service.doctor();
        setDiagnostics(result);
        setDetails(clean(result));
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
  const start = (approvedPlan = plan) => {
    if (!approvedPlan || busy || active.current || !mounted.current) return;
    if (
      approvedPlan.models.some((model) => model.isLocal !== true && model.harness !== "fixture") &&
      !approvedPlan.options.allowRemote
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
    setProgress({ completed: 0, total: approvedPlan.requestCount });
    void service
      .run(approvedPlan, controller.current.signal, (event) => {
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
    if (input === "d" && ["results", "doctor", "review"].includes(screen)) {
      setShowDetails((previous) => !previous);
      return;
    }
    if (screen === "doctor" && input === "r") {
      navigate("doctor");
      return;
    }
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
              ? 11
              : 1
            : screen === "benchmarks"
              ? 4
              : screen === "settings"
                ? 4
                : screen === "results"
                  ? (report?.summaries.length ?? 1)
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
          setError(
            model.provider === "codex"
              ? "Codex sign-in and models are available. Benchmark execution still needs a verified platform harness; no requests were made."
              : "This model is not executable. Catalog-only harnesses remain gated.",
          );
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
          } else
            setError(
              highlighted?.provider === "codex"
                ? clean(
                    highlighted.metadata.executionDiagnostic ??
                      "This Codex model is unavailable in the verified harness.",
                  )
                : "Choose an available model before continuing.",
            );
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
          if (plan && isDeepStrictEqual(plan.options, options)) {
            if (
              plan.models.some((model) => model.provider === "codex") &&
              plan.models.every(
                (model) =>
                  model.isLocal === true ||
                  model.provider === "codex" ||
                  model.harness === "fixture",
              ) &&
              !options.allowRemote &&
              !settings.offline
            ) {
              const approvedOptions = { ...options, allowRemote: true };
              const approved = { ...plan, options: approvedOptions };
              setOptions(approvedOptions);
              setPlan(approved);
              start(approved);
            } else start();
          } else buildPlan();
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
        "reasoningEffort",
        "start",
      ];
      const field = fields[cursor];
      if (key.return || input === " " || key.leftArrow || key.rightArrow) {
        if (field === "start") {
          if (plan && isDeepStrictEqual(plan.options, options)) start();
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
          } else if (field === "reasoningEffort") {
            const efforts = ["low", "medium", "high", "xhigh", "max", "ultra"] as const;
            next.reasoningEffort =
              efforts[
                (efforts.indexOf(previous.reasoningEffort ?? "low") + delta + efforts.length) %
                  efforts.length
              ]!;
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
    "reasoningEffort",
  ] as const;
  const titles: Record<Screen, string> = {
    home: "Compare models for your task",
    proposal: "Suggested benchmark",
    benchmarks: "Choose a benchmark",
    models: "Choose models",
    review: "Review benchmark",
    running: "Benchmark in progress",
    results: "Results",
    history: "Run history",
    settings: "Settings",
    registry: "Benchmark updates",
    doctor: "Platform setup",
    help: "Help",
  };
  const labels: Record<string, string> = {
    profile: "Run size",
    mode: "Task selection",
    taskCap: "Tasks per suite",
    repeats: "Repeats",
    timeoutMs: "Request timeout (ms)",
    concurrency: "Concurrent requests",
    maxRequests: "Request budget",
    maxOutputTokens: "Output token limit",
    allowRemote: "Allow platform / remote usage",
    reasoningEffort: "Reasoning effort",
    offline: "Local-only mode",
    retainResponses: "Save full responses",
    reducedMotion: "Reduced motion",
    autoUpdate: "Automatic data updates",
  };
  const hint = palette
    ? "Type to filter · Enter choose · Esc close"
    : screen === "home"
      ? "Enter choose benchmark · / menu · Ctrl+C quit"
      : screen === "models"
        ? "Space select · Enter review · r refresh · Esc back"
        : screen === "review"
          ? advancedReview
            ? "Tab next · Enter change · a close settings"
            : "Enter start · a settings · d details · Esc back"
          : screen === "running"
            ? "Ctrl+C cancel and save"
            : screen === "results"
              ? "e evidence · h HTML · j JSON · d details · Esc home"
              : screen === "doctor"
                ? "r recheck · d technical details · Esc home"
                : screen === "history"
                  ? "Enter open · Esc home"
                  : "Enter choose · / menu · Esc home";
  const listSize = Math.max(3, Math.min(8, (dimensions.rows ?? 30) - 15));
  const modelOffset = Math.floor(cursor / listSize) * listSize;
  const resultSize = narrow
    ? Math.max(1, Math.min(3, Math.floor(((dimensions.rows ?? 30) - 14) / 5)))
    : 8;
  const resultOffset = Math.floor(cursor / resultSize) * resultSize;
  return (
    <Box
      flexDirection="column"
      width={Math.max(20, Math.min(100, columns - 1))}
      paddingX={narrow ? 0 : 1}
      paddingY={1}
    >
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color={color}>
          HELM
        </Text>
        <Text dimColor>{service.demo ? "TEST FIXTURE" : settings.offline ? "OFFLINE" : ""}</Text>
      </Box>
      <Box marginBottom={1}>
        <Text bold>{titles[screen]}</Text>
      </Box>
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
              <Text dimColor>Describe the work you want a model to do.</Text>
              {service.platform === "codex" && (
                <Text dimColor>Compare models through your signed-in Codex account.</Text>
              )}
              {service.demo && (
                <Text>Demo answers only. Enter with an empty prompt to choose a benchmark.</Text>
              )}
              <Box marginY={1}>
                <Text>&gt; {clean(composer)}▌</Text>
              </Box>
              <Text>/benchmark /models /history</Text>
              <Text dimColor>/doctor for platform setup</Text>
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
              <Box marginTop={1}>
                <Text dimColor>
                  Curated tasks measure the covered skills, not every part of your workflow.
                </Text>
              </Box>
            </>
          )}
          {screen === "benchmarks" && (
            <>
              {["coding", "reasoning", "instruction", "structured"].map((suite, index) => (
                <Text key={suite}>
                  {cursor === index ? ">" : " "} {suite}
                </Text>
              ))}
              <Box marginTop={1}>
                <Text dimColor>Same tasks and evaluation rules for every selected model.</Text>
              </Box>
            </>
          )}
          {screen === "models" && (
            <>
              <Text dimColor>{selected.length} selected · Up/Down to navigate · f to search</Text>
              {(searchingModels || modelFilter) && (
                <Box marginY={1}>
                  <Text>
                    Search: {clean(modelFilter)}
                    {searchingModels ? "▌" : ""}
                  </Text>
                </Box>
              )}
              {models.length === 0 && !busy && (
                <Text>
                  No models discovered. Open /doctor to check platform access, then r to refresh.
                </Text>
              )}
              {models.length > 0 && filteredModels.length === 0 && (
                <Text>No models match this search.</Text>
              )}
              {filteredModels.slice(modelOffset, modelOffset + listSize).map((model, offset) => {
                const index = modelOffset + offset;
                const id = `${model.provider}/${model.modelId}`;
                return (
                  <Text key={id} wrap="truncate">
                    {cursor === index ? ">" : " "} [{selected.includes(id) ? "x" : " "}]{" "}
                    {clean(model.displayName)}{" "}
                    {model.harness === "fixture"
                      ? "[SYNTHETIC FIXTURE · ready]"
                      : model.provider === "codex"
                        ? model.availability === "catalog_only"
                          ? "· unavailable"
                          : "· Codex · ready to test"
                        : `${model.availability === "unknown" ? "not checked" : model.availability} · ${model.isLocal === true ? "local" : "remote"}`}
                  </Text>
                );
              })}
              {filteredModels.length > listSize && (
                <Text dimColor>
                  {modelOffset + 1}–{Math.min(modelOffset + listSize, filteredModels.length)} of{" "}
                  {filteredModels.length}
                </Text>
              )}
              {models.some((model) => model.harness === "fixture") ? (
                <Text>Demo only: generated test answers, no real AI model or API call.</Text>
              ) : models.some((model) => model.provider === "codex") ? (
                <Text dimColor>
                  Select models to compare. Starting a run uses your Codex allowance.
                </Text>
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
              <Box marginY={1}>
                <Text>{plan?.models.map((model) => clean(model.displayName)).join(" vs ")}</Text>
              </Box>
              <Text>
                {options.profile === "quick" ? "Quick preview" : "Standard run"} · {options.taskCap}{" "}
                tasks per suite · {options.repeats} repeat(s) · timeout {options.timeoutMs / 1000}s
              </Text>
              {plan?.models.some((model) => model.provider === "codex") && (
                <Text>Reasoning effort: {options.reasoningEffort ?? "low"}</Text>
              )}
              {plan?.models.some((model) => model.harness === "fixture") && (
                <Text>DEMO: synthetic results. No real model performance is measured.</Text>
              )}
              {plan?.models.some((model) => model.isLocal !== true) && (
                <Text>
                  {plan.models.every(
                    (model) =>
                      model.isLocal === true ||
                      model.provider === "codex" ||
                      model.harness === "fixture",
                  )
                    ? "Press Enter to authorize these requests using your Codex allowance."
                    : "Remote calls can incur charges. Press a to authorize remote usage."}
                </Text>
              )}
              {advancedReview &&
                reviewFields.map((field, index) => (
                  <Text key={field}>
                    {cursor === index ? ">" : " "} {labels[field]}: {String(options[field])}
                  </Text>
                ))}
              <Box marginTop={1}>
                <Text bold color={color}>
                  {!advancedReview || cursor === 10 ? ">" : " "}{" "}
                  {isDeepStrictEqual(plan?.options, options)
                    ? "Start benchmark"
                    : "Rebuild review with changed options"}
                </Text>
              </Box>
              {options.mode === "fresh" && <Text>Fresh mode has limited common evidence.</Text>}
              {showDetails && (
                <Box marginTop={1} flexDirection="column">
                  <Text>
                    Generations: {plan?.generations.map((generation) => generation.id).join(", ")}
                  </Text>
                  {plan?.warnings.map((warning) => (
                    <Text key={warning}>{clean(warning)}</Text>
                  ))}
                </Box>
              )}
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
                <Text dimColor>
                  {report.run.status} ·{" "}
                  {report.run.environment.execution === "synthetic fixture"
                    ? "TEST FIXTURE"
                    : "Recorded provider results"}
                </Text>
                <Box marginY={1} flexDirection="column">
                  {!narrow && (
                    <Box>
                      <Box width={Math.max(20, Math.min(100, columns - 1) - 36)}>
                        <Text dimColor>MODEL</Text>
                      </Box>
                      <Box width={10}>
                        <Text dimColor>CORRECT</Text>
                      </Box>
                      <Box width={10}>
                        <Text dimColor>COVERAGE</Text>
                      </Box>
                      <Box width={14}>
                        <Text dimColor>MEDIAN</Text>
                      </Box>
                    </Box>
                  )}
                  {report.summaries
                    .slice(resultOffset, resultOffset + resultSize)
                    .map((summary) => (
                      <Box
                        key={`${summary.harness}/${summary.model}`}
                        flexDirection={narrow ? "column" : "row"}
                        marginBottom={narrow ? 1 : 0}
                      >
                        <Box
                          width={narrow ? undefined : Math.max(20, Math.min(100, columns - 1) - 36)}
                        >
                          <Text wrap="truncate-end">{clean(summary.model)}</Text>
                        </Box>
                        <Box width={narrow ? undefined : 10}>
                          <Text>
                            {narrow ? "Correct " : ""}
                            {percent(summary.correctness)}
                          </Text>
                        </Box>
                        <Box width={narrow ? undefined : 10}>
                          <Text>
                            {narrow ? "Coverage " : ""}
                            {summary.valid}/{summary.scheduled}
                          </Text>
                        </Box>
                        <Box width={narrow ? undefined : 14}>
                          <Text>
                            {narrow ? "Median " : ""}
                            {summary.medianLatencyMs === null
                              ? "—"
                              : `${summary.medianLatencyMs.toFixed(0)} ms`}
                          </Text>
                        </Box>
                      </Box>
                    ))}
                </Box>
                <Text>
                  {report.recommendation.status === "eligible"
                    ? `Recommended: ${report.recommendation.winners.map(clean).join(", ")}`
                    : "Preliminary results · more evidence needed for a recommendation."}
                </Text>
                {showDetails && (
                  <Box marginTop={1} flexDirection="column">
                    <Text>Run {report.run.id}</Text>
                    <Text>
                      Generations:{" "}
                      {report.run.generations.map((generation) => generation.id).join(", ")}
                    </Text>
                    <Text>{clean(report.recommendation.reason)}</Text>
                    <Text>
                      Common tasks {report.recommendation.commonTasks} · Excluded trials{" "}
                      {report.recommendation.excludedTrials}
                    </Text>
                  </Box>
                )}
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
            </>
          )}
          {screen === "settings" && (
            <>
              <Text dimColor>Enter or Space to change a setting.</Text>
              {settingFields.map((field, index) => (
                <Text key={field}>
                  {cursor === index ? ">" : " "} {labels[field]}: {settings[field] ? "On" : "Off"}
                </Text>
              ))}
              <Text>
                Response retention keeps full model output. Keys remain environment references.
              </Text>
            </>
          )}
          {screen === "doctor" && (
            <>
              <Box flexDirection="column" marginBottom={1}>
                {providerStatus(diagnostics).map((line) => (
                  <Text key={line}>{line}</Text>
                ))}
              </Box>
              <Text>Use your platform's own sign-in and model access.</Text>
              <Text dimColor>Catalog entries need a completed test turn to verify access.</Text>
              {showDetails && (
                <Box marginTop={1}>
                  <Text>{details}</Text>
                </Box>
              )}
            </>
          )}
          {screen === "registry" && (
            <>
              <Text>{details || "Loading diagnostics…"}</Text>
              <Text>a: apply verified data update</Text>
            </>
          )}
          {screen === "help" && (
            <>
              <Text>Enter: submit/select · Space: model toggle · Tab/Shift+Tab: focus</Text>
              <Text>Up/Down: navigate · /: palette · Esc: back · Ctrl+C: cancel/quit</Text>
              <Text>
                /benchmark selects a curated suite. Platform calls require explicit run consent.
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
      {screen === "models" &&
        warnings
          .filter((warning) => !warning.includes("NetworkDisabled"))
          .slice(0, 2)
          .map((warning) => (
            <Text key={warning} dimColor>
              {clean(warning)}
            </Text>
          ))}
      {error && (
        <Box marginTop={1}>
          <Text bold>Could not continue: {clean(error)}</Text>
        </Box>
      )}
      <Box marginTop={1}>
        <Text dimColor>{hint}</Text>
      </Box>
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
