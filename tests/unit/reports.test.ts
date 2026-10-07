import { expect, it } from "vitest";
import { htmlReport, markdownReport } from "../../src/reports/render.js";
import { makeReport } from "../../src/benchmarks/score.js";
import type { RunRecord } from "../../src/domain/contracts.js";
it("escapes model HTML and Markdown active content without external assets", () => {
  const run = {
    id: "<script>alert(1)</script>",
    status: "completed",
    generations: [],
    trials: [],
    models: [],
    options: { repeats: 1 },
    environment: { execution: "synthetic fixture" },
  } as unknown as RunRecord;
  const report = makeReport(run);
  const html = htmlReport(report);
  expect(html).not.toContain("<script>");
  expect(html).toContain("&lt;script&gt;");
  expect(html).toContain("default-src 'none'");
  expect(html).not.toContain('src="https:');
  expect(markdownReport(report)).not.toContain("<script>");
});
