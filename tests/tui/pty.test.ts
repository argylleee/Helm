import { fileURLToPath } from "node:url";
import { spawn } from "node-pty";
import { expect, it } from "vitest";

it("PTY lifecycle handles keyboard, resize, plain output and Ctrl+C cleanup", async () => {
  const fixture = fileURLToPath(new URL("./pty-fixture.tsx", import.meta.url));
  const terminal = spawn(process.execPath, ["--import", "tsx", fixture], {
    name: "xterm-256color",
    cols: 80,
    rows: 35,
    cwd: process.cwd(),
    env: { ...process.env, NO_COLOR: "1", HELM_PLAIN: "1" },
  });
  let output = "";
  const data = terminal.onData((chunk) => {
    output += chunk;
  });
  const closed = new Promise<number>((resolve) => {
    terminal.onExit((event) => resolve(event.exitCode));
  });
  const waitFor = async (text: string) => {
    // ConPTY/native process initialization is slower on loaded Windows hosts.
    const deadline = Date.now() + 30000;
    while (!output.includes(text)) {
      if (Date.now() > deadline)
        throw new Error(`PTY output did not include ${text}: ${output.slice(-2000)}`);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
  };
  try {
    await waitFor("Compare models for your task");
    terminal.resize(40, 30);
    terminal.write("/");
    await waitFor("Command palette");
    terminal.write("help");
    // Wait for the rendered filter, rather than assuming React committed it
    // before a fixed delay on a loaded ConPTY host.
    await waitFor("Command palette / help");
    terminal.write("\r");
    await waitFor("Help");
    terminal.write("\u0003");
    await waitFor("HELM_FIXTURE_CLOSED");
    expect(await closed).toBe(0);
    expect(output).not.toMatch(new RegExp(`${String.fromCharCode(27)}\\[(?:3[0-7]|9[0-7])m`));
  } finally {
    data.dispose();
    try {
      terminal.kill();
    } catch {}
  }
}, 60000);
