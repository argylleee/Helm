import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import {
  taskSchema,
  generationSchema,
  manifestSchema,
  configSchema,
  reportSchema,
  cliResponseSchema,
} from "../src/domain/schemas.js";
await mkdir("schemas", { recursive: true });
for (const [name, schema] of Object.entries({
  task: taskSchema,
  generation: generationSchema,
  manifest: manifestSchema,
  config: configSchema,
  report: reportSchema,
  "cli-response": cliResponseSchema,
})) {
  const text = `${JSON.stringify(z.toJSONSchema(schema), null, 2)}\n`;
  const path = `schemas/${name}-v1.json`;
  if (process.argv.includes("--check")) {
    if ((await readFile(path, "utf8")) !== text) throw new Error(`Schema drift: ${path}`);
  } else await writeFile(path, text);
}
console.log("Six versioned schemas verified.");
