import { describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { Writable, PassThrough } from "node:stream";
import type { spawn } from "node:child_process";
import { CodexProvider, codexCatalogTransport } from "../../../src/providers/codex.js";
import { createProviders } from "../../../src/providers/index.js";
import { defaults } from "../../../src/config/config.js";
const model = {
  id: "picker-id",
  model: "gpt-6.1-sol",
  displayName: "GPT-6.1-Sol",
  hidden: false,
  defaultReasoningEffort: "low",
  supportedReasoningEfforts: [{ reasoningEffort: "low" }, { reasoningEffort: "ultra" }],
};
const catalog = () => ({
  account: { account: { type: "chatgpt", email: "must-not-persist@example.invalid" } },
  pages: [{ data: [model], nextCursor: null }],
});
describe("Codex platform boundary", () => {
  it("exposes eligible models as unprobed and requires consent before execution", async () => {
    const catalogOnly = catalog();
    const transport = vi.fn(async () => catalogOnly);
    const harness = { selectors: vi.fn(async () => new Set(["gpt-6.1-sol"])), run: vi.fn() };
    const provider = new CodexProvider(false, transport, harness);
    const [model] = await provider.discover();
    expect(model!.availability).toBe("unknown");
    await expect(provider.probe(model!, new AbortController().signal)).rejects.toMatchObject({
      data: { code: "NetworkDisabled" },
    });
    expect(harness.run).not.toHaveBeenCalled();
  });
  it("uses catalog RPCs only and force-closes a child that ignores normal termination", async () => {
    const methods: string[] = [];
    const child = Object.assign(new EventEmitter(), {
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      exitCode: null,
      kill: vi.fn(() => false),
      stdin: undefined as unknown as Writable,
    });
    child.stdin = new Writable({
      write(chunk, _encoding, callback) {
        const request = JSON.parse(String(chunk));
        methods.push(request.method);
        if (request.id)
          queueMicrotask(() =>
            child.stdout.write(
              `${JSON.stringify({ id: request.id, result: request.method === "account/read" ? catalog().account : request.method === "model/list" ? catalog().pages[0] : {} })}\n`,
            ),
          );
        callback();
      },
    });
    const transport = codexCatalogTransport(vi.fn(() => child) as unknown as typeof spawn);
    const result = await transport(new AbortController().signal);
    expect(result.pages).toHaveLength(1);
    expect(methods).toEqual(["initialize", "initialized", "account/read", "model/list"]);
    expect(child.kill).toHaveBeenCalledWith("SIGKILL");
    expect(child.stdout.destroyed).toBe(true);
    expect(child.stderr.destroyed).toBe(true);
  });
  it("defaults to platform access and keeps direct adapters explicitly selectable", () => {
    expect(createProviders(defaults()).map((provider) => provider.id)).toEqual(["codex"]);
    expect(
      createProviders(defaults(), { platform: "direct" }).map((provider) => provider.id),
    ).toContain("openai");
  });
  it("preserves execution selectors and effort options without credentials or false callability", async () => {
    const transport = vi.fn(async () => catalog());
    const provider = new CodexProvider(false, transport);
    const models = await provider.discover();
    expect(models[0]).toMatchObject({
      modelId: "gpt-6.1-sol",
      displayName: "GPT-6.1-Sol",
      availability: "catalog_only",
      harness: "codex-harness",
      metadata: { authentication: "chatgpt", reasoningEfforts: ["low", "ultra"] },
    });
    expect(JSON.stringify(models)).not.toContain("must-not-persist");
    await expect(provider.probe(models[0]!, new AbortController().signal)).rejects.toMatchObject({
      data: { code: "ModelCatalogOnly" },
    });
    expect(transport).toHaveBeenCalledTimes(1);
  });
  it("makes no platform request offline", async () => {
    const transport = vi.fn(async () => catalog());
    await expect(new CodexProvider(true, transport).discover()).rejects.toMatchObject({
      data: { code: "NetworkDisabled" },
    });
    expect(transport).not.toHaveBeenCalled();
  });
  it("respects local-only settings changes after construction", async () => {
    const config = { offline: false };
    const transport = vi.fn(async () => catalog());
    const provider = new CodexProvider(config, transport);
    config.offline = true;
    await expect(provider.discover()).rejects.toMatchObject({ data: { code: "NetworkDisabled" } });
    expect(transport).not.toHaveBeenCalled();
    config.offline = false;
    expect(await provider.discover()).toHaveLength(1);
  });
  it("rejects unsigned-in and malformed catalogs", async () => {
    await expect(
      new CodexProvider(false, async () => ({ account: { account: null }, pages: [] })).discover(),
    ).rejects.toMatchObject({ data: { code: "AuthenticationRequired" } });
    await expect(
      new CodexProvider(false, async () => ({
        ...catalog(),
        pages: [{ data: [{ ...model, model: 7 }], nextCursor: null }],
      })).discover(),
    ).rejects.toMatchObject({ data: { code: "MalformedResponse" } });
  });
});
