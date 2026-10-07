import { describe, expect, it } from "vitest";
import { taskSchema, cliResponseSchema } from "../../src/domain/schemas.js";
describe("contracts", () => {
  it("rejects executable task evaluators and unsupported versions", () => {
    expect(
      taskSchema.safeParse({
        schemaVersion: "2.0",
        evaluator: { type: "javascript", code: "process.exit()" },
      }).success,
    ).toBe(false);
  });
  it("requires the stable JSON envelope", () => {
    expect(
      cliResponseSchema.parse({
        schemaVersion: "1.0",
        command: "doctor",
        status: "ok",
        data: {},
        warnings: [],
        error: null,
      }).schemaVersion,
    ).toBe("1.0");
  });
});
