import { expect, it } from "vitest";
import { selectSuites } from "../../src/benchmarks/selector.js";
it("explains static coding coverage and matches multiple suites", () => {
  expect(selectSuites("Python debugging with JSON extraction").suites).toEqual([
    "coding",
    "structured",
  ]);
  expect(selectSuites("inspect wildlife photos").supported).toBe(false);
});
