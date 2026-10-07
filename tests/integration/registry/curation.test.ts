import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readGeneration } from "../../../src/registry/index.js";

// Independently audited golden answers. No benchmark snippets or model outputs execute.
const coding = [
  "object",
  "2,3",
  "2,4,6",
  "2",
  "9",
  "2",
  "false",
  "2",
  "ell",
  "true",
  "8",
  "1",
  "true",
  "0",
  "7",
  "1,10,2",
  "false",
  "3",
  "-2",
  "3",
  "true",
  "true",
  "true",
  "false",
  "c",
  "hi",
  "3",
  "true",
  "1",
  "9",
  "true",
  "-1",
];
const reasoning = [
  String(5 + 3),
  "10:00",
  "yes",
  String((3 * 2) / 2),
  String(16 * 2),
  String(7 * 3),
  String(2 * (7 + 3)),
  "3/4",
  "east",
  "1/4",
  "A",
  String(40 * 0.75),
  "Monday",
  "30",
  String(12 / 4),
  "yes",
  "6",
  "4",
  String((2 + 4 + 6) / 3),
  "01:00",
  String(6 * 5 - 2),
  String(19 - 7),
  "12",
  "1/4",
  String(3 * 2 * 1),
  String(120 / 2),
  String(180 - 50 - 60),
  String(20 - (12 + 10 - 5)),
  "no",
  String(5 + 4),
  "6",
  String(20 - 3 * 4),
];
const instruction = [
  "ready",
  "calm sea",
  "YES",
  "0",
  "blue green",
  "cba",
  "!?",
  "***",
  "UTC",
  "hello.",
  "[sun]",
  "north,south",
  "-",
  "v1.0",
  "cat cat",
  "approved",
  "42",
  "A:B",
  "end!",
  "one two three",
  "no-comment",
  "(echo)",
  "ABC",
  "{}",
  "done=true",
  "left/right",
  "1-2-3",
  "ok?",
  "####",
  '"stop"',
  "yes|no",
  "final_answer",
];
const structured = [
  { name: "Ada", age: 36 },
  { done: true },
  { value: null },
  { city: "Paris", country: "France" },
  { width: 4, height: 5 },
  { active: false },
  { status: 200, message: "OK" },
  { amount: 12.5, currency: "USD" },
  { count: 0 },
  { title: "Dune", author: "Frank Herbert" },
  { direction: "north", distance: 3 },
  { valid: true, error: null },
  { temperature: -5 },
  { id: "007" },
  { text: "" },
  { weight: 2.75, unit: "kg" },
  { role: "reader", verified: false },
  { fraction: 0.5 },
  { date: "2026-01-02" },
  { dryRun: true },
  { a: 6, b: 7, product: 42 },
  { meters: 1000 },
  { parent: null },
  { greeting: "Hello" },
  { x: 3, y: -2 },
  { name: "readme.txt", bytes: 128 },
  { timeoutSeconds: 60 },
  { position: "first", index: 0 },
  { color: "red", enabled: true },
  { version: "1.0" },
  { numerator: 1, denominator: 4 },
  { service: "helm", healthy: true },
];
describe("independently reviewed curation references", () => {
  for (const [suite, answers] of Object.entries({ coding, reasoning, instruction, structured })) {
    it(`audits every ${suite} answer and evaluator policy`, async () => {
      const generation = await readGeneration(
        join(process.cwd(), "benchmark-packs", `${suite}-2026.10.0.json`),
      );
      expect(generation.tasks).toHaveLength(answers.length);
      for (const [index, task] of generation.tasks.entries()) {
        expect("expected" in task.evaluator ? task.evaluator.expected : null, task.id).toEqual(
          answers[index],
        );
        expect(task.evaluator.type, task.id).toBe(suite === "structured" ? "json" : "exact");
        if (task.evaluator.type === "json") expect(task.evaluator.allowExtra).toBe(false);
        if (task.evaluator.type === "exact")
          expect(task.evaluator.normalize).toBe(suite !== "instruction");
      }
    });
  }
  it("refines underspecified math assumptions without rewriting old generation or shared anchors", async () => {
    const old = await readGeneration(
      join(process.cwd(), "benchmark-packs", "reasoning-2026.10.0.json"),
    );
    const current = await readGeneration(
      join(process.cwd(), "benchmark-packs", "reasoning-2026.10.1.json"),
    );
    expect(
      current.tasks.map((t) => ("expected" in t.evaluator ? t.evaluator.expected : null)),
    ).toEqual(reasoning);
    const refined = current.tasks.filter((task) => task.version === "2.0");
    expect(refined.map((task) => task.id)).toEqual([
      "reasoning-05.v2",
      "reasoning-10.v2",
      "reasoning-14.v2",
      "reasoning-24.v2",
    ]);
    expect(refined[0]?.prompt).toContain("twice");
    expect(refined[1]?.prompt).toContain("uniformly at random");
    expect(refined[2]?.prompt).toContain("common difference 10");
    expect(refined[3]?.prompt).toContain("independently");
    for (const task of current.tasks.filter((task) => task.version === "1.0"))
      expect(task).toEqual(old.tasks.find((prior) => prior.id === task.id));
  });
});
