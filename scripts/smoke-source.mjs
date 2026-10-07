import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve, join } from "node:path";
import { npmCommand } from "./process.mjs";
const temp = resolve("tmp");
await mkdir(temp, { recursive: true });
const root = await mkdtemp(join(temp, "source-smoke-"));
function command(exe, args, cwd = process.cwd(), shell = false) {
  const result = spawnSync(exe, args, { cwd, encoding: "utf8", shell });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return result.stdout;
}
const clone = join(root, "clone");
command("git", ["clone", "--no-hardlinks", "--quiet", process.cwd(), clone]);
function call(args) {
  const result = npmCommand(args, { cwd: clone });
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return result.stdout;
}
call(["ci", "--offline", "--no-audit", "--no-fund"]);
call(["run", "build"]);
const result = call([
  "run",
  "start",
  "--",
  "ask",
  "Python debugging",
  "--fixture",
  "--offline",
  "--json",
  "--data-dir",
  join(root, "data"),
]);
const json = result.split(/\r?\n/).find((line) => line.startsWith('{"schemaVersion"'));
if (!json || JSON.parse(json).data.suites[0] !== "coding")
  throw new Error("Clean-source start command failed");
console.log(`Clean local clone → npm ci → build → start verified. ${root}`);
