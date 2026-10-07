import { describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import {
  CodexTextHarness,
  codexResult,
  CODEX_POLICY,
} from "../../../src/providers/codex-harness.js";
import type { NativeCommand } from "../../../src/providers/codex-process.js";
import type { GenerationRequest } from "../../../src/domain/contracts.js";
import { discovered } from "../../../src/providers/index.js";
const request: GenerationRequest = {
  model: discovered("codex", "gpt-6.1-sol", {}, false, "codex-harness"),
  prompt: "Return 42.",
  maxOutputTokens: 128,
  timeoutMs: 10000,
  reasoningEffort: "low",
  temperature: 0,
};
const output = (usage: unknown = { input_tokens: 20, output_tokens: 2, cached_input_tokens: 4 }) =>
  [
    { type: "thread.started", thread_id: "test-thread" },
    { type: "item.completed", item: { type: "reasoning", text: "private intermediate thought" } },
    { type: "item.completed", item: { type: "agent_message", text: "42" } },
    { type: "turn.completed", usage },
  ]
    .map((row) => JSON.stringify(row))
    .join("\n");
describe("Codex text-only harness", () => {
  it("requires completed final text and keeps supplied usage distinct from unavailable metrics", () => {
    const result = codexResult(output(), 25, request);
    expect(result).toMatchObject({
      text: "42",
      inputTokens: { value: 20 },
      outputTokens: { value: 2 },
      parameters: {
        unsupported: ["maxOutputTokens", "temperature"],
        comparison: { harness: CODEX_POLICY, reasoningEffort: "low" },
      },
    });
    expect(
      codexResult(output({ input_tokens: 0, output_tokens: 0 }), 1, request).outputTokens.value,
    ).toBeNull();
    expect(() => codexResult(output().split("\n").slice(0, -1).join("\n"), 1, request)).toThrow(
      "completed final answer",
    );
  });
  it.each([
    "command_execution",
    "file_change",
    "mcp_tool_call",
    "web_search",
    "collab_tool_call",
    "error",
  ])("rejects %s instead of scoring its output", (type) => {
    expect(() =>
      codexResult(
        `${JSON.stringify({ type: "item.completed", item: { type, text: "42" } })}\n${output()}`,
        1,
        request,
      ),
    ).toThrow();
  });
  it("uses isolated static metadata, excludes inherited configuration, and deletes transient output", async () => {
    let catalogPath = "";
    let workingDir = "";
    const command: NativeCommand = vi.fn(async (_binary, args, opts) => {
      if (args[0] === "-NoProfile") return "C:/helm-fixture-absent-system-config";
      if (args[0] === "--version") return "codex-cli 0.160.1\n";
      if (args[0] === "debug")
        return JSON.stringify({
          models: [
            {
              slug: "gpt-6.1-sol",
              shell_type: "unified_exec",
              apply_patch_tool_type: "freeform",
              experimental_supported_tools: ["clock"],
              base_instructions: "original",
            },
          ],
        });
      expect(args).toContain("--ignore-user-config");
      expect(args).toContain("--ignore-rules");
      expect(args).toContain("--ephemeral");
      expect(args).toContain("agents.enabled=false");
      expect(args).toContain("notify=[]");
      catalogPath = JSON.parse(
        args
          .find((arg: string) => arg.startsWith("model_catalog_json="))!
          .slice("model_catalog_json=".length),
      );
      workingDir = opts.cwd!;
      const catalog = JSON.parse(await readFile(catalogPath, "utf8"));
      expect(catalog.models[0]).toMatchObject({
        slug: "gpt-6.1-sol",
        shell_type: "disabled",
        apply_patch_tool_type: null,
        node_repl_disabled: true,
        experimental_supported_tools: [],
        supports_search_tool: false,
      });
      expect(opts.input).toBe("Return 42.");
      return output();
    });
    const harness = new CodexTextHarness(
      command,
      async () => "native-codex",
      async () => ({ account: { account: { type: "chatgpt", planType: "plus" } }, pages: [] }),
    );
    expect(await harness.generate(request, new AbortController().signal)).toMatchObject({
      text: "42",
    });
    await expect(readFile(catalogPath)).rejects.toMatchObject({ code: "ENOENT" });
    expect(workingDir).toContain("helm-codex-");
  });
  it("refuses an unaudited native version before generation", async () => {
    const command = vi.fn(async () => "codex-cli 0.999.0");
    await expect(
      new CodexTextHarness(command, async () => "codex").generate(
        request,
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ data: { code: "UnsupportedCapability" } });
    expect(command).toHaveBeenCalledTimes(1);
  });
});
