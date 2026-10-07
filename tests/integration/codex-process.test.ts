import { expect, it } from "vitest";
import { nativeCommand } from "../../src/providers/codex-process.js";
it("captures final stdout without echoing runtime diagnostics", async () => {
  const result = await nativeCommand(
    process.execPath,
    ["-e", "process.stderr.write('private-fixture-diagnostic');process.stdout.write('OK')"],
    { signal: new AbortController().signal },
  );
  expect(result).toBe("OK");
});
it("bounds subprocess output and terminates a cancelled child", async () => {
  await expect(
    nativeCommand(
      process.execPath,
      ["-e", "process.stdout.write('x'.repeat(10000));setInterval(()=>{},1000)"],
      { signal: AbortSignal.timeout(4000), limit: 128 },
    ),
  ).rejects.toMatchObject({ data: { code: "MalformedResponse" } });
  await expect(
    nativeCommand(process.execPath, ["-e", "setInterval(()=>{},1000)"], {
      signal: AbortSignal.timeout(100),
    }),
  ).rejects.toMatchObject({ data: { code: "Cancelled" } });
});
