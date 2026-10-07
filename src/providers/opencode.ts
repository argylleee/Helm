import { spawn } from "node:child_process";
import type {
  DiscoveredModel,
  GenerationRequest,
  GenerationResult,
  ModelProvider,
} from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { discovered } from "./index.js";

export type CatalogTransport = (argv: readonly string[], signal: AbortSignal) => Promise<string>;
/** Catalog access is opt-in. Execution remains denied until isolation is independently verified. */
export class OpenCodeProvider implements ModelProvider {
  readonly id = "opencode";
  constructor(
    private readonly offline = false,
    private readonly transport?: CatalogTransport,
  ) {}
  async health(): Promise<{ status: "degraded"; details: string }> {
    return {
      status: "degraded",
      details:
        "Execution disabled: tool denial and plugin/config isolation unverified. Catalog discovery requires explicit transport opt-in.",
    };
  }
  async discover(signal?: AbortSignal): Promise<DiscoveredModel[]> {
    if (this.offline)
      throw new HelmError("NetworkDisabled", "OpenCode cannot enforce offline network isolation.", {
        provider: this.id,
      });
    if (!this.transport) return [];
    const timeout = AbortSignal.timeout(10000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const output = await this.transport(["models"], combined);
      if (Buffer.byteLength(output) > 1024 * 1024)
        throw new HelmError("MalformedResponse", "OpenCode catalog exceeds limit.");
      const lines = output.split(/\r?\n/).filter(Boolean);
      if (
        lines.length > 10000 ||
        lines.some((id) => !/^[a-zA-Z0-9._:-]+\/[a-zA-Z0-9._:/-]+$/.test(id))
      )
        throw new HelmError("MalformedResponse", "Invalid OpenCode model catalog.");
      return [...new Set(lines)].map((id) => ({
        ...discovered(this.id, id, id, null, "opencode-harness"),
        availability: "catalog_only",
      }));
    } catch (error) {
      if (signal?.aborted) throw new HelmError("Cancelled", "OpenCode catalog cancelled.");
      if (timeout.aborted) throw new HelmError("RequestTimeout", "OpenCode catalog timed out.");
      if (error instanceof HelmError) throw error;
      throw new HelmError("ProviderUnavailable", "OpenCode catalog failed.");
    }
  }
  async probe(_model: DiscoveredModel, _signal: AbortSignal): Promise<DiscoveredModel> {
    throw new HelmError(
      "ModelCatalogOnly",
      "OpenCode execution disabled: tool denial and configuration/plugin isolation are unverified.",
      { provider: this.id },
    );
  }
  async generate(_request: GenerationRequest, _signal: AbortSignal): Promise<GenerationResult> {
    throw new HelmError(
      "ModelCatalogOnly",
      "OpenCode execution disabled: tool denial and configuration/plugin isolation are unverified.",
      { provider: this.id },
    );
  }
}

/** Native executable only, no shell or prompts. Caller explicitly opts into catalog subprocess access. */
export function spawnCatalog(executable: string, cwd: string): CatalogTransport {
  if (/\.(cmd|bat|ps1)$/i.test(executable))
    throw new HelmError(
      "UnsupportedCapability",
      "Use a native OpenCode executable; shell launchers are disabled.",
    );
  return (argv, signal) =>
    new Promise((resolve, reject) => {
      if (signal.aborted) {
        reject(new HelmError("Cancelled", "Catalog cancelled."));
        return;
      }
      const child = spawn(executable, [...argv], {
        cwd,
        shell: false,
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
        signal,
      });
      const chunks: Buffer[] = [];
      let bytes = 0;
      let failed = false;
      const consume = (chunk: Buffer, keep: boolean) => {
        bytes += chunk.length;
        if (bytes > 1024 * 1024) {
          failed = true;
          child.kill();
          reject(new HelmError("MalformedResponse", "Catalog exceeded output limit."));
        } else if (keep) chunks.push(chunk);
      };
      child.stdout.on("data", (chunk: Buffer) => consume(chunk, true));
      child.stderr.on("data", (chunk: Buffer) => consume(chunk, false));
      child.on("error", () =>
        reject(new HelmError("ProviderUnavailable", "OpenCode executable unavailable.")),
      );
      child.on("close", (code) => {
        if (!failed) {
          if (code === 0) resolve(Buffer.concat(chunks).toString("utf8"));
          else reject(new HelmError("ProviderUnavailable", "OpenCode catalog process failed."));
        }
      });
    });
}
