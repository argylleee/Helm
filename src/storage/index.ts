import { existsSync } from "node:fs";
import { Worker } from "node:worker_threads";
import { HelmError } from "../domain/errors.js";
import type { Generation, ResultStore, RunRecord, Trial, Report } from "../domain/contracts.js";
import {
  generationSchema,
  runSchema,
  trialSchema,
  recommendationSchema,
} from "../domain/schemas.js";

/** All SQLite access is serialized in a dedicated worker. */
export class SqliteStore implements ResultStore {
  private worker: Worker | undefined;
  private nextId = 0;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (error: unknown) => void }
  >();
  private initializing: Promise<void> | undefined;
  private closed = false;
  constructor(private readonly dbPath: string) {}
  initialize(): Promise<void> {
    if (this.closed) return Promise.reject(new HelmError("StorageError", "Storage is closed."));
    if (this.initializing) return this.initializing;
    const compiled = new URL("./worker.js", import.meta.url);
    // --input-type is only valid for eval/stdin; do not inherit it into a file worker.
    const execArgv = process.execArgv.filter(
      (arg, index, args) => !arg.startsWith("--input-type") && args[index - 1] !== "--input-type",
    );
    this.worker = existsSync(compiled)
      ? new Worker(compiled, { execArgv, workerData: { dbPath: this.dbPath } })
      : new Worker(
          `const { workerData } = require('node:worker_threads'); (async () => { const { register } = await import('tsx/esm/api'); register(); await import(workerData.module); })();`,
          {
            eval: true,
            execArgv,
            workerData: {
              dbPath: this.dbPath,
              module: new URL("./worker.ts", import.meta.url).href,
            },
          },
        );
    this.worker.on("message", (message: { id: number; value?: unknown; error?: string }) => {
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      if (message.error) request.reject(new HelmError("StorageError", message.error));
      else request.resolve(message.value);
    });
    this.worker.on("error", () => this.failPending());
    this.worker.on("exit", () => this.failPending());
    this.initializing = this.request("initialize").then(() => undefined);
    return this.initializing;
  }
  private failPending(): void {
    this.closed = true;
    for (const request of this.pending.values())
      request.reject(new HelmError("StorageError", "Storage worker stopped unexpectedly."));
    this.pending.clear();
  }
  private request(operation: string, value?: unknown): Promise<unknown> {
    if (!this.worker || this.closed)
      return Promise.reject(new HelmError("StorageError", "Storage is not available."));
    return new Promise((resolve, reject) => {
      const id = ++this.nextId;
      this.pending.set(id, { resolve, reject });
      this.worker?.postMessage({ id, operation, value });
    });
  }
  private async call(operation: string, value?: unknown): Promise<unknown> {
    await this.initialize();
    return this.request(operation, value);
  }
  async beginRun(run: RunRecord): Promise<void> {
    await this.call("beginRun", runSchema.parse(run));
  }
  async recordTrial(trial: Trial): Promise<void> {
    await this.call("recordTrial", trialSchema.parse(trial));
  }
  async finalizeRun(run: RunRecord): Promise<void> {
    await this.call("finalizeRun", runSchema.parse(run));
  }
  async getRun(id: string): Promise<RunRecord | null> {
    const result = await this.call("getRun", id);
    return result === null ? null : runSchema.parse(result);
  }
  async listRuns(limit = 100): Promise<RunRecord[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 10000)
      throw new HelmError("StorageError", "History limit must be between 1 and 10000.");
    return ((await this.call("listRuns", limit)) as unknown[]).map((run) => runSchema.parse(run));
  }
  async recoverInterrupted(): Promise<number> {
    return (await this.call("recoverInterrupted")) as number;
  }
  async recordRecommendation(
    runId: string,
    recommendation: Report["recommendation"],
  ): Promise<void> {
    await this.call("recordRecommendation", {
      runId,
      recommendation: recommendationSchema.parse(recommendation),
    });
  }
  async getRecommendation(
    runId: string,
    policyVersion: string,
  ): Promise<Report["recommendation"] | null> {
    const result = await this.call("getRecommendation", { runId, policyVersion });
    return result === null ? null : recommendationSchema.parse(result);
  }
  async saveRegistry(release: number, generations: Generation[]): Promise<void> {
    if (!Number.isInteger(release) || release < 0)
      throw new HelmError("StorageError", "Invalid registry release.");
    await this.call("saveRegistry", {
      release,
      generations: generations.map((g) => generationSchema.parse(g)),
    });
  }
  async close(): Promise<void> {
    if (this.closed) return;
    if (this.worker) {
      try {
        await this.request("close");
      } finally {
        this.closed = true;
        await this.worker.terminate();
      }
    } else this.closed = true;
  }
}
