import type { Report } from "../domain/contracts.js";
import { sanitize } from "../domain/util.js";

const record = (value: unknown): Record<string, any> =>
  value && typeof value === "object" ? (value as Record<string, any>) : {};
export function providerStatus(details: unknown): string[] {
  const data = record(details);
  const names: Record<string, string> = {
    codex: "Codex",
    ollama: "Ollama",
    lmstudio: "LM Studio",
    openai: "OpenAI",
    anthropic: "Anthropic",
    opencode: "OpenCode",
    fixture: "Test fixture",
  };
  return (Array.isArray(data.providers) ? data.providers : []).map((entry: unknown) => {
    const row = record(entry);
    const state =
      row.provider === "codex" && row.details
        ? sanitize(String(row.details))
        : row.status === "ok"
          ? "Connected"
          : row.details === "NetworkDisabled"
            ? "Remote access off"
            : row.details === "AuthenticationRequired"
              ? "API key required"
              : row.provider === "opencode"
                ? "Execution unavailable"
                : "Not reachable";
    return `${names[row.provider] ?? sanitize(String(row.provider))}  —  ${state}`;
  });
}
export function reportText(report: Report): string {
  const lines = ["Helm · Results", "", `Status: ${report.run.status}`, ""];
  for (const row of report.summaries) {
    lines.push(
      sanitize(row.model),
      `  Correct: ${row.correctness === null ? "—" : `${(row.correctness * 100).toFixed(1)}%`}    Coverage: ${row.valid}/${row.scheduled}    Median: ${row.medianLatencyMs === null ? "—" : `${Math.round(row.medianLatencyMs)} ms`}`,
      "",
    );
  }
  lines.push(
    report.recommendation.status === "eligible"
      ? `Recommended: ${report.recommendation.winners.join(", ")}`
      : "Preliminary results · more evidence is needed for a recommendation.",
    `Run: ${report.run.id}`,
    "Use --json for full evidence, or --format markdown|html to export.",
  );
  if (report.run.environment.execution === "synthetic fixture")
    lines.splice(2, 0, "TEST FIXTURE · not real model performance", "");
  return lines.join("\n");
}
export function commandText(command: string, value: unknown): string {
  const data = record(value);
  if (data.run && data.summaries) return reportText(value as Report);
  if (command === "doctor")
    return [
      "Helm · Platform setup",
      "",
      ...providerStatus(data),
      "",
      "Codex uses its existing sign-in and model catalog. No separate API key is needed.",
      "Use --platform direct only for separately configured local servers or APIs.",
      "No benchmark requests are made by this check.",
      "Use --json for full diagnostics.",
    ].join("\n");
  if (command === "models")
    return [
      "Helm · Models",
      "",
      ...(Array.isArray(value) && value.length
        ? value.map(
            (model) =>
              `${sanitize(model.displayName)}  ·  ${model.availability === "catalog_only" ? "Execution unavailable" : model.availability === "unknown" ? "Ready to test; not probed" : model.availability}\n  ${sanitize(model.provider)}/${sanitize(model.modelId)}${model.availability === "catalog_only" && typeof model.metadata?.executionDiagnostic === "string" ? `\n  ${sanitize(model.metadata.executionDiagnostic)}` : ""}`,
          )
        : ["No models connected.", "Run helm-eval doctor to check provider setup."]),
      "",
    ].join("\n");
  if (command === "history")
    return [
      "Helm · History",
      "",
      ...(Array.isArray(value) && value.length
        ? value.map(
            (run) => `${sanitize(run.createdAt)}  ${sanitize(run.status)}  ${sanitize(run.id)}`,
          )
        : ["No saved runs yet."]),
    ].join("\n");
  if (command === "benchmarks" || command === "benchmark list")
    return [
      "Helm · Benchmarks",
      "",
      ...(Array.isArray(value)
        ? value.map(
            (suite) =>
              `${sanitize(suite.suite)}  ·  ${suite.tasks?.length ?? suite.taskCount ?? "—"} tasks`,
          )
        : []),
    ].join("\n");
  if (command === "ask" && data.suites)
    return [
      data.supported
        ? `Suggested: ${data.suites.join(" + ")}`
        : "No benchmark covers this request.",
      "",
      ...(data.reasons ?? []),
      "",
      "This is a curated suite proposal. Add --run to execute with explicit models and limits.",
    ].join("\n");
  if (command === "compare" && data.reports) return data.reports.map(reportText).join("\n\n");
  return JSON.stringify(value, null, 2);
}
