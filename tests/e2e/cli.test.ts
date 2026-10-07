import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { beforeAll, expect, it } from "vitest";
let dataDir: string;
beforeAll(async () => {
  await mkdir("tmp/e2e", { recursive: true });
  dataDir = await mkdtemp(resolve("tmp/e2e/run-"));
});
function cli(args: string[]) {
  return new Promise<{ code: number; stdout: string; stderr: string }>((resolveResult, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        "src/bin.ts",
        ...args,
        "--fixture",
        "--offline",
        "--json",
        "--data-dir",
        dataDir,
      ],
      {
        shell: false,
        windowsHide: true,
        env: { ...process.env, OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "" },
      },
    );
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolveResult({ code: code ?? 1, stdout, stderr }));
  });
}
it("returns one JSON document for normal, unknown and unsupported commands", async () => {
  const models = await cli(["models"]);
  expect(JSON.parse(models.stdout).data).toHaveLength(2);
  expect(models.stdout.trim().split("\n")).toHaveLength(1);
  const unknown = await cli(["unknown-command"]);
  expect(unknown.code).toBe(2);
  expect(JSON.parse(unknown.stdout).error.code).toBe("InvalidInput");
  const unsupported = await cli(["ask", "wildlife image recognition"]);
  expect(unsupported.code).toBe(4);
  expect(JSON.parse(unsupported.stdout).error.code).toBe("InsufficientEvidence");
  const noCommand = await cli([]);
  expect(noCommand.code).toBe(2);
  expect(JSON.parse(noCommand.stdout).status).toBe("error");
});
it("rejects invalid report formats before creating a run", async () => {
  const before = JSON.parse((await cli(["history"])).stdout).data.length;
  const response = await cli([
    "benchmark",
    "run",
    "coding",
    "--model",
    "fixture/reference",
    "--task-cap",
    "1",
    "--repeats",
    "1",
    "--timeout",
    "1000",
    "--max-requests",
    "2",
    "--yes",
    "--format",
    "invalid",
  ]);
  expect(response.code).toBe(2);
  expect(JSON.parse(response.stdout).error.code).toBe("InvalidInput");
  expect(JSON.parse((await cli(["history"])).stdout).data.length).toBe(before);
});
it("executes a bounded quick fixture run, restores history and exports a safe report", async () => {
  const result = await cli([
    "benchmark",
    "run",
    "coding",
    "structured",
    "--model",
    "fixture/reference",
    "--model",
    "fixture/baseline",
    "--task-cap",
    "12",
    "--repeats",
    "1",
    "--timeout",
    "1000",
    "--max-requests",
    "50",
    "--yes",
  ]);
  expect(result.code, result.stderr).toBe(0);
  const report = JSON.parse(result.stdout).data;
  expect(report.run.trials).toHaveLength(48);
  expect(report.run.environment.execution).toBe("synthetic fixture");
  expect(report.recommendation.winners).toEqual([]);
  const history = await cli(["history"]);
  expect(JSON.parse(history.stdout).data[0].id).toBe(report.run.id);
  const restored = await cli(["results", report.run.id]);
  expect(JSON.parse(restored.stdout).data.recommendation).toEqual(report.recommendation);
  const output = join(dataDir, "report.html");
  const exported = await cli(["results", report.run.id, "--format", "html", "--output", output]);
  expect(exported.code).toBe(0);
  expect(await readFile(output, "utf8")).toContain("synthetic fixture");
});
it("supports stronger comparison while requiring every automation bound", async () => {
  const unbounded = await cli([
    "benchmark",
    "run",
    "coding",
    "--model",
    "fixture/reference",
    "--yes",
  ]);
  expect(unbounded.code).toBe(2);
  const result = await cli([
    "benchmark",
    "run",
    "coding",
    "--model",
    "fixture/reference",
    "--model",
    "fixture/baseline",
    "--profile",
    "standard",
    "--task-cap",
    "24",
    "--repeats",
    "2",
    "--timeout",
    "1000",
    "--max-requests",
    "98",
    "--yes",
  ]);
  expect(result.code, result.stderr).toBe(0);
  expect(JSON.parse(result.stdout).data.recommendation.winners).toEqual(["fixture/reference"]);
});
