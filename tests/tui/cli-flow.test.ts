import { spawn } from "node-pty";
import { mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { SqliteStore } from "../../src/storage/index.js";

it("runs the actual plain CLI demo through model selection to durable results", async () => {
  await mkdir("tmp/terminal-flow", { recursive: true });
  const dataDir = await mkdtemp(resolve("tmp/terminal-flow/run-"));
  const terminal = spawn(
    process.execPath,
    ["--import", "tsx", "src/bin.ts", "--fixture", "--offline", "--plain", "--data-dir", dataDir],
    {
      name: "xterm-256color",
      cols: 100,
      rows: 45,
      cwd: process.cwd(),
      env: { ...process.env, OPENAI_API_KEY: "", ANTHROPIC_API_KEY: "" },
    },
  );
  let output = "";
  const data = terminal.onData((chunk) => {
    output += chunk;
  });
  const closed = new Promise<number>((resolveExit) =>
    terminal.onExit((event) => resolveExit(event.exitCode)),
  );
  async function waitFor(text: string) {
    const deadline = Date.now() + 30000;
    while (!output.includes(text)) {
      if (Date.now() > deadline)
        throw new Error(`Terminal did not show ${text}: ${output.slice(-3000)}`);
      await new Promise((resolveWait) => setTimeout(resolveWait, 30));
    }
  }
  try {
    await waitFor("Compare models for your task");
    terminal.write("coding");
    await waitFor("coding");
    terminal.write("\r");
    await waitFor("Proposed: coding");
    terminal.write("\r");
    await waitFor("Demo reference (expected answers)");
    expect(output).toContain("SYNTHETIC FIXTURE · ready");
    terminal.write("\r");
    await waitFor("Enter start");
    terminal.write("\r");
    await waitFor("completed · TEST FIXTURE");
    terminal.write("\u0003");
    expect(await closed).toBe(0);
    const store = new SqliteStore(join(dataDir, "history.db"));
    try {
      const runs = await store.listRuns();
      expect(runs).toHaveLength(1);
      expect(runs[0]!.status).toBe("completed");
      expect(runs[0]!.trials).toHaveLength(12);
      expect(runs[0]!.environment.execution).toBe("synthetic fixture");
    } finally {
      await store.close();
    }
  } finally {
    data.dispose();
    try {
      terminal.kill();
    } catch {}
  }
}, 90000);
