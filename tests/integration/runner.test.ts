import { describe, expect, it } from "vitest";
import { LocalRegistry } from "../../src/registry/index.js";
import { defaults } from "../../src/config/config.js";
import { FakeProvider } from "../../src/providers/index.js";
import { executeRun, planRun } from "../../src/benchmarks/runner.js";
import { makeReport } from "../../src/benchmarks/score.js";
import { HelmError } from "../../src/domain/errors.js";
import { MemoryStore } from "../fixtures/memory-store.js";
import type { RunOptions } from "../../src/domain/contracts.js";
const options: RunOptions = {
  profile: "standard",
  mode: "stable",
  taskCap: 24,
  repeats: 2,
  concurrency: 1,
  timeoutMs: 1000,
  deadlineMs: 60000,
  maxRequests: 4096,
  maxOutputTokens: 1024,
  seed: 42,
  allowRemote: false,
};
async function setup(overrides: Partial<RunOptions> = {}) {
  const generations = await new LocalRegistry(defaults("tmp/runner-fixture")).resolve(["coding"]);
  const provider = new FakeProvider(
    (request) =>
      generations[0]!.tasks.find((task) => task.prompt === request.prompt)?.evaluator.type ===
      "exact"
        ? (
            generations[0]!.tasks.find((task) => task.prompt === request.prompt)!.evaluator as {
              expected: string;
            }
          ).expected
        : "OK",
    ["a", "b"],
  );
  const models = (await provider.discover()).map((model) => ({
    ...model,
    availability: "callable" as const,
  }));
  const plan = planRun(generations, models, { ...options, ...overrides });
  return { provider, plan, store: new MemoryStore() };
}
describe("runner and evidence policy", () => {
  it("records actual counts, nullable usage and no raw response by default", async () => {
    const { provider, plan, store } = await setup({ profile: "quick", taskCap: 12, repeats: 1 });
    const run = await executeRun(plan, [provider], store, new AbortController().signal);
    const report = makeReport(run);
    expect(run.trials).toHaveLength(24);
    expect(
      run.trials.every(
        (trial) => trial.rawResponse === undefined && trial.inputTokens.value === null,
      ),
    ).toBe(true);
    expect(report.recommendation.status).toBe("insufficient_evidence");
    expect(report.summaries[0]!.coverage).toBe(1);
  });
  it("requires the request budget to include probes and rejects duplicate models", async () => {
    const { plan } = await setup({ taskCap: 2, repeats: 1 });
    expect(() =>
      planRun(
        plan.generations,
        plan.models.map((model) => ({ ...model, availability: "unknown" })),
        { ...plan.options, maxRequests: 5 },
      ),
    ).toThrow("probes count");
    expect(() =>
      planRun(plan.generations, [plan.models[0]!, plan.models[0]!], plan.options),
    ).toThrow("Duplicate");
  });
  it("allows planning remote review but makes no call without consent", async () => {
    const { provider, plan, store } = await setup();
    const remote = planRun(
      plan.generations,
      plan.models.map((model) => ({ ...model, isLocal: false, harness: "direct" })),
      plan.options,
    );
    await expect(
      executeRun(remote, [provider], store, new AbortController().signal),
    ).rejects.toThrow("authorization");
    expect(store.runs.size).toBe(0);
  });
  it("keeps equivalent usage differences out of parameter comparisons", async () => {
    const { provider, plan, store } = await setup();
    const run = await executeRun(plan, [provider], store, new AbortController().signal);
    run.trials.forEach((trial, index) => {
      trial.parameters.auxiliaryUsage = { cache: index };
    });
    expect(makeReport(run).recommendation.winners).toEqual(["fixture/a", "fixture/b"]);
  });
  it("permits 95% coverage with common complete tasks but abstains for unequal harnesses", async () => {
    const { provider, plan, store } = await setup();
    const run = await executeRun(plan, [provider], store, new AbortController().signal);
    const hash = run.trials[0]!.taskDigest;
    for (const model of ["a", "b"]) {
      const trial = run.trials.find(
        (entry) => entry.modelId === model && entry.taskDigest === hash,
      )!;
      trial.status = "failed";
      trial.correctness = null;
    }
    run.status = "partial";
    expect(makeReport(run).recommendation.status).toBe("eligible");
    run.models[1]!.harness = "opencode-harness";
    expect(makeReport(run).recommendation.status).toBe("insufficient_evidence");
  });
  it("uses declared task weights on the common ranking set", async () => {
    const { provider, plan, store } = await setup();
    const heavy = new Set(plan.tasks.slice(0, 2).map(({ task }) => task.id));
    for (const generation of plan.generations)
      for (const task of generation.tasks) if (heavy.has(task.id)) task.weight = 100;
    const run = await executeRun(plan, [provider], store, new AbortController().signal);
    for (const trial of run.trials)
      trial.correctness =
        trial.modelId === "a" ? Number(!heavy.has(trial.taskId)) : Number(heavy.has(trial.taskId));
    const report = makeReport(run);
    expect(report.recommendation.winners).toEqual(["fixture/b"]);
    expect(report.summaries[1]!.correctness!).toBeGreaterThan(report.summaries[0]!.correctness!);
  });
  it("persists cancelled scheduled trials and never probes after pre-cancellation", async () => {
    const { provider, plan, store } = await setup({ taskCap: 2, repeats: 1 });
    let calls = 0;
    provider.probe = async () => {
      calls++;
      throw new Error("must not run");
    };
    plan.models.forEach((model) => {
      model.availability = "unknown";
    });
    const controller = new AbortController();
    controller.abort();
    const run = await executeRun(plan, [provider], store, controller.signal);
    expect(calls).toBe(0);
    expect(run.status).toBe("cancelled");
    expect(run.trials).toHaveLength(4);
  });
  it("classifies per-request aborts as timeouts rather than user cancellation", async () => {
    const { provider, plan, store } = await setup({ taskCap: 1, repeats: 1, timeoutMs: 10 });
    provider.generate = async (_request, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener(
          "abort",
          () => reject(new HelmError("Cancelled", "provider signal")),
          { once: true },
        );
      });
    const run = await executeRun(plan, [provider], store, new AbortController().signal);
    expect(run.trials.every((trial) => trial.error?.code === "RequestTimeout")).toBe(true);
  });
  it("waits for cancelled concurrent work before finalizing a persistence failure", async () => {
    const { provider, plan, store } = await setup({ taskCap: 3, repeats: 1, concurrency: 2 });
    let calls = 0;
    let active = 0;
    let finalizedWhileActive = false;
    provider.generate = async (_request, signal) => {
      calls++;
      active++;
      try {
        if (calls === 1)
          return {
            text: "x",
            inputTokens: { value: null, source: "fixture", unit: "tokens" },
            outputTokens: { value: null, source: "fixture", unit: "tokens" },
            elapsedMs: 1,
            parameters: {},
          };
        return await new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(new HelmError("Cancelled", "cancelled")), {
            once: true,
          });
        });
      } finally {
        active--;
      }
    };
    store.recordTrial = async () => {
      throw new Error("disk full fixture");
    };
    store.finalizeRun = async () => {
      finalizedWhileActive = active > 0;
    };
    await expect(executeRun(plan, [provider], store, new AbortController().signal)).rejects.toThrow(
      "persist",
    );
    expect(finalizedWhileActive).toBe(false);
    expect(calls).toBe(2);
  });
});
