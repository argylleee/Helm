import type {
  Generation,
  Report,
  ResultStore,
  RunRecord,
  Trial,
} from "../../src/domain/contracts.js";
export class MemoryStore implements ResultStore {
  runs = new Map<string, RunRecord>();
  recommendations = new Map<string, Report["recommendation"]>();
  async initialize() {}
  async beginRun(run: RunRecord) {
    this.runs.set(run.id, structuredClone(run));
  }
  async recordTrial(trial: Trial) {
    this.runs.get(trial.runId)!.trials.push(structuredClone(trial));
  }
  async finalizeRun(run: RunRecord) {
    this.runs.set(run.id, structuredClone(run));
  }
  async getRun(id: string) {
    return structuredClone(this.runs.get(id) ?? null);
  }
  async listRuns(limit = 100) {
    return structuredClone([...this.runs.values()].reverse().slice(0, limit));
  }
  async recoverInterrupted() {
    return 0;
  }
  async saveRegistry(_release: number, _generations: Generation[]) {}
  async recordRecommendation(id: string, value: Report["recommendation"]) {
    this.recommendations.set(id, structuredClone(value));
  }
  async getRecommendation(id: string, _version: string) {
    return structuredClone(this.recommendations.get(id) ?? null);
  }
  async close() {}
}
