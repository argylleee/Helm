import { mkdtemp, mkdir, writeFile, rm, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { z } from "zod";
import type { AgentAdapter, GenerationRequest, GenerationResult } from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { objectDigest, unavailableMetric } from "../domain/util.js";
import { codexExecutable, readCodexCatalog, type CodexCatalogTransport } from "./codex.js";
import { nativeCommand, type NativeCommand } from "./codex-process.js";

export const CODEX_POLICY = "codex-text-only-0.160.1-v1";
export const CODEX_FEATURE_DENIALS = [
  "shell_tool",
  "unified_exec",
  "code_mode_host",
  "code_mode",
  "apps",
  "plugins",
  "remote_plugin",
  "hooks",
  "browser_use",
  "browser_use_external",
  "computer_use",
  "multi_agent",
  "multi_agent_v2",
  "memories",
  "image_generation",
  "view_image",
  "skill_mcp_dependency_install",
  "workspace_dependencies",
  "shell_snapshot",
  "skill_search",
  "goals",
  "realtime_conversation",
  "artifact",
  "tool_suggest",
  "sleep_tool",
  "request_permissions_tool",
  "guardian_conversation_history_tools",
  "deferred_executor",
  "send_message_to_user_async",
  "token_budget",
  "current_time_reminder",
  "code_mode_only",
  "code_mode_prewarm",
  "agent_message_board",
  "plugin_hooks",
  "recommended_plugins",
  "unbounded_connection_retries",
  "responses_websockets",
  "responses_websockets_v2",
];
const metadataSchema = z.object({
  models: z
    .array(
      z
        .object({
          slug: z.string(),
          shell_type: z.string(),
          apply_patch_tool_type: z.string().nullable(),
          experimental_supported_tools: z.array(z.string()),
          base_instructions: z.string(),
        })
        .passthrough(),
    )
    .max(1000),
});
const instructions =
  "You are completing a Helm benchmark task. Answer the user's task directly and accurately. Follow its requested output format. You have no tools. Do not describe actions you did not perform.";
export async function assertCodexIsolation(
  account: unknown,
  command: NativeCommand,
  signal: AbortSignal,
): Promise<void> {
  if (process.platform === "darwin")
    throw new HelmError(
      "UnsupportedCapability",
      "Codex benchmark execution on macOS remains disabled until managed configuration isolation is verified.",
    );
  const parsed = z
    .object({
      account: z.object({
        type: z.literal("chatgpt"),
        planType: z.enum(["free", "go", "plus", "pro", "prolite", "promax"]),
      }),
    })
    .safeParse(account);
  if (!parsed.success)
    throw new HelmError(
      "UnsupportedCapability",
      "This Codex harness supports personal ChatGPT accounts only. Managed or unknown configurations remain discovery-only.",
    );
  const systemDirectory =
    process.platform === "win32"
      ? (
          await command(
            join(
              process.env.SystemRoot ?? "C:\\Windows",
              "System32",
              "WindowsPowerShell",
              "v1.0",
              "powershell.exe",
            ),
            [
              "-NoProfile",
              "-NonInteractive",
              "-Command",
              '[Environment]::GetFolderPath("CommonApplicationData")',
            ],
            { signal },
          )
        ).trim()
      : "/etc";
  if (!systemDirectory)
    throw new HelmError(
      "UnsupportedCapability",
      "Could not verify the Codex system configuration directory.",
    );
  for (const name of ["config.toml", "requirements.toml", "managed_config.toml"]) {
    const path =
      process.platform === "win32"
        ? join(systemDirectory, "OpenAI", "Codex", name)
        : join(systemDirectory, "codex", name);
    try {
      await lstat(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw new HelmError(
        "UnsupportedCapability",
        "Could not verify system Codex configuration isolation.",
      );
    }
    throw new HelmError(
      "UnsupportedCapability",
      "System-managed Codex configuration is present. This audited harness leaves execution disabled rather than inheriting tools.",
    );
  }
}
const metrics = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? { value, source: "codex-harness", unit: "tokens" }
    : unavailableMetric("codex-harness");

/** Only final completed assistant text is scored; tool or reroute events invalidate a trial. */
export function codexResult(
  output: string,
  elapsedMs: number,
  request: GenerationRequest,
): GenerationResult {
  let finalText: string | undefined;
  let completed = false;
  let usage: Record<string, unknown> = {};
  let threadId: string | undefined;
  for (const line of output.split(/\r?\n/).filter(Boolean)) {
    const event = z.object({ type: z.string() }).passthrough().parse(JSON.parse(line));
    if (event.type === "thread.started") threadId = z.string().parse(event.thread_id);
    else if (event.type === "turn.completed") {
      usage = event.usage == null ? {} : z.record(z.string(), z.unknown()).parse(event.usage);
      completed = true;
    } else if (event.type === "turn.failed" || event.type === "error")
      throw new HelmError("ProviderUnavailable", "Codex did not complete the benchmark turn.", {
        provider: "codex",
      });
    else if (/rerout|model.changed/.test(event.type))
      throw new HelmError("ProviderChanged", "Codex changed the requested model.", {
        provider: "codex",
      });
    else if (event.type.startsWith("item.")) {
      const item = z.object({ type: z.string() }).passthrough().parse(event.item);
      if (item.type === "error")
        throw new HelmError(
          typeof item.message === "string" && item.message.startsWith("model rerouted:")
            ? "ProviderChanged"
            : "ProviderUnavailable",
          "Codex reported an execution error or model reroute.",
          { provider: "codex" },
        );
      if (!["agent_message", "reasoning"].includes(item.type))
        throw new HelmError(
          "UnsupportedCapability",
          "Codex emitted a tool event in a text-only benchmark.",
          { provider: "codex" },
        );
      if (event.type === "item.completed" && item.type === "agent_message")
        finalText = z.string().parse(item.text);
    }
  }
  if (!completed || !finalText?.trim())
    throw new HelmError("MalformedResponse", "Codex supplied no completed final answer.", {
      provider: "codex",
    });
  const effort = request.reasoningEffort ?? "low";
  // Native exec serializes absent usage as all-zero totals; do not invent measured zero usage.
  if (usage.input_tokens === 0 && usage.output_tokens === 0) usage = {};
  return {
    text: finalText,
    elapsedMs,
    requestId: threadId,
    inputTokens: metrics(usage.input_tokens),
    outputTokens: metrics(usage.output_tokens),
    parameters: {
      requested: {
        maxOutputTokens: request.maxOutputTokens,
        temperature: request.temperature,
        reasoningEffort: effort,
        tools: false,
      },
      effective: null,
      effectiveSource: "Codex does not echo all inference settings",
      accepted: { reasoningEffort: effort, tools: false },
      unsupported: [
        "maxOutputTokens",
        ...(request.temperature === undefined ? [] : ["temperature"]),
      ],
      comparison: {
        harness: CODEX_POLICY,
        reasoningEffort: effort,
        instructionDigest: objectDigest(instructions),
        tools: false,
      },
      auxiliaryUsage: {
        cacheReadTokens: metrics(usage.cached_input_tokens),
        reasoningTokens: unavailableMetric("codex-harness"),
      },
      budget: {
        scope: "harness invocations",
        generationRetries: 0,
        nativeAuthenticationRecoveryAttempts: null,
      },
    },
  };
}

export class CodexTextHarness implements AgentAdapter {
  readonly executionClass = "codex-harness";
  private runtime?: Promise<{ binary: string; catalog: z.infer<typeof metadataSchema> }>;
  constructor(
    private readonly command: NativeCommand = nativeCommand,
    private readonly locate: () => Promise<string> = codexExecutable,
    private readonly catalogTransport: CodexCatalogTransport = readCodexCatalog,
  ) {}
  private async prepare(signal: AbortSignal) {
    this.runtime ??= (async () => {
      const binary = await this.locate();
      const version = (await this.command(binary, ["--version"], { signal })).trim();
      if (version !== "codex-cli 0.160.1")
        throw new HelmError(
          "UnsupportedCapability",
          "Helm's audited text-only harness requires Codex CLI 0.160.1. Other versions remain discovery-only.",
          { provider: "codex" },
        );
      const catalog = metadataSchema.parse(
        JSON.parse(
          await this.command(binary, ["debug", "models", "--bundled"], {
            signal,
            limit: 4 * 1024 * 1024,
          }),
        ),
      );
      return { binary, catalog };
    })();
    try {
      return await this.runtime;
    } catch (error) {
      this.runtime = undefined;
      throw error;
    }
  }
  async supports(modelId: string, signal: AbortSignal): Promise<boolean> {
    const account = (await this.catalogTransport(signal)).account;
    await assertCodexIsolation(account, this.command, signal);
    return (await this.prepare(signal)).catalog.models.some((model) => model.slug === modelId);
  }
  async selectors(account: unknown, signal: AbortSignal): Promise<Set<string>> {
    await assertCodexIsolation(account, this.command, signal);
    return new Set((await this.prepare(signal)).catalog.models.map((model) => model.slug));
  }
  async generate(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult> {
    if (request.model.provider !== "codex" || !/^[a-zA-Z0-9._-]+$/.test(request.model.modelId))
      throw new HelmError("InvalidInput", "Invalid Codex model selector.");
    const timeout = AbortSignal.timeout(request.timeoutMs);
    const combined = AbortSignal.any([signal, timeout]);
    const start = performance.now();
    let workspace: string | undefined;
    try {
      const runtime = await this.prepare(combined);
      await assertCodexIsolation(
        (await this.catalogTransport(combined)).account,
        this.command,
        combined,
      );
      const selected = runtime.catalog.models.find((model) => model.slug === request.model.modelId);
      if (!selected)
        throw new HelmError("ModelNotFound", "Selected model is not in the audited Codex catalog.");
      workspace = await mkdtemp(join(tmpdir(), "helm-codex-"));
      const cwd = join(workspace, "work");
      await mkdir(cwd);
      const catalogPath = join(workspace, "models.json");
      const instructionPath = join(workspace, "instructions.txt");
      const isolatedModel = {
        ...selected,
        shell_type: "disabled",
        apply_patch_tool_type: null,
        experimental_supported_tools: [],
        tool_mode: "direct",
        node_repl_disabled: true,
        supports_search_tool: false,
        include_skills_usage_instructions: false,
        include_plugin_usage_instructions: false,
        include_apps_usage_instructions: false,
        base_instructions: instructions,
        model_messages: null,
      };
      await writeFile(catalogPath, JSON.stringify({ models: [isolatedModel] }), { mode: 0o600 });
      await writeFile(instructionPath, instructions, { mode: 0o600 });
      const args = [
        "exec",
        "--ignore-user-config",
        "--ignore-rules",
        "--strict-config",
        "--ephemeral",
        "--json",
        "--sandbox",
        "read-only",
        "--skip-git-repo-check",
        "--cd",
        cwd,
        "--model",
        request.model.modelId,
        ...CODEX_FEATURE_DENIALS.flatMap((feature) => ["--disable", feature]),
        "-c",
        `model_catalog_json=${JSON.stringify(catalogPath)}`,
        "-c",
        `model_instructions_file=${JSON.stringify(instructionPath)}`,
        "-c",
        `model_reasoning_effort=${JSON.stringify(request.reasoningEffort ?? "low")}`,
        "-c",
        'web_search="disabled"',
        "-c",
        "project_doc_max_bytes=0",
        "-c",
        "project_root_markers=[]",
        "-c",
        "orchestrator.mcp.enabled=false",
        "-c",
        'model_provider="helm_codex"',
        "-c",
        'model_providers.helm_codex={name="OpenAI",wire_api="responses",requires_openai_auth=true,request_max_retries=0,stream_max_retries=0,supports_websockets=false}',
        "-c",
        'forced_login_method="chatgpt"',
        "-c",
        "notify=[]",
        "-c",
        "agents.enabled=false",
        "-c",
        "skills.include_instructions=false",
        "-c",
        "cloud.skills.enabled=false",
        "-c",
        "tools.update_plan.enabled=false",
        "-c",
        "tools.experimental_request_user_input.enabled=false",
        "-",
      ];
      const input = [request.system ? `Task instructions:\n${request.system}` : "", request.prompt]
        .filter(Boolean)
        .join("\n\n");
      const output = await this.command(runtime.binary, args, { signal: combined, input, cwd });
      return codexResult(output, performance.now() - start, request);
    } catch (error) {
      if (signal.aborted) throw new HelmError("Cancelled", "Codex benchmark cancelled.");
      if (timeout.aborted) throw new HelmError("RequestTimeout", "Codex benchmark timed out.");
      if (error instanceof HelmError) throw error;
      throw new HelmError("MalformedResponse", "Invalid Codex harness response.", {
        provider: "codex",
      });
    } finally {
      // The exact mkdtemp-owned directory is the only cleanup target.
      if (workspace) await rm(workspace, { recursive: true, force: true });
    }
  }
  run(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult> {
    return this.generate(request, signal);
  }
}
