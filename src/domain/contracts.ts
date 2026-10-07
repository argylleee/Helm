import type { z } from "zod";
import type * as s from "./schemas.js";
export type DiscoveredModel = z.infer<typeof s.modelSchema>;
export type Metric = z.infer<typeof s.metricSchema>;
export type HelmErrorData = z.infer<typeof s.errorSchema>;
export type Task = z.infer<typeof s.taskSchema>;
export type Generation = z.infer<typeof s.generationSchema>;
export type RegistryManifest = z.infer<typeof s.manifestSchema>;
export type Config = z.infer<typeof s.configSchema>;
export type RunOptions = z.infer<typeof s.runOptionsSchema>;
export type Trial = z.infer<typeof s.trialSchema>;
export type RunRecord = z.infer<typeof s.runSchema>;
export type Report = z.infer<typeof s.reportSchema>;
export type CliResponse = z.infer<typeof s.cliResponseSchema>;
export type GenerationRequest = {
  model: DiscoveredModel;
  prompt: string;
  system?: string;
  temperature?: number;
  reasoningEffort?: "low" | "medium" | "high" | "xhigh" | "max" | "ultra";
  maxOutputTokens: number;
  timeoutMs: number;
};
export type GenerationResult = {
  text: string;
  inputTokens: Metric;
  outputTokens: Metric;
  elapsedMs: number;
  requestId?: string;
  parameters: Record<string, unknown>;
};
export interface ModelProvider {
  readonly id: string;
  health(
    signal?: AbortSignal,
  ): Promise<{ status: "ok" | "degraded" | "unavailable"; details?: string }>;
  discover(signal?: AbortSignal): Promise<DiscoveredModel[]>;
  probe(model: DiscoveredModel, signal: AbortSignal): Promise<DiscoveredModel>;
  generate(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult>;
}
/** Platform execution is an agent harness, distinct from a direct model API. */
export interface AgentAdapter {
  readonly executionClass: "codex-harness" | "opencode-harness";
  run(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult>;
}
export type Evaluation = { valid: boolean; correctness: number | null; evidence: string[] };
export interface Evaluator {
  readonly id: string;
  readonly version: "1.0";
  evaluate(task: Task, text: string): Evaluation;
}
export interface ResultStore {
  initialize(): Promise<void>;
  beginRun(run: RunRecord): Promise<void>;
  recordTrial(trial: Trial): Promise<void>;
  finalizeRun(run: RunRecord): Promise<void>;
  getRun(id: string): Promise<RunRecord | null>;
  listRuns(limit?: number): Promise<RunRecord[]>;
  recoverInterrupted(): Promise<number>;
  saveRegistry(release: number, generations: Generation[]): Promise<void>;
  recordRecommendation(runId: string, recommendation: Report["recommendation"]): Promise<void>;
  getRecommendation(runId: string, policyVersion: string): Promise<Report["recommendation"] | null>;
  close(): Promise<void>;
}
export interface Registry {
  list(): Promise<Generation[]>;
  resolve(suites: string[], generationIds?: string[]): Promise<Generation[]>;
  check(
    signal?: AbortSignal,
  ): Promise<{ configured: boolean; available: boolean; release: number | null }>;
  apply(signal?: AbortSignal): Promise<{ installed: boolean; release: number | null }>;
  rollback(generationId: string): Promise<void>;
}
export type ApplicationEvent = {
  schemaVersion: "1.0";
  type:
    | "model.discovered"
    | "benchmark.started"
    | "task.started"
    | "task.finished"
    | "benchmark.finished"
    | "registry.updated"
    | "error";
  runId?: string;
  completed?: number;
  total?: number;
  message?: string;
};
export type RunPlan = {
  generations: Generation[];
  models: DiscoveredModel[];
  options: RunOptions;
  tasks: Array<{ task: Task; generationId: string }>;
  requestCount: number;
  warnings: string[];
};
