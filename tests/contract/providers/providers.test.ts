import { describe, expect, it, vi } from "vitest";
import type { Config, GenerationRequest } from "../../../src/domain/contracts.js";
import { FakeProvider, HttpProvider, OpenCodeProvider } from "../../../src/providers/index.js";
import { spawnCatalog } from "../../../src/providers/opencode.js";

const config: Config = {
  schemaVersion: "1.0",
  dataDir: "/tmp/helm-test",
  offline: false,
  retainResponses: false,
  reducedMotion: true,
  updateIntervalHours: 24,
  autoUpdate: false,
  ollamaUrl: "http://127.0.0.1:11434",
  lmstudioUrl: "http://localhost:1234",
  lmstudioKeyEnv: "HELM_TEST_LM_KEY",
  openaiKeyEnv: "HELM_TEST_OPENAI_KEY",
  anthropicKeyEnv: "HELM_TEST_ANTHROPIC_KEY",
  registryUrl: null,
  registryKeys: {},
};
const signal = () => new AbortController().signal;
const fakeFetch = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

describe("provider contracts", () => {
  it("discovers without implicit generation and preserves unknown callability", async () => {
    const transport = fakeFetch({ models: [{ name: "local", digest: "v1" }] });
    const adapter = new HttpProvider("ollama", config, { fetch: transport });
    const [model] = await adapter.discover();
    expect(model?.availability).toBe("unknown");
    expect(model?.capabilities.text).toBe("unknown");
    expect(transport).toHaveBeenCalledTimes(1);
    expect(transport.mock.calls[0]?.[1]?.method).toBe("GET");
  });
  it("filters LM Studio embeddings and records load state", async () => {
    const adapter = new HttpProvider("lmstudio", config, {
      fetch: fakeFetch({
        models: [
          { key: "embedding", type: "embedding" },
          { key: "chat", type: "llm", loaded_instances: [], max_context_length: 4096 },
        ],
      }),
    });
    const models = await adapter.discover();
    expect(models).toHaveLength(1);
    expect(models[0]?.contextLength).toBe(4096);
    expect(models[0]?.availability).toBe("unknown");
  });
  it.each(["ollama", "lmstudio", "openai", "anthropic"] as const)(
    "normalizes %s generation without guessing usage",
    async (id) => {
      vi.stubEnv("HELM_TEST_OPENAI_KEY", "fixture-key");
      vi.stubEnv("HELM_TEST_ANTHROPIC_KEY", "fixture-key");
      const transport = fakeFetch(
        id === "ollama"
          ? { response: "answer" }
          : id === "lmstudio"
            ? {
                output: [
                  { type: "reasoning", content: "hidden" },
                  { type: "message", content: "answer" },
                ],
              }
            : id === "openai"
              ? {
                  output: [{ type: "message", content: [{ type: "output_text", text: "answer" }] }],
                }
              : {
                  content: [
                    { type: "thinking", thinking: "hidden" },
                    { type: "text", text: "answer" },
                  ],
                },
      );
      const adapter = new HttpProvider(id, config, { fetch: transport, allowRemote: true });
      const model = {
        ...(await new FakeProvider().discover())[0]!,
        provider: id,
        harness: "direct" as const,
      };
      const request: GenerationRequest = {
        model,
        prompt: "test",
        system: "system",
        maxOutputTokens: 32,
        timeoutMs: 1000,
      };
      const result = await adapter.generate(request, signal());
      expect(result.text).toBe("answer");
      expect(result.inputTokens.value).toBeNull();
      expect(result.outputTokens.value).toBeNull();
      expect(result.elapsedMs).toBeGreaterThanOrEqual(0);
      const body = JSON.parse(String(transport.mock.calls[0]?.[1]?.body));
      expect(body.stream).toBe(false);
      if (id === "openai" || id === "lmstudio") expect(body.store).toBe(false);
      if (id === "lmstudio") expect(body.integrations).toEqual([]);
      vi.unstubAllEnvs();
    },
  );
  it("probe alone marks text callability", async () => {
    const adapter = new HttpProvider("ollama", config, {
      fetch: fakeFetch({ response: "OK", prompt_eval_count: 3, eval_count: 1 }),
    });
    const model = { ...(await new FakeProvider().discover())[0]!, provider: "ollama" };
    expect((await adapter.probe(model, signal())).availability).toBe("callable");
  });
  it.each([
    [401, "AuthenticationRequired"],
    [404, "ModelNotFound"],
    [429, "RateLimited"],
    [400, "UnsupportedCapability"],
    [500, "ProviderUnavailable"],
  ])("maps status %s and never exposes error bodies", async (status, code) => {
    const adapter = new HttpProvider("ollama", config, {
      fetch: fakeFetch({ error: "secret-token" }, Number(status)),
    });
    await expect(adapter.discover()).rejects.toMatchObject({ data: { code } });
  });
  it("denies remote traffic before touching transport", async () => {
    const transport = fakeFetch({});
    for (const cfg of [{ ...config, offline: true, ollamaUrl: "https://remote.test" }, config]) {
      const adapter = new HttpProvider(cfg.offline ? "ollama" : "openai", cfg, {
        fetch: transport,
      });
      await expect(adapter.discover()).rejects.toMatchObject({ data: { code: "NetworkDisabled" } });
    }
    expect(transport).not.toHaveBeenCalled();
  });
  it("allows configured loopback offline but rejects credential URLs and redirects", async () => {
    const transport = fakeFetch({ models: [] });
    await new HttpProvider("ollama", { ...config, offline: true }, { fetch: transport }).discover();
    expect(transport.mock.calls[0]?.[1]?.redirect).toBe("error");
    await expect(
      new HttpProvider(
        "ollama",
        { ...config, ollamaUrl: "http://user:secret@localhost" },
        { fetch: transport },
      ).discover(),
    ).rejects.toMatchObject({ data: { code: "InvalidInput" } });
  });
  it("rejects malformed and oversized bodies", async () => {
    for (const body of [
      "not JSON",
      JSON.stringify({ models: "wrong" }),
      "x".repeat(1024 * 1024 + 1),
    ]) {
      const adapter = new HttpProvider("ollama", config, {
        fetch: vi.fn(async () => new Response(body)),
      });
      await expect(adapter.discover()).rejects.toMatchObject({
        data: { code: "MalformedResponse" },
      });
    }
  });
  it("maps timeout and cancellation without retries", async () => {
    const transport: typeof fetch = vi.fn(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          const s = init?.signal;
          if (s?.aborted) reject(new Error("aborted"));
          else s?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        }),
    );
    const adapter = new HttpProvider("ollama", config, { fetch: transport });
    const model = { ...(await new FakeProvider().discover())[0]!, provider: "ollama" };
    await expect(
      adapter.generate({ model, prompt: "test", maxOutputTokens: 16, timeoutMs: 5 }, signal()),
    ).rejects.toMatchObject({ data: { code: "RequestTimeout" } });
    const controller = new AbortController();
    controller.abort();
    await expect(
      adapter.generate(
        { model, prompt: "test", maxOutputTokens: 16, timeoutMs: 1000 },
        controller.signal,
      ),
    ).rejects.toMatchObject({ data: { code: "Cancelled" } });
    expect(transport).toHaveBeenCalledTimes(2);
  });
  it("fails closed for OpenCode while explicit catalog transport labels harness", async () => {
    const transport = vi.fn(async () => "openai/model\nlocal/model\n");
    const provider = new OpenCodeProvider(false, transport);
    const models = await provider.discover();
    expect(models[0]?.availability).toBe("catalog_only");
    expect(models[0]?.harness).toBe("opencode-harness");
    await expect(provider.probe(models[0]!, signal())).rejects.toMatchObject({
      data: { code: "ModelCatalogOnly" },
    });
    expect(await new OpenCodeProvider().discover()).toEqual([]);
    await expect(new OpenCodeProvider(true, transport).discover()).rejects.toMatchObject({
      data: { code: "NetworkDisabled" },
    });
    expect(() => spawnCatalog("opencode.cmd", ".")).toThrow();
  });
  it("rejects malicious catalog text and fixture marks synthetic evidence", async () => {
    await expect(
      new OpenCodeProvider(false, async () => "\u001b[2Jevil").discover(),
    ).rejects.toMatchObject({ data: { code: "MalformedResponse" } });
    const provider = new FakeProvider((request) => request.prompt);
    const [model] = await provider.discover();
    expect(model?.harness).toBe("fixture");
    expect(model?.metadata.synthetic).toBe(true);
    expect(
      (
        await provider.generate(
          { model: model!, prompt: "answer", maxOutputTokens: 16, timeoutMs: 1000 },
          signal(),
        )
      ).text,
    ).toBe("answer");
  });
});
