import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { DatabaseSync, backup } from "node:sqlite";
import { parentPort, workerData } from "node:worker_threads";
import type { Generation, RunRecord, Trial, Report } from "../domain/contracts.js";

const port = parentPort!;
const owner = randomUUID();
let db: DatabaseSync;
let readonly = false;
let registered = false;
let heartbeat: ReturnType<typeof setInterval> | undefined;
const json = (value: unknown) => JSON.stringify(value);
function transaction(action: () => void): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    action();
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
function writable(): void {
  if (readonly)
    throw new Error(
      "This database uses a newer schema; opened read-only. Upgrade Helm before writing.",
    );
}
function generation(g: Generation): void {
  const existing = db.prepare("SELECT snapshot FROM generations WHERE id=?").get(g.id);
  if (existing && existing.snapshot !== json(g))
    throw new Error("Immutable generation already exists with different content.");
  if (existing) return;
  db.prepare("INSERT INTO generations VALUES(?,?,?)").run(g.id, g.digest, json(g));
  for (const task of g.tasks)
    db.prepare("INSERT INTO tasks VALUES(?,?,?,?)").run(
      g.id,
      task.id,
      createHash("sha256").update(json(task)).digest("hex"),
      json(task),
    );
}
function getRun(id: string): RunRecord | null {
  const row = db.prepare("SELECT snapshot,status,finished_at FROM runs WHERE id=?").get(id);
  if (!row) return null;
  const run = JSON.parse(row.snapshot as string) as RunRecord;
  run.status = row.status as RunRecord["status"];
  run.finishedAt = row.finished_at as string | null;
  run.trials = db
    .prepare("SELECT snapshot FROM trials WHERE run_id=? ORDER BY rowid")
    .all(id)
    .map((t) => JSON.parse(t.snapshot as string) as Trial);
  return run;
}
async function initialize(): Promise<void> {
  const path = workerData.dbPath as string;
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  db = new DatabaseSync(path, {
    enableForeignKeyConstraints: true,
    enableDoubleQuotedStringLiterals: false,
    allowExtension: false,
  });
  db.exec("PRAGMA busy_timeout=5000");
  db.enableDefensive(true);
  const version = db.prepare("PRAGMA user_version").get()?.user_version as number;
  if (version > 1) {
    db.close();
    db = new DatabaseSync(path, { readOnly: true, allowExtension: false });
    readonly = true;
    return;
  }
  db.exec("PRAGMA journal_mode=WAL");
  if (version < 1) {
    if (path !== ":memory:") await backup(db, `${path}.pre-v1.backup`);
    transaction(() => {
      db.exec(`CREATE TABLE schema_migrations(version INTEGER PRIMARY KEY,applied_at TEXT NOT NULL);
      CREATE TABLE owners(id TEXT PRIMARY KEY,pid INTEGER NOT NULL,heartbeat INTEGER NOT NULL,closed INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE generations(id TEXT PRIMARY KEY,digest TEXT NOT NULL,snapshot TEXT NOT NULL);
      CREATE TABLE tasks(generation_id TEXT NOT NULL REFERENCES generations(id),task_id TEXT NOT NULL,digest TEXT NOT NULL,snapshot TEXT NOT NULL,PRIMARY KEY(generation_id,task_id));
      CREATE TABLE registry_releases(release INTEGER PRIMARY KEY,installed_at TEXT NOT NULL);
      CREATE TABLE release_generations(release INTEGER REFERENCES registry_releases(release),generation_id TEXT REFERENCES generations(id),PRIMARY KEY(release,generation_id));
      CREATE TABLE runs(id TEXT PRIMARY KEY,created_at TEXT NOT NULL,finished_at TEXT,status TEXT NOT NULL,snapshot TEXT NOT NULL,owner_id TEXT NOT NULL REFERENCES owners(id));
      CREATE TABLE run_generations(run_id TEXT REFERENCES runs(id),generation_id TEXT REFERENCES generations(id),PRIMARY KEY(run_id,generation_id));
      CREATE TABLE run_models(run_id TEXT REFERENCES runs(id),provider TEXT,model_id TEXT,snapshot TEXT NOT NULL,PRIMARY KEY(run_id,provider,model_id));
      CREATE TABLE trials(run_id TEXT,provider TEXT,model_id TEXT,task_id TEXT,generation_id TEXT,trial_index INTEGER CHECK(trial_index >= 0),snapshot TEXT NOT NULL,PRIMARY KEY(run_id,provider,model_id,task_id,trial_index),FOREIGN KEY(run_id,provider,model_id) REFERENCES run_models(run_id,provider,model_id),FOREIGN KEY(run_id,generation_id) REFERENCES run_generations(run_id,generation_id),FOREIGN KEY(generation_id,task_id) REFERENCES tasks(generation_id,task_id));
      CREATE TABLE recommendations(run_id TEXT REFERENCES runs(id),policy_version TEXT,evidence TEXT NOT NULL,PRIMARY KEY(run_id,policy_version));
      PRAGMA user_version=1;`);
      db.prepare("INSERT INTO schema_migrations VALUES(1,?)").run(new Date().toISOString());
    });
  }
  db.prepare("INSERT INTO owners VALUES(?,?,?,0)").run(owner, process.pid, Date.now());
  registered = true;
  heartbeat = setInterval(() => {
    try {
      db.prepare("UPDATE owners SET heartbeat=? WHERE id=?").run(Date.now(), owner);
    } catch {
      /* Main requests surface storage failures. */
    }
  }, 10000);
  heartbeat.unref();
}
function handle(operation: string, value: unknown): unknown {
  if (operation === "getRun") return getRun(value as string);
  if (operation === "getRecommendation") {
    const { runId, policyVersion } = value as { runId: string; policyVersion: string };
    const row = db
      .prepare("SELECT evidence FROM recommendations WHERE run_id=? AND policy_version=?")
      .get(runId, policyVersion);
    return row ? JSON.parse(row.evidence as string) : null;
  }
  if (operation === "listRuns")
    return db
      .prepare("SELECT id FROM runs ORDER BY created_at DESC,id DESC LIMIT ?")
      .all(value as number)
      .map((row) => getRun(row.id as string));
  if (operation === "close") {
    if (heartbeat) clearInterval(heartbeat);
    if (registered) db.prepare("UPDATE owners SET closed=1 WHERE id=?").run(owner);
    db.close();
    return;
  }
  if (operation === "recoverInterrupted" && readonly) return 0;
  writable();
  if (operation === "recordRecommendation") {
    const { runId, recommendation } = value as {
      runId: string;
      recommendation: Report["recommendation"];
    };
    transaction(() => {
      const run = db.prepare("SELECT status FROM runs WHERE id=?").get(runId);
      if (!run || run.status === "running")
        throw new Error("Recommendation requires a finalized run.");
      const previous = db
        .prepare("SELECT evidence FROM recommendations WHERE run_id=? AND policy_version=?")
        .get(runId, recommendation.policyVersion);
      if (previous) {
        if (previous.evidence !== json(recommendation))
          throw new Error("Immutable recommendation already exists with different evidence.");
        return;
      }
      db.prepare("INSERT INTO recommendations VALUES(?,?,?)").run(
        runId,
        recommendation.policyVersion,
        json(recommendation),
      );
    });
    return;
  }
  if (operation === "beginRun") {
    const run = value as RunRecord;
    if (run.status !== "running" || run.trials.length)
      throw new Error("New runs must be running with no trials.");
    transaction(() => {
      for (const g of run.generations) generation(g);
      db.prepare("INSERT INTO runs VALUES(?,?,?,?,?,?)").run(
        run.id,
        run.createdAt,
        run.finishedAt,
        run.status,
        json({ ...run, trials: [] }),
        owner,
      );
      for (const g of run.generations)
        db.prepare("INSERT INTO run_generations VALUES(?,?)").run(run.id, g.id);
      for (const m of run.models)
        db.prepare("INSERT INTO run_models VALUES(?,?,?,?)").run(
          run.id,
          m.provider,
          m.modelId,
          json(m),
        );
    });
    return;
  }
  if (operation === "recordTrial") {
    const trial = value as Trial;
    const run = db.prepare("SELECT status,owner_id FROM runs WHERE id=?").get(trial.runId);
    if (run?.status !== "running" || run.owner_id !== owner)
      throw new Error("Trial requires an active run owned by this store.");
    const task = db
      .prepare("SELECT digest FROM tasks WHERE generation_id=? AND task_id=?")
      .get(trial.generationId, trial.taskId);
    if (task?.digest !== trial.taskDigest)
      throw new Error("Trial task digest does not match its immutable definition.");
    transaction(() => {
      db.prepare("INSERT INTO trials VALUES(?,?,?,?,?,?,?)").run(
        trial.runId,
        trial.provider,
        trial.modelId,
        trial.taskId,
        trial.generationId,
        trial.trialIndex,
        json(trial),
      );
    });
    return;
  }
  if (operation === "finalizeRun") {
    const run = value as RunRecord;
    const previous = db.prepare("SELECT snapshot,status,owner_id FROM runs WHERE id=?").get(run.id);
    if (previous?.status !== "running" || previous.owner_id !== owner || run.status === "running")
      throw new Error("Only an owned active run can be finalized.");
    const original = JSON.parse(previous.snapshot as string) as RunRecord;
    if (
      json(original.models.map((model) => [model.provider, model.modelId])) !==
      json(run.models.map((model) => [model.provider, model.modelId]))
    )
      throw new Error("Run definitions are immutable.");
    if (
      json({
        ...original,
        status: run.status,
        finishedAt: run.finishedAt,
        warnings: run.warnings,
        models: run.models,
        trials: [],
      }) !== json({ ...run, trials: [] })
    )
      throw new Error("Run definitions are immutable.");
    transaction(() => {
      db.prepare("UPDATE runs SET status=?,finished_at=?,snapshot=? WHERE id=?").run(
        run.status,
        run.finishedAt,
        json({ ...run, trials: [] }),
        run.id,
      );
    });
    return;
  }
  if (operation === "saveRegistry") {
    const { release, generations } = value as { release: number; generations: Generation[] };
    transaction(() => {
      if (db.prepare("SELECT release FROM registry_releases WHERE release=?").get(release)) {
        const existing = db
          .prepare(
            "SELECT generation_id FROM release_generations WHERE release=? ORDER BY generation_id",
          )
          .all(release)
          .map((row) => row.generation_id);
        if (json(existing) !== json(generations.map((g) => g.id).sort()))
          throw new Error("Immutable registry release already exists with different generations.");
      }
      for (const g of generations) generation(g);
      db.prepare("INSERT OR IGNORE INTO registry_releases VALUES(?,?)").run(
        release,
        new Date().toISOString(),
      );
      for (const g of generations)
        db.prepare("INSERT OR IGNORE INTO release_generations VALUES(?,?)").run(release, g.id);
    });
    return;
  }
  if (operation === "recoverInterrupted") {
    let count = 0;
    transaction(() => {
      for (const row of db
        .prepare(
          "SELECT runs.id,owners.pid,owners.closed,owners.heartbeat FROM runs JOIN owners ON owners.id=runs.owner_id WHERE runs.status='running'",
        )
        .all()) {
        let alive = true;
        try {
          process.kill(row.pid as number, 0);
        } catch (error) {
          alive = (error as NodeJS.ErrnoException).code !== "ESRCH";
        }
        if (row.closed !== 1 && (alive || Date.now() - (row.heartbeat as number) < 30000)) continue;
        db.prepare("UPDATE runs SET status='interrupted',finished_at=? WHERE id=?").run(
          new Date().toISOString(),
          row.id as string,
        );
        count++;
      }
    });
    return count;
  }
  throw new Error("Unknown storage operation.");
}
let queue = Promise.resolve();
port.on("message", (message: { id: number; operation: string; value: unknown }) => {
  queue = queue.then(async () => {
    try {
      const value =
        message.operation === "initialize"
          ? await initialize()
          : handle(message.operation, message.value);
      port.postMessage({ id: message.id, value });
    } catch (error) {
      const known =
        error instanceof Error &&
        /^(This database uses|Immutable generation|Immutable recommendation|Recommendation requires|New runs must|Trial requires|Trial task|Only an owned|Run definitions)/.test(
          error.message,
        );
      port.postMessage({
        id: message.id,
        error: known
          ? (error as Error).message
          : "Storage operation failed; verify database integrity and available disk space.",
      });
    }
  });
});
