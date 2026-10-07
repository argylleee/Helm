import type { Report } from "../domain/contracts.js";
import { sanitize } from "../domain/util.js";
const escapeHtml = (value: unknown): string =>
  String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!,
  );
const escapeMarkdown = (value: unknown): string =>
  sanitize(String(value))
    .replace(/[\\`*_{}[\]()#+.!|<>]/g, "\\$&")
    .replace(/\r?\n/g, " ");
export function publicReport(report: Report): Report {
  return {
    ...report,
    run: {
      ...report.run,
      trials: report.run.trials.map(({ rawResponse: _raw, ...trial }) => trial),
    },
  };
}
export function markdownReport(report: Report): string {
  const lines = [
    `# Helm benchmark report`,
    "",
    `Run: ${escapeMarkdown(report.run.id)} · ${report.run.status}`,
    `Evidence: ${escapeMarkdown(report.run.environment.execution ?? "provider")}`,
    `Generations: ${report.run.generations.map((generation) => escapeMarkdown(generation.id)).join(", ")}`,
    "",
  ];
  for (const harness of [...new Set(report.summaries.map((summary) => summary.harness))]) {
    lines.push(
      `## ${escapeMarkdown(harness)}`,
      "",
      "| Model | Correctness | Median ms | p95 ms | Coverage |",
      "| --- | ---: | ---: | ---: | --- |",
      ...report.summaries
        .filter((summary) => summary.harness === harness)
        .map(
          (summary) =>
            `| ${escapeMarkdown(summary.model)} | ${summary.correctness === null ? "n/a" : `${(summary.correctness * 100).toFixed(1)}%`} | ${summary.medianLatencyMs?.toFixed(1) ?? "n/a"} | ${summary.p95LatencyMs?.toFixed(1) ?? "n/a"} | ${summary.valid}/${summary.scheduled} |`,
        ),
      "",
    );
  }
  lines.push(
    "## Recommendation",
    "",
    escapeMarkdown(report.recommendation.reason),
    ...(report.recommendation.winners.length
      ? [`Winners: ${report.recommendation.winners.map(escapeMarkdown).join(", ")}`]
      : []),
    "",
    `Common tasks: ${report.recommendation.commonTasks}; excluded trials: ${report.recommendation.excludedTrials}.`,
    "",
    "Token counts are provider reported and not standardized across tokenizers.",
    "",
    "## Task evidence",
    "",
    ...report.run.trials.map(
      (trial) =>
        `- ${escapeMarkdown(`${trial.provider}/${trial.modelId} · ${trial.taskId} · trial ${trial.trialIndex + 1}`)}: ${trial.status}, correctness ${trial.correctness ?? "n/a"}; ${trial.evidence.map(escapeMarkdown).join("; ")}${trial.error ? `; ${escapeMarkdown(trial.error.code)}` : ""}`,
    ),
  );
  return `${lines.join("\n")}\n`;
}
export function htmlReport(report: Report): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Helm report</title><style>body{font:16px system-ui;max-width:1000px;margin:40px auto;padding:0 24px;color:#172a34}h1{color:#136b62}table{width:100%;border-collapse:collapse}th,td{padding:12px;border-bottom:1px solid #ddd;text-align:left}pre{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#52636b}</style></head><body><h1>Helm benchmark report</h1><small>${escapeHtml(report.run.id)} · ${escapeHtml(report.run.status)} · ${escapeHtml(report.run.environment.execution ?? "provider")}</small><p>Generations: ${report.run.generations.map((generation) => escapeHtml(generation.id)).join(", ")}</p>${[
    ...new Set(report.summaries.map((summary) => summary.harness)),
  ]
    .map(
      (harness) =>
        `<h2>${escapeHtml(harness)}</h2><table><thead><tr><th>Model</th><th>Correctness</th><th>Median ms</th><th>p95 ms</th><th>Coverage</th></tr></thead><tbody>${report.summaries
          .filter((summary) => summary.harness === harness)
          .map(
            (summary) =>
              `<tr><td>${escapeHtml(summary.model)}</td><td>${summary.correctness === null ? "n/a" : `${(summary.correctness * 100).toFixed(1)}%`}</td><td>${summary.medianLatencyMs?.toFixed(1) ?? "n/a"}</td><td>${summary.p95LatencyMs?.toFixed(1) ?? "n/a"}</td><td>${summary.valid}/${summary.scheduled}</td></tr>`,
          )
          .join("")}</tbody></table>`,
    )
    .join(
      "",
    )}<h2>Recommendation</h2><p>${escapeHtml(report.recommendation.reason)}</p><p>${report.recommendation.winners.map(escapeHtml).join(", ")}</p><p>Common tasks: ${report.recommendation.commonTasks}; excluded trials: ${report.recommendation.excludedTrials}.</p><p>Provider token metrics are not standardized. Static coding checks do not establish repository repair ability.</p><h2>Task evidence</h2>${report.run.trials.map((trial) => `<details><summary>${escapeHtml(`${trial.provider}/${trial.modelId} · ${trial.taskId} · ${trial.status}`)}</summary><pre>${escapeHtml(trial.evidence.join("\n"))}${trial.error ? `\n${escapeHtml(trial.error.code)}` : ""}</pre></details>`).join("")}</body></html>\n`;
}
