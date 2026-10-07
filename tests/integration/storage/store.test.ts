import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, rm, copyFile } from "node:fs/promises";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { SqliteStore } from "../../../src/storage/index.js";
import type { RunRecord, Trial } from "../../../src/domain/contracts.js";
const stores: SqliteStore[] = [];
const directories: string[] = [];
afterEach(async () => {
  for (const store of stores.splice(0)) await store.close();
  for (const directory of directories.splice(0))
    await rm(directory, { recursive: true, force: true });
});
const model = {
  provider: "fixture",
  modelId: "fake",
  displayName: "Fake",
  availability: "callable" as const,
  capabilities: {},
  isLocal: true,
  contextLength: null,
  observedAt: "2026-10-07",
  snapshot: "snapshot",
  adapterVersion: "1",
  harness: "fixture" as const,
  metadata: {},
};
function run(id = "run-1"): RunRecord {
  return {
    schemaVersion: "1.0",
    id,
    createdAt: "2026-10-07T00:00:00Z",
    finishedAt: null,
    status: "running",
    generations: [
      {
        schemaVersion: "1.0",
        id: "reasoning-1",
        suite: "reasoning",
        version: 1,
        createdAt: "2026-10-07",
        scoringVersion: "1.0",
        digest: "a".repeat(64),
        tasks: [
          {
            schemaVersion: "1.0",
            id: "task-1",
            version: "1",
            category: "reasoning",
            role: "anchor",
            prompt: "2+2?",
            evaluator: { type: "exact", expected: "4", normalize: true },
            evaluatorVersion: "1.0",
            weight: 1,
            provenance: { source: "Helm", license: "MIT", reference: "Arithmetic" },
          },
        ],
      },
    ],
    models: [model],
    options: {
      profile: "quick",
      mode: "stable",
      taskCap: 1,
      repeats: 1,
      concurrency: 1,
      timeoutMs: 1000,
      deadlineMs: 10000,
      maxRequests: 1,
      maxOutputTokens: 32,
      seed: 1,
      allowRemote: false,
    },
    runtime: process.version,
    environment: {},
    trials: [],
    warnings: [],
  };
}
function trial(runId = "run-1"): Trial {
  return {
    runId,
    provider: "fixture",
    modelId: "fake",
    taskId: "task-1",
    taskDigest: createHash("sha256")
      .update(JSON.stringify(run().generations[0]!.tasks[0]))
      .digest("hex"),
    generationId: "reasoning-1",
    trialIndex: 0,
    status: "valid",
    correctness: 1,
    elapsedMs: 12,
    inputTokens: { value: null, source: "fixture", unit: "tokens" },
    outputTokens: { value: null, source: "fixture", unit: "tokens" },
    evidence: ["exact"],
    responseDigest: "c".repeat(64),
    parameters: {},
    error: null,
    startedAt: "2026-10-07T00:00:00Z",
    finishedAt: "2026-10-07T00:00:01Z",
  };
}
function store(path = ":memory:") {
  const value = new SqliteStore(path);
  stores.push(value);
  return value;
}
async function path() {
  const directory = await mkdtemp(join(tmpdir(), "helm-storage-"));
  directories.push(directory);
  return join(directory, "history.sqlite");
}
describe("worker SQLite store", () => {
  it("persists immutable recommendations only for finalized runs", async () => {
    const file = await path();
    const first = store(file);
    const recommendation = {
      policyVersion: "1.0" as const,
      status: "insufficient_evidence" as const,
      winners: [],
      commonTasks: 1,
      reason: "Fixture evidence",
      criterion: "correctness",
      excludedTrials: 0,
    };
    await expect(first.recordRecommendation("unknown", recommendation)).rejects.toThrow(
      "finalized run",
    );
    await first.beginRun(run());
    await expect(first.recordRecommendation("run-1", recommendation)).rejects.toThrow(
      "finalized run",
    );
    await first.finalizeRun({ ...run(), status: "completed" });
    await first.recordRecommendation("run-1", recommendation);
    await first.recordRecommendation("run-1", recommendation);
    await expect(
      first.recordRecommendation("run-1", { ...recommendation, reason: "Changed evidence" }),
    ).rejects.toThrow("Immutable recommendation");
    await first.close();
    const second = store(file);
    expect(await second.getRecommendation("run-1", "1.0")).toEqual(recommendation);
    expect(await second.getRecommendation("run-1", "future")).toBeNull();
    expect(await second.getRecommendation("unknown", "1.0")).toBeNull();
  });
  it("recovers a forcibly killed process after stale-owner protection expires", async () => {
    const file = await path();
    const child = fork(fileURLToPath(new URL("./child-fixture.ts", import.meta.url)), [file], {
      execArgv: ["--import", "tsx"],
      stdio: ["ignore", "ignore", "ignore", "ipc"],
    });
    try {
      await new Promise<void>((resolve, reject) => {
        child.once("message", () => resolve());
        child.once("error", reject);
        child.once("exit", (code) => reject(new Error(`Fixture exited early: ${code}`)));
        child.send(run());
      });
      const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
      child.kill("SIGKILL");
      await exited;
      const inspection = new DatabaseSync(file);
      inspection.prepare("UPDATE owners SET heartbeat=?").run(Date.now() - 31000);
      inspection.close();
      const recovered = store(file);
      expect(await recovered.recoverInterrupted()).toBe(1);
      expect((await recovered.getRun("run-1"))?.status).toBe("interrupted");
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  });
  it("restores a SQLite migration backup preserving existing data", async () => {
    const file = await path();
    const original = new DatabaseSync(file);
    original.exec(
      "CREATE TABLE fixture_notes(value TEXT); INSERT INTO fixture_notes VALUES('preserved')",
    );
    original.close();
    const migrated = store(file);
    await migrated.initialize();
    await migrated.close();
    const restoredFile = `${file}.restored`;
    await copyFile(`${file}.pre-v1.backup`, restoredFile);
    const restored = store(restoredFile);
    await restored.initialize();
    await restored.close();
    const inspection = new DatabaseSync(restoredFile);
    expect(inspection.prepare("SELECT value FROM fixture_notes").get()?.value).toBe("preserved");
    expect(inspection.prepare("PRAGMA user_version").get()?.user_version).toBe(1);
    inspection.close();
  });
  it("pins task digests and release membership, allowing final probed model snapshots", async () => {
    const value = store();
    const record = run();
    await value.beginRun(record);
    await expect(value.recordTrial({ ...trial(), taskDigest: "0".repeat(64) })).rejects.toThrow(
      "task digest",
    );
    await value.saveRegistry(1, record.generations);
    await expect(value.saveRegistry(1, [])).rejects.toMatchObject({
      data: { code: "StorageError" },
    });
    await expect(
      value.finalizeRun({
        ...record,
        status: "completed",
        models: [{ ...model, modelId: "other" }],
      }),
    ).rejects.toThrow("immutable");
    await value.finalizeRun({
      ...record,
      status: "completed",
      models: [{ ...model, snapshot: "probed" }],
    });
    expect((await value.getRun(record.id))?.models[0]?.snapshot).toBe("probed");
  });
  it("persists immutable definitions, trials and null metrics without raw output", async () => {
    const value = store();
    const record = run();
    await value.beginRun(record);
    await value.recordTrial(trial());
    await value.finalizeRun({
      ...record,
      status: "completed",
      finishedAt: "2026-10-07T00:00:02Z",
      trials: [trial()],
    });
    const saved = await value.getRun(record.id);
    expect(saved?.trials[0]?.inputTokens.value).toBeNull();
    expect(saved?.trials[0]).not.toHaveProperty("rawResponse");
    expect(saved?.status).toBe("completed");
    expect(await value.listRuns()).toHaveLength(1);
    expect(await value.getRun("missing")).toBeNull();
  });
  it("rejects duplicate trials and invalid foreign keys atomically", async () => {
    const value = store();
    await value.beginRun(run());
    await value.recordTrial(trial());
    await expect(value.recordTrial(trial())).rejects.toMatchObject({
      data: { code: "StorageError" },
    });
    await expect(
      value.recordTrial({ ...trial(), taskId: "missing", trialIndex: 1 }),
    ).rejects.toMatchObject({ data: { code: "StorageError" } });
    expect((await value.getRun("run-1"))?.trials).toHaveLength(1);
  });
  it("rejects changed generation definitions and finalized run definitions", async () => {
    const value = store();
    const record = run();
    await value.beginRun(record);
    await expect(
      value.saveRegistry(1, [{ ...record.generations[0]!, digest: "d".repeat(64) }]),
    ).rejects.toThrow("Immutable generation");
    await expect(
      value.finalizeRun({ ...record, status: "completed", runtime: "changed" }),
    ).rejects.toThrow("immutable");
  });
  it("does not recover another active store, but recovers a closed owner", async () => {
    const file = await path();
    const first = store(file);
    const second = store(file);
    await first.beginRun(run());
    expect(await second.recoverInterrupted()).toBe(0);
    await first.close();
    expect(await second.recoverInterrupted()).toBe(1);
    expect((await second.getRun("run-1"))?.status).toBe("interrupted");
    expect(await second.recoverInterrupted()).toBe(0);
  });
  it("loads disk history and newer schemas read-only", async () => {
    const file = await path();
    const first = store(file);
    await first.beginRun(run());
    await first.close();
    const db = new DatabaseSync(file);
    db.exec("PRAGMA user_version=2");
    db.close();
    const second = store(file);
    await second.initialize();
    expect(await second.listRuns()).toHaveLength(1);
    await expect(second.beginRun(run("run-2"))).rejects.toThrow("read-only");
  });
  it("rolls back failed migrations and leaves the original schema intact", async () => {
    const file = await path();
    const db = new DatabaseSync(file);
    db.exec("CREATE TABLE tasks(existing TEXT)");
    db.close();
    const value = store(file);
    await expect(value.initialize()).rejects.toMatchObject({ data: { code: "StorageError" } });
    await value.close();
    const inspection = new DatabaseSync(file);
    expect(inspection.prepare("PRAGMA user_version").get()?.user_version).toBe(0);
    expect(
      inspection.prepare("SELECT name FROM sqlite_master WHERE name='schema_migrations'").get(),
    ).toBeUndefined();
    expect(
      inspection.prepare("SELECT name FROM sqlite_master WHERE name='tasks'").get(),
    ).toBeDefined();
    inspection.close();
  });
  it("uses a worker so queued database operations leave the event loop responsive", async () => {
    const value = store();
    await value.beginRun(run());
    let ticks = 0;
    const timer = setInterval(() => ticks++, 1);
    await Promise.all(Array.from({ length: 250 }, () => value.listRuns()));
    clearInterval(timer);
    expect(ticks).toBeGreaterThan(0);
  });
});
