import { render } from "ink-testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  Config,
  DiscoveredModel,
  Report,
  RunOptions,
  RunPlan,
} from "../../src/domain/contracts.js";
import { App, defaultOptions, type TuiService } from "../../src/tui/index.js";

const config: Config = {
  schemaVersion: "1.0",
  dataDir: "/fixture",
  offline: true,
  retainResponses: false,
  reducedMotion: true,
  updateIntervalHours: 24,
  autoUpdate: false,
  ollamaUrl: "http://localhost:11434",
  lmstudioUrl: "http://localhost:1234",
  lmstudioKeyEnv: "LM_KEY",
  openaiKeyEnv: "OPENAI_KEY",
  anthropicKeyEnv: "ANTHROPIC_KEY",
  registryUrl: null,
  registryKeys: {},
};
const model: DiscoveredModel = {
  provider: "fixture",
  modelId: "reference",
  displayName: "Synthetic fixture",
  availability: "unknown",
  capabilities: { text: "unknown" },
  isLocal: true,
  contextLength: null,
  observedAt: "2026-10-07",
  snapshot: "synthetic",
  adapterVersion: "1.0",
  harness: "fixture",
  metadata: { synthetic: true },
};
function service(): TuiService {
  return {
    config,
    models: vi.fn(async () => ({ models: [model], warnings: [] })),
    propose: vi.fn(() => ({
      suites: ["coding"],
      reasons: ["Fixture proposal"],
      assumptions: ["Static tasks"],
      supported: true,
    })),
    plan: vi.fn(async (_suites, _models, options: RunOptions) => ({
      generations: [],
      models: [model],
      options,
      tasks: [],
      requestCount: 0,
      warnings: ["SYNTHETIC TEST FIXTURE"],
    })),
    run: vi.fn(
      async (plan: RunPlan): Promise<Report> => ({
        schemaVersion: "1.0",
        run: {
          schemaVersion: "1.0",
          id: "synthetic-run",
          createdAt: "2026-10-07",
          finishedAt: "2026-10-07",
          status: "completed",
          generations: [],
          models: plan.models,
          options: plan.options,
          runtime: "fixture",
          environment: { synthetic: true },
          trials: [],
          warnings: [],
        },
        summaries: [],
        recommendation: {
          policyVersion: "1.0",
          status: "insufficient_evidence",
          winners: [],
          commonTasks: 0,
          reason: "Synthetic fixture; more evidence",
          criterion: "correctness",
          excludedTrials: 0,
        },
      }),
    ),
    history: vi.fn(async () => []),
    results: vi.fn(async () => {
      throw new Error("Unavailable fixture");
    }),
    doctor: vi.fn(async () => ({ status: "fixture" })),
    update: vi.fn(async () => ({ configured: false })),
    close: vi.fn(async () => {}),
  };
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 40));
const instances: Array<ReturnType<typeof render>> = [];
afterEach(() => {
  for (const instance of instances.splice(0)) instance.unmount();
  vi.unstubAllEnvs();
});
function mount(stub = service(), width = 80) {
  const instance = render(<App service={stub} width={width} plain />);
  instances.push(instance);
  return { stub, instance };
}

describe("TUI state and keyboard contracts", () => {
  it("authorizes Codex allowance only after the reviewed start action", async () => {
    const stub = service();
    stub.config = { ...config, offline: false };
    const platformModel = {
      ...model,
      provider: "codex",
      modelId: "gpt-6.1-sol",
      displayName: "GPT-6.1-Sol",
      harness: "codex-harness" as const,
      isLocal: false,
    };
    stub.models = vi.fn(async () => ({ models: [platformModel], warnings: [] }));
    stub.plan = vi.fn(async (_suites, _models, options) => ({
      generations: [],
      models: [platformModel],
      options: Object.fromEntries(Object.entries(options).reverse()) as RunOptions,
      tasks: [],
      requestCount: 2,
      warnings: [],
    }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("coding");
    await pause();
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(instance.lastFrame()).toContain("Proposed: coding"));
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(instance.lastFrame()).toContain("GPT-6.1-Sol"));
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(instance.lastFrame()).toContain("Review benchmark"));
    expect(instance.lastFrame()?.replace(/\s+/g, " ")).toContain(
      "authorize these requests using your Codex allowance",
    );
    expect(stub.run).not.toHaveBeenCalled();
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(stub.run).toHaveBeenCalledTimes(1));
    expect(vi.mocked(stub.run).mock.calls[0]![0].options.allowRemote).toBe(true);
    expect(stub.plan).toHaveBeenCalledTimes(1);
  });
  it("offers one benchmark menu action and a direct start without advanced settings", async () => {
    const { instance, stub } = mount();
    await pause();
    instance.stdin.write("/");
    await pause();
    const menu = instance.lastFrame()!;
    expect(menu.match(/\/benchmark\b/g)).toHaveLength(1);
    expect(menu).not.toContain("/benchmarks");
    expect(menu.match(/\/update\b/g)).toHaveLength(1);
    instance.stdin.write("\u001b");
    await pause();
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Choose a benchmark");
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(instance.lastFrame()).toContain("Synthetic fixture"));
    instance.stdin.write("\r");
    await vi.waitFor(() => expect(instance.lastFrame()).toContain("Enter start"));
    expect(instance.lastFrame()).not.toContain("maxRequests:");
    expect(stub.run).not.toHaveBeenCalled();
    instance.stdin.write("\r");
    await pause();
    expect(stub.run).toHaveBeenCalledTimes(1);
  });
  it("supports slash ask/benchmark/helm aliases and persists supported settings", async () => {
    const stub = service();
    stub.configure = vi.fn(async (changes) => ({ ...stub.config, ...changes }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/ask coding");
    instance.stdin.write("\r");
    await pause();
    expect(stub.propose).toHaveBeenCalledWith("coding");
    expect(instance.lastFrame()).toContain("Proposed: coding");
    instance.stdin.write("\u001b");
    await pause();
    instance.stdin.write("/benchmark");
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Choose a benchmark");
    instance.stdin.write("\u001b");
    await pause();
    instance.stdin.write("/config");
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Enter or Space");
    instance.stdin.write("\r");
    await pause();
    expect(stub.configure).toHaveBeenCalledWith({ offline: false });
    expect(instance.lastFrame()).toContain("Local-only mode: Off");
    instance.stdin.write("\u001b");
    await pause();
    instance.stdin.write("/helm");
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Compare models for your task");
  });
  it("exports reports through service and paginates all retained evidence", async () => {
    const stub = service();
    const plan = await stub.plan(["coding"], ["fixture/reference"], defaultOptions);
    const report = await stub.run(plan, new AbortController().signal);
    report.run.trials = Array.from({ length: 21 }, (_, index) => ({
      runId: report.run.id,
      provider: "fixture",
      modelId: "reference",
      taskId: `synthetic-task-${index}`,
      taskDigest: "synthetic",
      generationId: "synthetic",
      trialIndex: 0,
      status: "valid" as const,
      correctness: 1,
      elapsedMs: 0,
      inputTokens: { value: null, source: "fixture", unit: "tokens" },
      outputTokens: { value: null, source: "fixture", unit: "tokens" },
      evidence: [`Synthetic evidence ${index}`],
      responseDigest: null,
      parameters: {},
      error: null,
      startedAt: "2026-10-07",
      finishedAt: "2026-10-07",
    }));
    stub.results = vi.fn(async () => report);
    stub.exportReport = vi.fn(async (_id, format) => ({
      path: `/synthetic/reports/result.${format}`,
    }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/results");
    instance.stdin.write("\r");
    await pause();
    expect(stub.results).toHaveBeenCalledWith("latest");
    instance.stdin.write("h");
    await pause();
    expect(stub.exportReport).toHaveBeenCalledWith("synthetic-run", "html");
    expect(instance.lastFrame()).toContain("Export saved:");
    instance.stdin.write("e");
    await pause();
    expect(instance.lastFrame()).toContain("Evidence page 1/3");
    instance.stdin.write("\u001b[B");
    await pause();
    expect(instance.lastFrame()).toContain("Evidence page 2/3");
    instance.stdin.write("\u001b[B");
    await pause();
    expect(instance.lastFrame()).toContain("synthetic-task-20");
    expect(instance.lastFrame()).toContain("Evidence page 3/3");
  });
  it("filters model list without changing selected identity", async () => {
    const stub = service();
    stub.models = vi.fn(async () => ({
      models: [model, { ...model, modelId: "second", displayName: "Second demo" }],
      warnings: [],
    }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/models");
    instance.stdin.write("\r");
    await pause();
    instance.stdin.write("f");
    await pause();
    instance.stdin.write("second");
    await pause();
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Second demo");
    expect(instance.lastFrame()).not.toContain("Synthetic fixture");
    instance.stdin.write(" ");
    await pause();
    expect(instance.lastFrame()).toContain("1 selected");
  });
  it("renders responsive, plain, offline home without fabricated metrics", () => {
    for (const width of [100, 70, 40]) {
      const { instance } = mount(service(), width);
      const frame = instance.lastFrame()!;
      expect(frame).toContain("Compare models for your task");
      expect(frame).toContain("OFFLINE");
      expect(frame).not.toContain("89%");
      expect(frame).not.toContain("\u001b[");
    }
  });
  it("restores composer and focus after filtered palette escape", async () => {
    const { instance } = mount();
    await pause();
    instance.stdin.write("/");
    await pause();
    expect(instance.lastFrame()).toContain("Command palette");
    instance.stdin.write("doc");
    await pause();
    expect(instance.lastFrame()).toContain("/doctor");
    instance.stdin.write("\u001b");
    await pause();
    expect(instance.lastFrame()).toContain("Compare models for your task");
    expect(instance.lastFrame()).not.toContain("Command palette");
  });
  it("routes proposal, model selection and explicit reviewed run through the service", async () => {
    const { instance, stub } = mount();
    await pause();
    instance.stdin.write("Python debugging");
    instance.stdin.write("\r");
    await pause();
    expect(stub.propose).toHaveBeenCalledWith("Python debugging");
    expect(instance.lastFrame()).toContain("Proposed: coding");
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("SYNTHETIC FIXTURE");
    instance.stdin.write(" ");
    await pause();
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("Review benchmark");
    expect(stub.run).not.toHaveBeenCalled();
    for (let i = 0; i < 9; i++) {
      instance.stdin.write("\t");
      await pause();
    }
    instance.stdin.write("\r");
    await pause();
    expect(stub.run).toHaveBeenCalledTimes(1);
    instance.stdin.write("d");
    await pause();
    expect(instance.lastFrame()).toContain("synthetic-run");
    expect(instance.lastFrame()).toContain("more evidence");
  });
  it("shows no models and safe provider errors", async () => {
    const stub = service();
    stub.models = vi.fn(async () => ({ models: [], warnings: ["Local server offline"] }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/");
    await pause();
    instance.stdin.write("models");
    await pause();
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("No models discovered");
    expect(instance.lastFrame()).toContain("Local server offline");
  });
  it("keeps long platform names on one line in a narrow model list", async () => {
    const stub = service();
    stub.models = vi.fn(async () => ({
      models: [{ ...model, displayName: "A".repeat(200) }],
      warnings: [],
    }));
    const { instance } = mount(stub, 40);
    await pause();
    instance.stdin.write("/");
    await pause();
    instance.stdin.write("models");
    await pause();
    instance.stdin.write("\r");
    await pause();
    const frame = instance.lastFrame()!;
    expect(frame.split("\n").filter((line) => line.includes("AAAA"))).toHaveLength(1);
    expect(frame).toContain("Esc back");
  });
  it("prevents selection of catalog-only harness models", async () => {
    const stub = service();
    stub.models = vi.fn(async () => ({
      models: [
        { ...model, availability: "catalog_only" as const, harness: "opencode-harness" as const },
      ],
      warnings: [],
    }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/");
    await pause();
    instance.stdin.write("models");
    await pause();
    instance.stdin.write("\r");
    await pause();
    instance.stdin.write(" ");
    await pause();
    expect(instance.lastFrame()?.replace(/\s+/g, " ")).toContain(
      "Catalog-only harnesses remain gated",
    );
    expect(stub.plan).not.toHaveBeenCalled();
    instance.stdin.write("\r");
    await pause();
    expect(stub.plan).not.toHaveBeenCalled();
  });
  it("sanitizes terminal escape sequences in untrusted model identities", async () => {
    const stub = service();
    stub.models = vi.fn(async () => ({
      models: [
        {
          ...model,
          modelId: "evil\u001b[2Jname",
          displayName: "evil\u001b[2Jname",
          harness: "direct" as const,
        },
      ],
      warnings: [],
    }));
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("/");
    await pause();
    instance.stdin.write("models");
    await pause();
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("evilname");
    expect(instance.lastFrame()).not.toContain("\u001b[2J");
  });
  it("cancels active run then waits for persistence before second Ctrl+C exit", async () => {
    const stub = service();
    let settle: (() => void) | undefined;
    let cancelled = false;
    const original = stub.run;
    stub.run = vi.fn(
      (plan, signal) =>
        new Promise<Report>((resolve) => {
          signal.addEventListener("abort", () => {
            cancelled = true;
            settle = () => void original(plan, signal).then(resolve);
          });
        }),
    );
    const { instance } = mount(stub);
    await pause();
    instance.stdin.write("coding");
    instance.stdin.write("\r");
    await pause();
    instance.stdin.write("\r");
    await pause();
    instance.stdin.write(" ");
    await pause();
    instance.stdin.write("\r");
    await pause();
    for (let i = 0; i < 9; i++) {
      instance.stdin.write("\t");
      await pause();
    }
    instance.stdin.write("\r");
    await pause();
    expect(instance.lastFrame()).toContain("RUNNING");
    instance.stdin.write("\u0003");
    await pause();
    expect(cancelled).toBe(true);
    expect(instance.lastFrame()).toContain("saving partial results");
    instance.stdin.write("\u0003");
    await pause();
    expect(instance.lastFrame()).toContain("Waiting for cancellation");
    settle?.();
    await pause();
  });
});
