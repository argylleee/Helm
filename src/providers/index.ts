import { performance } from "node:perf_hooks";
import { z } from "zod";
import type {
  Config,
  DiscoveredModel,
  GenerationRequest,
  GenerationResult,
  ModelProvider,
} from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { objectDigest, unavailableMetric } from "../domain/util.js";
import { OpenCodeProvider } from "./opencode.js";
import { CodexProvider } from "./codex.js";

const LIMIT = 1024 * 1024;
const object = z.record(z.string(), z.unknown());
const count = (value: unknown, source: string) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0
    ? { value, source, unit: "tokens" }
    : unavailableMetric(source);
const record = (value: unknown): Record<string, unknown> => object.parse(value);
const rows = (value: unknown): Record<string, unknown>[] => z.array(object).parse(value);
const string = (value: unknown): string => z.string().parse(value);
export function isLoopback(url: URL): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname.toLowerCase());
}
export function discovered(
  provider: string,
  modelId: string,
  raw: unknown,
  local: boolean | null,
  harness: DiscoveredModel["harness"] = "direct",
): DiscoveredModel {
  return {
    provider,
    modelId,
    displayName: modelId,
    availability: "unknown",
    capabilities: { text: "unknown", structured: "unknown", tools: "unknown", vision: "unknown" },
    isLocal: local,
    contextLength: null,
    observedAt: new Date().toISOString(),
    snapshot: objectDigest(raw),
    adapterVersion: "1.0",
    harness,
    metadata: {},
  };
}

export class HttpProvider implements ModelProvider {
  constructor(
    readonly id: "ollama" | "lmstudio" | "openai" | "anthropic",
    private readonly config: Config,
    private readonly options: { allowRemote?: boolean; fetch?: typeof fetch } = {},
  ) {}
  private endpoint(): URL {
    return new URL(
      this.id === "ollama"
        ? this.config.ollamaUrl
        : this.id === "lmstudio"
          ? this.config.lmstudioUrl
          : this.id === "openai"
            ? "https://api.openai.com"
            : "https://api.anthropic.com",
    );
  }
  private async request(
    path: string,
    signal?: AbortSignal,
    body?: unknown,
    timeoutMs = 10000,
  ): Promise<Record<string, unknown>> {
    const url = this.endpoint();
    if (
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      throw new HelmError(
        "InvalidInput",
        "Provider endpoint must be an HTTP origin without credentials, query, or fragment.",
        { provider: this.id },
      );
    if (
      (!isLoopback(url) && this.config.offline) ||
      (!isLoopback(url) && !this.options.allowRemote)
    )
      throw new HelmError(
        "NetworkDisabled",
        "Remote requests require explicit authorization and online mode.",
        { provider: this.id },
      );
    const envName =
      this.id === "openai"
        ? this.config.openaiKeyEnv
        : this.id === "anthropic"
          ? this.config.anthropicKeyEnv
          : this.id === "lmstudio"
            ? this.config.lmstudioKeyEnv
            : undefined;
    const key = envName ? process.env[envName] : undefined;
    if ((this.id === "openai" || this.id === "anthropic") && !key)
      throw new HelmError(
        "AuthenticationRequired",
        "Configure the provider key environment variable.",
        { provider: this.id },
      );
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (key) {
      if (this.id === "anthropic") headers["x-api-key"] = key;
      else headers.authorization = `Bearer ${key}`;
    }
    if (this.id === "anthropic") headers["anthropic-version"] = "2023-06-01";
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    try {
      const response = await (this.options.fetch ?? fetch)(new URL(path, url), {
        method: body === undefined ? "GET" : "POST",
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: combined,
        redirect: "error",
      });
      if (!response.ok) {
        await response.body?.cancel();
        const code =
          response.status === 401 || response.status === 403
            ? "AuthenticationRequired"
            : response.status === 404
              ? "ModelNotFound"
              : response.status === 429
                ? "RateLimited"
                : response.status === 400 || response.status === 422
                  ? "UnsupportedCapability"
                  : "ProviderUnavailable";
        throw new HelmError(code, `Provider returned HTTP ${response.status}.`, {
          provider: this.id,
          retryable: response.status === 429 || response.status >= 500,
        });
      }
      if (!response.body)
        throw new HelmError("MalformedResponse", "Provider returned no body.", {
          provider: this.id,
        });
      const reader = response.body.getReader();
      let size = 0;
      const chunks: Uint8Array[] = [];
      try {
        for (;;) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.byteLength;
          if (size > LIMIT) {
            await reader.cancel();
            throw new HelmError("MalformedResponse", "Provider response exceeded 1 MiB.", {
              provider: this.id,
            });
          }
          chunks.push(next.value);
        }
      } finally {
        reader.releaseLock();
      }
      return record(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    } catch (error) {
      if (error instanceof HelmError) throw error;
      if (signal?.aborted)
        throw new HelmError("Cancelled", "Provider request cancelled.", { provider: this.id });
      if (timeout.aborted)
        throw new HelmError("RequestTimeout", "Provider request timed out.", { provider: this.id });
      if (error instanceof SyntaxError || error instanceof z.ZodError)
        throw new HelmError("MalformedResponse", "Invalid provider response.", {
          provider: this.id,
        });
      throw new HelmError("ProviderUnavailable", "Provider connection failed.", {
        provider: this.id,
        retryable: true,
      });
    }
  }
  async health(signal?: AbortSignal): Promise<{ status: "ok" | "unavailable"; details?: string }> {
    try {
      await this.discover(signal);
      return { status: "ok" };
    } catch (error) {
      return {
        status: "unavailable",
        details: error instanceof HelmError ? error.data.code : "MalformedResponse",
      };
    }
  }
  async discover(signal?: AbortSignal): Promise<DiscoveredModel[]> {
    const data = await this.request(
      this.id === "ollama" ? "/api/tags" : this.id === "lmstudio" ? "/api/v1/models" : "/v1/models",
      signal,
    );
    try {
      const list = rows(this.id === "ollama" || this.id === "lmstudio" ? data.models : data.data);
      return list
        .filter((item) => this.id !== "lmstudio" || item.type !== "embedding")
        .map((item) => {
          const id = string(
            this.id === "ollama" ? item.name : this.id === "lmstudio" ? item.key : item.id,
          );
          const model = discovered(this.id, id, item, isLoopback(this.endpoint()));
          if (
            typeof item.max_context_length === "number" &&
            item.max_context_length > 0 &&
            Number.isInteger(item.max_context_length)
          )
            model.contextLength = item.max_context_length;
          model.metadata = {
            loadedInstanceCount:
              this.id === "lmstudio" && Array.isArray(item.loaded_instances)
                ? item.loaded_instances.length
                : null,
          };
          return model;
        });
    } catch {
      throw new HelmError("MalformedResponse", "Invalid model catalog.", { provider: this.id });
    }
  }
  async probe(model: DiscoveredModel, signal: AbortSignal): Promise<DiscoveredModel> {
    await this.generate(
      { model, prompt: "Reply with OK.", maxOutputTokens: 16, timeoutMs: 10000 },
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
    if (request.model.provider !== this.id)
      throw new HelmError("InvalidInput", "Model belongs to another provider.");
    if (
      !Number.isInteger(request.maxOutputTokens) ||
      request.maxOutputTokens < 1 ||
      request.maxOutputTokens > 32768 ||
      !Number.isInteger(request.timeoutMs) ||
      request.timeoutMs < 1 ||
      request.timeoutMs > 300000 ||
      request.prompt.length > 32768 ||
      (request.system?.length ?? 0) > 4096 ||
      (request.temperature !== undefined &&
        (!Number.isFinite(request.temperature) ||
          request.temperature < 0 ||
          request.temperature > 2))
    )
      throw new HelmError("InvalidInput", "Generation request exceeds supported limits.");
    const started = performance.now();
    const requested = {
      temperature: request.temperature,
      maxOutputTokens: request.maxOutputTokens,
      tools: false,
      streaming: false,
    };
    const temperature =
      request.temperature === undefined ? {} : { temperature: request.temperature };
    let path: string;
    let body: unknown;
    switch (this.id) {
      case "ollama":
        path = "/api/generate";
        body = {
          model: request.model.modelId,
          prompt: request.prompt,
          system: request.system,
          stream: false,
          options: { ...temperature, num_predict: request.maxOutputTokens },
        };
        break;
      case "lmstudio":
        path = "/api/v1/chat";
        body = {
          model: request.model.modelId,
          input: request.prompt,
          system_prompt: request.system,
          max_output_tokens: request.maxOutputTokens,
          ...temperature,
          stream: false,
          integrations: [],
          store: false,
        };
        break;
      case "openai":
        path = "/v1/responses";
        body = {
          model: request.model.modelId,
          input: request.prompt,
          instructions: request.system,
          max_output_tokens: request.maxOutputTokens,
          ...temperature,
          stream: false,
          tools: [],
          store: false,
        };
        break;
      case "anthropic":
        path = "/v1/messages";
        body = {
          model: request.model.modelId,
          messages: [{ role: "user", content: request.prompt }],
          system: request.system,
          max_tokens: request.maxOutputTokens,
          ...temperature,
          stream: false,
        };
        break;
    }
    const data = await this.request(path, signal, body, request.timeoutMs);
    try {
      let text: string;
      let usage: Record<string, unknown>;
      if (this.id === "ollama") {
        text = string(data.response);
        usage = { input_tokens: data.prompt_eval_count, output_tokens: data.eval_count };
      } else if (this.id === "lmstudio") {
        text = rows(data.output)
          .filter((v) => v.type === "message")
          .map((v) => string(v.content))
          .join("");
        usage = data.stats === undefined ? {} : record(data.stats);
      } else if (this.id === "anthropic") {
        text = rows(data.content)
          .filter((v) => v.type === "text")
          .map((v) => string(v.text))
          .join("");
        usage = data.usage === undefined ? {} : record(data.usage);
      } else {
        text = rows(data.output)
          .filter((v) => v.type === "message")
          .flatMap((v) => rows(v.content))
          .filter((v) => v.type === "output_text")
          .map((v) => string(v.text))
          .join("");
        usage = data.usage === undefined ? {} : record(data.usage);
      }
      if (!text) throw new Error("No final text");
      return {
        text,
        inputTokens: count(usage.input_tokens, this.id),
        outputTokens: count(
          this.id === "lmstudio" ? usage.total_output_tokens : usage.output_tokens,
          this.id,
        ),
        elapsedMs: performance.now() - started,
        requestId: typeof data.id === "string" ? data.id : undefined,
        parameters: {
          requested,
          effective: null,
          effectiveSource: "unknown; provider did not echo sampling settings",
          accepted: { ...requested, tools: false },
          unsupported: [],
          auxiliaryUsage: {
            cacheReadTokens: count(usage.cache_read_input_tokens, this.id),
            cacheCreationTokens: count(usage.cache_creation_input_tokens, this.id),
            reasoningTokens: count(
              usage.reasoning_output_tokens ??
                (usage.output_tokens_details &&
                  record(usage.output_tokens_details).reasoning_tokens),
              this.id,
            ),
          },
        },
      };
    } catch {
      throw new HelmError(
        "MalformedResponse",
        "Provider did not supply valid final text and metrics.",
        { provider: this.id },
      );
    }
  }
}
export function createProviders(
  config: Config,
  options: { allowRemote?: boolean; fetch?: typeof fetch; platform?: "codex" | "direct" } = {},
): ModelProvider[] {
  if (options.platform !== "direct")
    return [new CodexProvider(config, undefined, undefined, Boolean(options.allowRemote))];
  return [
    new HttpProvider("ollama", config, options),
    new HttpProvider("lmstudio", config, options),
    new HttpProvider("openai", config, options),
    new HttpProvider("anthropic", config, options),
    new OpenCodeProvider(config.offline),
  ];
}
export { FakeProvider } from "./fake.js";
export { OpenCodeProvider } from "./opencode.js";
