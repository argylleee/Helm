import { describe, expect, it } from "vitest";
import { evaluate } from "../../src/benchmarks/evaluators.js";
import { taskSchema } from "../../src/domain/schemas.js";
const task = (evaluator: unknown) =>
  taskSchema.parse({
    schemaVersion: "1.0",
    id: "test",
    version: "1",
    category: "structured",
    role: "anchor",
    prompt: "test",
    evaluator,
    evaluatorVersion: "1.0",
    provenance: { source: "original", license: "MIT", reference: "test fixture" },
  });
describe("deterministic evaluators", () => {
  it("checks JSON semantic values and rejects extra keys", () => {
    const input = task({ type: "json", expected: { count: 2 } });
    expect(evaluate(input, '{"count":2}').correctness).toBe(1);
    expect(evaluate(input, '{"count":"2"}').correctness).toBe(0);
    expect(evaluate(input, '{"count":2,"extra":true}').correctness).toBe(0);
    expect(evaluate(input, "[]").correctness).toBe(0);
    expect(evaluate(input, "process.exit()").correctness).toBe(0);
  });
  it("checks instruction inclusions, exclusions and bounds", () => {
    const input = task({ type: "constraints", includes: ["yes"], excludes: ["no"], maxWords: 1 });
    expect(evaluate(input, "yes").correctness).toBe(1);
    expect(evaluate(input, "yes no").correctness).toBeCloseTo(1 / 3);
  });
  it("normalizes answers without executing code", () => {
    expect(evaluate(task({ type: "exact", expected: "A B" }), " a  b\n").correctness).toBe(1);
  });
});
