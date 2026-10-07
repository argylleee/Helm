import type { RunRecord, Report, Trial } from "../domain/contracts.js";
import { objectDigest } from "../domain/util.js";
const key = (trial: Trial): string => `${trial.provider}/${trial.modelId}`;
export const median = (values: number[]): number | null => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length
    ? sorted.length % 2
      ? sorted[middle]!
      : (sorted[middle - 1]! + sorted[middle]!) / 2
    : null;
};
export function makeReport(run: RunRecord): Report {
  const summaries = run.models.map((model) => {
    const modelKey = `${model.provider}/${model.modelId}`;
    const trials = run.trials.filter((trial) => key(trial) === modelKey);
    const valid = trials.filter((trial) => trial.status === "valid" && trial.correctness !== null);
    const times = valid.map((trial) => trial.elapsedMs).sort((a, b) => a - b);
    const taskWeights = new Map(
      run.generations.flatMap((generation) =>
        generation.tasks.map((task) => [task.id, task.weight] as const),
      ),
    );
    const sum = valid.reduce(
      (acc, trial) => acc + trial.correctness! * (taskWeights.get(trial.taskId) ?? 1),
      0,
    );
    const weight = valid.reduce((acc, trial) => acc + (taskWeights.get(trial.taskId) ?? 1), 0);
    const scheduled = (run.environment.requestedTrialCountPerModel as number) ?? trials.length;
    const tokens = (field: "inputTokens" | "outputTokens") =>
      valid.length && valid.every((trial) => trial[field].value !== null)
        ? valid.reduce((acc, trial) => acc + trial[field].value!, 0)
        : null;
    return {
      model: modelKey,
      harness: model.harness,
      valid: valid.length,
      scheduled,
      coverage: scheduled ? valid.length / scheduled : 0,
      correctness: weight ? sum / weight : null,
      medianLatencyMs: median(times),
      p95LatencyMs: times.length >= 20 ? times[Math.ceil(times.length * 0.95) - 1]! : null,
      inputTokens: tokens("inputTokens"),
      outputTokens: tokens("outputTokens"),
    };
  });
  const validSets = run.models.map(
    (model) =>
      new Set(
        run.trials
          .filter(
            (trial) =>
              key(trial) === `${model.provider}/${model.modelId}` && trial.status === "valid",
          )
          .map((trial) => trial.taskDigest),
      ),
  );
  const common = [...(validSets[0] ?? [])].filter((task) =>
    validSets.every((set) => set.has(task)),
  );
  const harnesses = new Set(run.models.map((model) => model.harness));
  const parameterSignatures = new Set(
    run.trials
      .filter((trial) => trial.status === "valid")
      .map((trial) =>
        JSON.stringify(
          trial.parameters.comparison ?? trial.parameters.effective ?? trial.parameters,
        ),
      ),
  );
  const completeCommon = common.filter((hash) =>
    run.models.every(
      (model) =>
        run.trials.filter(
          (trial) =>
            key(trial) === `${model.provider}/${model.modelId}` &&
            trial.taskDigest === hash &&
            trial.status === "valid",
        ).length === run.options.repeats,
    ),
  );
  const eligible =
    run.models.length > 1 &&
    ["completed", "partial"].includes(run.status) &&
    completeCommon.length >= 20 &&
    run.options.repeats >= 2 &&
    summaries.every((summary) => summary.coverage >= 0.95) &&
    harnesses.size === 1 &&
    parameterSignatures.size <= 1;
  const weightByDigest = new Map(
    run.generations.flatMap((generation) =>
      generation.tasks.map((task) => [objectDigest(task), task.weight] as const),
    ),
  );
  const scores = run.models.map((model) => {
    const trials = run.trials.filter(
      (trial) =>
        key(trial) === `${model.provider}/${model.modelId}` &&
        completeCommon.includes(trial.taskDigest) &&
        trial.status === "valid",
    );
    const weights = trials.reduce(
      (acc, trial) => acc + (weightByDigest.get(trial.taskDigest) ?? 1),
      0,
    );
    return {
      model: `${model.provider}/${model.modelId}`,
      score: weights
        ? trials.reduce(
            (acc, trial) => acc + trial.correctness! * (weightByDigest.get(trial.taskDigest) ?? 1),
            0,
          ) / weights
        : 0,
    };
  });
  const best = Math.max(...scores.map((score) => score.score));
  return {
    schemaVersion: "1.0",
    run,
    summaries,
    recommendation: {
      policyVersion: "1.0",
      status: eligible ? "eligible" : "insufficient_evidence",
      winners: eligible
        ? scores.filter((score) => Math.abs(score.score - best) < 1e-12).map((score) => score.model)
        : [],
      commonTasks: completeCommon.length,
      excludedTrials: run.trials.filter(
        (trial) => trial.status !== "valid" || !completeCommon.includes(trial.taskDigest),
      ).length,
      criterion: "Highest correctness on the same valid task set; ties retained",
      reason: eligible
        ? "At least 20 common tasks, two repeats, 95% coverage, and equivalent harness/request parameters. Effective server settings may be unknown. Operational threshold, not statistical confidence."
        : "Preliminary evidence: recommendations require 20 shared tasks, two repeats, 95% coverage, and equivalent harness/parameters.",
    },
  };
}
