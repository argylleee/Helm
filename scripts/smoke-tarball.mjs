import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { npmCommand } from "./process.mjs";
const parent = resolve("tmp");
await mkdir(parent, { recursive: true });
const root = await mkdtemp(join(parent, "tarball-smoke-"));
const call = (args, cwd = process.cwd()) => {
  const result = npmCommand(args, {
    cwd,
    env: { ...process.env, OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "" },
  });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return result.stdout;
};
const metadata = JSON.parse(
  call(["pack", "--json", "--ignore-scripts", "--pack-destination", root]),
)[0];
const consumer = join(root, "consumer");
await mkdir(consumer);
await writeFile(join(consumer, "package.json"), '{"private":true}');
call(
  [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    "--offline",
    join(root, metadata.filename),
  ],
  consumer,
);
const binary = join(consumer, "node_modules", "@helm-local", "helm-eval", "dist", "bin.js");
if (!(await readFile(binary, "utf8")).startsWith("#!/usr/bin/env node"))
  throw new Error("Missing executable shebang");
const shim = call(
  [
    "exec",
    "--offline",
    "--no",
    "--",
    "helm-eval",
    "benchmarks",
    "--fixture",
    "--offline",
    "--json",
    "--data-dir",
    join(root, "data"),
  ],
  consumer,
);
if (JSON.parse(shim).data.length !== 4)
  throw new Error("Installed helm-eval executable did not load its bundled suites");
const result = spawnSync(
  process.execPath,
  [binary, "benchmarks", "--fixture", "--offline", "--json", "--data-dir", join(root, "data")],
  { cwd: consumer, encoding: "utf8" },
);
if (result.status !== 0 || JSON.parse(result.stdout).data.length !== 4)
  throw new Error(result.stderr || result.stdout);
const run = spawnSync(
  process.execPath,
  [
    binary,
    "benchmark",
    "run",
    "coding",
    "--fixture",
    "--offline",
    "--json",
    "--data-dir",
    join(root, "data"),
    "--model",
    "fixture/reference",
    "--task-cap",
    "2",
    "--repeats",
    "1",
    "--timeout",
    "1000",
    "--max-requests",
    "3",
    "--yes",
  ],
  { cwd: consumer, encoding: "utf8" },
);
if (
  run.status !== 0 ||
  JSON.parse(run.stdout).data.run.environment.execution !== "synthetic fixture"
)
  throw new Error(run.stderr || run.stdout);
console.log(`Isolated tarball install, offline assets and persisted fixture run verified. ${root}`);
