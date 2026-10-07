import { spawn } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { z } from "zod";
import type {
  Config,
  DiscoveredModel,
  GenerationRequest,
  GenerationResult,
  ModelProvider,
} from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { discovered } from "./index.js";
import { CodexTextHarness, CODEX_POLICY } from "./codex-harness.js";

const catalogSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        model: z.string().min(1).max(200),
        displayName: z.string().max(200),
        hidden: z.boolean(),
        defaultReasoningEffort: z.string().max(30),
        supportedReasoningEfforts: z
          .array(z.object({ reasoningEffort: z.string().max(30) }))
          .max(20),
      }),
    )
    .max(100),
  nextCursor: z.string().max(1000).nullable(),
});
export type CodexCatalog = { account: unknown; pages: unknown[] };
export type CodexCatalogTransport = (signal: AbortSignal) => Promise<CodexCatalog>;
const disabledFeatures = [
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
  "memories",
  "image_generation",
  "view_image",
  "skill_mcp_dependency_install",
  "workspace_dependencies",
  "shell_snapshot",
  "skill_search",
];

export async function codexExecutable(): Promise<string> {
  const supplied = process.env.HELM_CODEX_EXECUTABLE;
  if (supplied) {
    if (/\.(cmd|bat|ps1)$/i.test(supplied))
      throw new HelmError("InvalidInput", "HELM_CODEX_EXECUTABLE must name a native executable.");
    return supplied;
  }
  if (process.platform === "win32" && process.env.LOCALAPPDATA) {
    const root = join(process.env.LOCALAPPDATA, "OpenAI", "Codex", "bin");
    try {
      const candidates = await Promise.all(
        (await readdir(root, { withFileTypes: true }))
          .filter((entry) => entry.isDirectory())
          .map(async (entry) => {
            const path = join(root, entry.name, "codex.exe");
            try {
              return { path, modified: (await stat(path)).mtimeMs };
            } catch {
              return null;
            }
          }),
      );
      const latest = candidates
        .filter((entry) => entry !== null)
        .sort((a, b) => b.modified - a.modified)[0];
      if (latest) return latest.path;
    } catch {
      /* Fall through to PATH. */
    }
  }
  return process.platform === "win32" ? "codex.exe" : "codex";
}

/** Read-only RPCs only. Codex owns authentication; no credential files or login RPCs. */
export function codexCatalogTransport(spawnProcess: typeof spawn = spawn): CodexCatalogTransport {
  return async (signal) => {
    const binary = await codexExecutable();
    return new Promise((resolve, reject) => {
      const child = spawnProcess(
        binary,
        ["app-server", "--stdio", ...disabledFeatures.flatMap((feature) => ["--disable", feature])],
        {
          shell: false,
          windowsHide: true,
          stdio: ["pipe", "pipe", "pipe"],
          signal,
        },
      );
      let settled = false;
      let buffer = "";
      const decoder = new StringDecoder("utf8");
      let bytes = 0;
      let id = 1;
      const pending = new Map<
        number,
        { resolve: (value: unknown) => void; reject: (error: Error) => void }
      >();
      const close = async () => {
        child.stdin.end();
        if (child.exitCode !== null) return;
        await new Promise<void>((resolveClose) => {
          let timer: ReturnType<typeof setTimeout>;
          const done = () => {
            clearTimeout(timer);
            child.removeListener("close", done);
            resolveClose();
          };
          child.once("close", done);
          timer = setTimeout(() => {
            child.kill("SIGKILL");
            child.stdin.destroy();
            child.stdout.destroy();
            child.stderr.destroy();
            done();
          }, 1500);
          timer.unref();
          child.kill();
        });
      };
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        for (const request of pending.values()) request.reject(error);
        pending.clear();
        void close().finally(() => reject(error));
      };
      const request = (method: string, params: unknown): Promise<unknown> =>
        new Promise((resolve, reject) => {
          const next = id++;
          pending.set(next, { resolve, reject });
          child.stdin.write(`${JSON.stringify({ id: next, method, params })}\n`, (error) => {
            if (error) fail(new HelmError("ProviderUnavailable", "Codex connection closed."));
          });
        });
      child.on("error", () =>
        fail(
          new HelmError(
            signal.aborted ? "Cancelled" : "ProviderUnavailable",
            "Codex is unavailable. Open Codex and sign in, or set HELM_CODEX_EXECUTABLE to its native executable.",
            { provider: "codex" },
          ),
        ),
      );
      child.stdin.on("error", () =>
        fail(new HelmError("ProviderUnavailable", "Codex connection closed.")),
      );
      child.on("exit", () => {
        if (!settled)
          fail(new HelmError("ProviderUnavailable", "Codex exited before completing discovery."));
      });
      // Bound both channels, but never retain or print runtime diagnostics containing account data.
      child.stderr.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > 1024 * 1024)
          fail(new HelmError("MalformedResponse", "Codex discovery exceeded 1 MiB."));
      });
      child.stdout.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > 1024 * 1024) {
          fail(new HelmError("MalformedResponse", "Codex discovery exceeded 1 MiB."));
          return;
        }
        buffer += decoder.write(chunk);
        let newline = buffer.indexOf("\n");
        while (newline >= 0 && !settled) {
          const line = buffer.slice(0, newline);
          buffer = buffer.slice(newline + 1);
          try {
            const response = z
              .object({
                id: z.number().optional(),
                result: z.unknown().optional(),
                error: z.unknown().optional(),
              })
              .parse(JSON.parse(line));
            if (response.id !== undefined) {
              const waiter = pending.get(response.id);
              pending.delete(response.id);
              if (response.error)
                waiter?.reject(
                  new HelmError("ProviderUnavailable", "Codex rejected catalog discovery."),
                );
              else waiter?.resolve(response.result);
            }
          } catch {
            fail(new HelmError("MalformedResponse", "Invalid Codex discovery response."));
          }
          newline = buffer.indexOf("\n");
        }
      });
      void (async () => {
        try {
          await request("initialize", {
            clientInfo: { name: "helm_eval", title: "Helm", version: "0.1.0" },
            capabilities: { experimentalApi: true, requestAttestation: false },
          });
          child.stdin.write(`${JSON.stringify({ method: "initialized", params: {} })}\n`);
          const account = await request("account/read", { refreshToken: false });
          const pages: unknown[] = [];
          let cursor: string | null = null;
          do {
            if (pages.length >= 10)
              throw new HelmError(
                "MalformedResponse",
                "Codex catalog pagination exceeded its limit.",
              );
            const page = catalogSchema.parse(
              await request("model/list", {
                limit: 100,
                includeHidden: false,
                ...(cursor ? { cursor } : {}),
              }),
            );
            pages.push(page);
            cursor = page.nextCursor;
          } while (cursor);
          if (!settled) {
            settled = true;
            await close();
            resolve({ account, pages });
          }
        } catch {
          fail(
            new HelmError(
              "ProviderUnavailable",
              "Could not read Codex catalog. Check that Codex is signed in and up to date.",
              { provider: "codex" },
            ),
          );
        }
      })();
    });
  };
}
export const readCodexCatalog = codexCatalogTransport();

export class CodexProvider implements ModelProvider {
  readonly id = "codex";
  constructor(
    private readonly offline: boolean | Pick<Config, "offline"> = false,
    private readonly transport: CodexCatalogTransport = readCodexCatalog,
    private readonly harness: Pick<CodexTextHarness, "selectors" | "run"> = new CodexTextHarness(
      undefined,
      undefined,
      transport,
    ),
    private readonly allowRemote = false,
  ) {}
  async discover(signal?: AbortSignal): Promise<DiscoveredModel[]> {
    if (typeof this.offline === "boolean" ? this.offline : this.offline.offline)
      throw new HelmError(
        "NetworkDisabled",
        "Codex platform access is unavailable in local-only mode.",
        { provider: this.id },
      );
    const timeout = AbortSignal.timeout(15000);
    try {
      const response = await this.transport(signal ? AbortSignal.any([signal, timeout]) : timeout);
      const account = z
        .object({
          account: z.object({ type: z.string(), planType: z.string().optional() }).nullable(),
        })
        .parse(response.account);
      if (!account.account)
        throw new HelmError("AuthenticationRequired", "Sign in through Codex before using Helm.", {
          provider: this.id,
        });
      let executableModels = new Set<string>();
      let diagnostic = "Selected model is not in the audited Codex harness catalog.";
      try {
        executableModels = await this.harness.selectors(
          response.account,
          signal ? AbortSignal.any([signal, timeout]) : timeout,
        );
      } catch (error) {
        diagnostic = error instanceof HelmError ? error.message : "Codex harness preflight failed.";
      }
      return response.pages
        .flatMap((page) => catalogSchema.parse(page).data)
        .filter((model) => !model.hidden)
        .map((model) => ({
          ...discovered(this.id, model.model, model, false, "codex-harness"),
          displayName: model.displayName,
          availability: executableModels.has(model.model)
            ? ("unknown" as const)
            : ("catalog_only" as const),
          metadata: {
            platform: "Codex",
            authentication: account.account?.type,
            planType: account.account?.planType ?? null,
            defaultReasoningEffort: model.defaultReasoningEffort,
            reasoningEfforts: model.supportedReasoningEfforts.map(
              (effort) => effort.reasoningEffort,
            ),
            harnessPolicy: CODEX_POLICY,
            executionDiagnostic: executableModels.has(model.model) ? null : diagnostic,
          },
        }));
    } catch (error) {
      if (signal?.aborted) throw new HelmError("Cancelled", "Codex discovery cancelled.");
      if (timeout.aborted)
        throw new HelmError("RequestTimeout", "Codex discovery timed out. Open Codex and retry.");
      if (error instanceof HelmError) throw error;
      throw new HelmError("MalformedResponse", "Invalid Codex model catalog.");
    }
  }
  async health(): Promise<{ status: "ok" | "degraded" | "unavailable"; details: string }> {
    try {
      const models = await this.discover();
      return {
        status: models.some((model) => model.availability !== "catalog_only") ? "ok" : "degraded",
        details: `Signed in · ${models.length} platform models · ${models.filter((model) => model.availability !== "catalog_only").length} ready to test`,
      };
    } catch (error) {
      return {
        status: "unavailable",
        details: error instanceof HelmError ? error.message : "Codex unavailable",
      };
    }
  }
  async probe(model: DiscoveredModel, signal: AbortSignal): Promise<DiscoveredModel> {
    await this.generate(
      {
        model,
        prompt: "Reply with OK only.",
        maxOutputTokens: 16,
        timeoutMs: 60000,
        reasoningEffort: "low",
      },
      signal,
    );
    return {
      ...model,
      availability: "callable",
      capabilities: { ...model.capabilities, text: "supported" },
      observedAt: new Date().toISOString(),
    };
  }
  async generate(request: GenerationRequest, signal: AbortSignal): Promise<GenerationResult> {
    if (typeof this.offline === "boolean" ? this.offline : this.offline.offline)
      throw new HelmError("NetworkDisabled", "Codex execution is unavailable in local-only mode.");
    if (request.model.availability === "catalog_only")
      throw new HelmError(
        "ModelCatalogOnly",
        typeof request.model.metadata.executionDiagnostic === "string"
          ? request.model.metadata.executionDiagnostic
          : "This model is unavailable in the verified Codex harness; no request was made.",
        { provider: this.id },
      );
    if (!this.allowRemote)
      throw new HelmError(
        "NetworkDisabled",
        "Codex benchmark requests require explicit platform authorization.",
      );
    return this.harness.run(request, signal);
  }
}
