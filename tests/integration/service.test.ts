import { expect, it } from "vitest";
import { HelmService } from "../../src/app/service.js";
import { defaults } from "../../src/config/config.js";
import { LocalRegistry } from "../../src/registry/index.js";
import { FakeProvider } from "../../src/providers/index.js";
import { executeRun, planRun } from "../../src/benchmarks/runner.js";
import { MemoryStore } from "../fixtures/memory-store.js";
import { defaultOptions } from "../../src/tui/index.js";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { SqliteStore } from "../../src/storage/index.js";
it("compares actual scheduled shared anchors and strips retained raw outputs", async () => {
  const config = defaults("tmp/service-fixture");
  const registry = new LocalRegistry(config);
  const store = new MemoryStore();
  const provider = new FakeProvider(() => "private raw output", ["a"]);
  const models = (await provider.discover()).map((model) => ({
    ...model,
    availability: "callable" as const,
  }));
  const generations = await registry.resolve(["coding"]);
  const plan = planRun(generations, models, defaultOptions);
  const first = await executeRun(
    plan,
    [provider],
    store,
    new AbortController().signal,
    undefined,
    true,
  );
  const second = await executeRun(
    plan,
    [provider],
    store,
    new AbortController().signal,
    undefined,
    true,
  );
  const service = new HelmService(config, [provider], registry, store, true);
  const comparison = await service.compare([first.id, second.id]);
  expect(comparison.commonTasks).toBe(8);
  expect(comparison.reports[0]!.summaries[0]!.scheduled).toBe(8);
  expect(
    comparison.reports.every((report) =>
      report.run.trials.every((trial) => trial.rawResponse === undefined),
    ),
  ).toBe(true);
  const changedPlan = planRun(generations, models, { ...defaultOptions, seed: 5 });
  const third = await executeRun(changedPlan, [provider], store, new AbortController().signal);
  const comparison2 = await service.compare([first.id, third.id]);
  const observedShared = first.trials.filter(
    (trial) =>
      trial.generationId === "coding-2026.10.0" &&
      generations[0]!.tasks.some((task) => task.id === trial.taskId && task.role === "anchor") &&
      third.trials.some((other) => other.taskDigest === trial.taskDigest),
  ).length;
  expect(comparison2.commonTasks).toBe(observedShared);
  const differentTimeout = planRun(generations, models, { ...defaultOptions, timeoutMs: 10 });
  const fourth = await executeRun(
    differentTimeout,
    [provider],
    store,
    new AbortController().signal,
  );
  await expect(service.compare([first.id, fourth.id])).rejects.toMatchObject({
    data: { code: "IncompatibleComparison" },
  });
  const differentEffort = planRun(generations, models, {
    ...defaultOptions,
    reasoningEffort: "high",
  });
  const fifth = await executeRun(differentEffort, [provider], store, new AbortController().signal);
  await expect(service.compare([first.id, fifth.id])).rejects.toMatchObject({
    data: { code: "IncompatibleComparison" },
  });
  for (const trial of second.trials)
    trial.parameters.comparison = { adapter: { harness: "different-policy" } };
  await store.finalizeRun(second);
  await expect(service.compare([first.id, second.id])).rejects.toMatchObject({
    data: { code: "IncompatibleComparison" },
  });
});

it("keeps compatible newer-schema history readable through the application service", async () => {
  await mkdir("tmp/service", { recursive: true });
  const directory = await mkdtemp(resolve("tmp/service/readonly-"));
  const file = join(directory, "history.db");
  const store = new SqliteStore(file);
  await store.initialize();
  await store.close();
  const db = new DatabaseSync(file);
  db.exec("PRAGMA user_version=2");
  db.close();
  const config = defaults(directory);
  const service = new HelmService(config, [], new LocalRegistry(config), new SqliteStore(file));
  try {
    expect(await service.history()).toEqual([]);
  } finally {
    await service.close();
  }
});

it("contains background update filesystem failures and cancels a pending update on close", async () => {
  await mkdir("tmp/service", { recursive: true });
  const directory = await mkdtemp(resolve("tmp/service/update-"));
  const obstacle = join(directory, "file");
  await writeFile(obstacle, "not a directory");
  const blockedConfig = { ...defaults(obstacle), registryUrl: "https://registry.example.test/" };
  const blocked = new HelmService(
    blockedConfig,
    [],
    new LocalRegistry(blockedConfig),
    new MemoryStore(),
  );
  expect((await blocked.autoUpdate()).checked).toBe(false);
  await blocked.close();
  let entered!: () => void;
  const started = new Promise<void>((resolveStarted) => {
    entered = resolveStarted;
  });
  const config = { ...defaults(directory), registryUrl: "https://registry.example.test/" };
  const registry = new LocalRegistry(config);
  registry.apply = async (signal) => {
    entered();
    await new Promise<void>((resolveAbort) => {
      if (signal?.aborted) resolveAbort();
      else signal?.addEventListener("abort", () => resolveAbort(), { once: true });
    });
    return { installed: false, release: null };
  };
  const service = new HelmService(config, [], registry, new MemoryStore());
  const update = service.autoUpdate();
  await started;
  await service.close();
  expect((await update).checked).toBe(true);
});
