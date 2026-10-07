import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { readGeneration, LocalRegistry } from "../src/registry/index.js";
import { defaults } from "../src/config/config.js";
import { evaluate } from "../src/benchmarks/evaluators.js";
let count = 0;
for (const name of await readdir("benchmark-packs")) {
  if (!name.endsWith(".json")) continue;
  const generation = await readGeneration(join("benchmark-packs", name));
  if (
    generation.tasks.length !== 32 ||
    generation.tasks.filter((task) => task.role === "anchor").length !== 24
  )
    throw new Error(`Invalid bundled task distribution: ${name}`);
  for (const task of generation.tasks) {
    const witness =
      task.evaluator.type === "exact"
        ? task.evaluator.expected
        : task.evaluator.type === "json"
          ? JSON.stringify(task.evaluator.expected)
          : task.evaluator.includes.join(" ");
    if (evaluate(task, witness).correctness !== 1)
      throw new Error(`Reference fixture failed ${task.id}`);
    if (!task.provenance.source || !task.provenance.license || !task.provenance.reference)
      throw new Error(`Missing provenance ${task.id}`);
    count++;
  }
}
const active = await new LocalRegistry(defaults(resolve("tmp/pack-validation"))).list();
if (active.length !== 4 || active.flatMap((generation) => generation.tasks).length !== 128)
  throw new Error("Expected four active bundled suites with 128 tasks.");
console.log(
  `Verified ${count} task definitions across immutable generations; 128 active tasks in four suites, with digests, reference witnesses, and provenance.`,
);
