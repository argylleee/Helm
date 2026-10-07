import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { Config, Generation } from "../../../src/domain/contracts.js";
import { digest, objectDigest } from "../../../src/domain/util.js";
import { LocalRegistry, readGeneration, verifyGeneration } from "../../../src/registry/index.js";

const directories: string[] = [];
const bundled = join(process.cwd(), "benchmark-packs");
const keys = generateKeyPairSync("ed25519");
async function setup() {
  const dataDir = await mkdtemp(join(process.cwd(), "tests", "integration", "registry", ".tmp-"));
  directories.push(dataDir);
  const config: Config = {
    schemaVersion: "1.0",
    dataDir,
    offline: false,
    retainResponses: false,
    reducedMotion: true,
    updateIntervalHours: 24,
    autoUpdate: true,
    ollamaUrl: "http://127.0.0.1:11434",
    lmstudioUrl: "http://127.0.0.1:1234",
    lmstudioKeyEnv: "LM_KEY",
    openaiKeyEnv: "OPENAI_API_KEY",
    anthropicKeyEnv: "ANTHROPIC_API_KEY",
    registryUrl: "https://registry.example/",
    registryKeys: { test: keys.publicKey.export({ type: "spki", format: "pem" }).toString() },
  };
  return config;
}
function generationFrom(source: Generation, changes: Partial<Generation> = {}): Generation {
  const { digest: _, ...body } = {
    ...source,
    id: `${source.suite}-2026.11.0`,
    version: 2,
    ...changes,
  };
  return { ...body, digest: objectDigest(body) };
}
function server(
  generations: Generation[],
  release = 1,
  mutate?: (manifest: Record<string, unknown>) => void,
) {
  const packs = generations.map((g) => {
    const raw = JSON.stringify(g);
    return { id: g.id, path: `${g.id}.json`, sha256: digest(raw), bytes: Buffer.byteLength(raw) };
  });
  const manifest: Record<string, unknown> = {
    schemaVersion: "1.0",
    release,
    keyId: "test",
    createdAt: "2026-10-07T00:00:00Z",
    packs,
  };
  mutate?.(manifest);
  const raw = JSON.stringify(manifest);
  const signature = sign(null, Buffer.from(raw), keys.privateKey).toString("base64");
  const requests: string[] = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname.slice(1);
    requests.push(path);
    expect(init?.redirect).toBe("error");
    if (path === "manifest.json") return new Response(raw);
    if (path === "manifest.sig") return new Response(signature);
    const pack = generations.find((g) => path === `${g.id}.json`);
    return pack ? new Response(JSON.stringify(pack)) : new Response("missing", { status: 404 });
  }) as typeof fetch;
  return { fetcher, requests };
}
afterEach(async () => {
  for (const path of directories.splice(0)) await rm(path, { recursive: true, force: true });
});
describe("curated packs", () => {
  it("has four valid generations with 24 anchors and 8 distinct dynamic tasks each", async () => {
    const registry = new LocalRegistry(await setup(), bundled);
    const generations = await registry.list();
    expect(generations).toHaveLength(4);
    for (const g of generations) {
      expect(g.tasks).toHaveLength(32);
      expect(g.tasks.filter((t) => t.role === "anchor")).toHaveLength(24);
      expect(g.tasks.filter((t) => t.role === "dynamic")).toHaveLength(8);
      expect(new Set(g.tasks.map((t) => t.prompt)).size).toBe(32);
      expect(
        g.tasks.every(
          (t) => t.provenance.license === "CC0-1.0" && t.provenance.reference.length > 0,
        ),
      ).toBe(true);
    }
  });
  it("rejects digest, category and duplicate identity corruption", async () => {
    const g = await readGeneration(join(bundled, "coding-2026.10.0.json"));
    expect(() => verifyGeneration({ ...g, digest: "0".repeat(64) })).toThrow("digest mismatch");
    expect(() => verifyGeneration(generationFrom(g, { tasks: [...g.tasks, g.tasks[0]!] }))).toThrow(
      "Duplicate",
    );
    expect(() => verifyGeneration(generationFrom(g, { suite: "reasoning" }))).toThrow("category");
  });
});
describe("signed registry", () => {
  it("refuses oversized local packs before parsing and never activates aborted updates", async () => {
    const config = await setup();
    const oversized = join(config.dataDir, "oversized.json");
    await writeFile(oversized, "x".repeat(4 * 1024 * 1024 + 1));
    await expect(readGeneration(oversized)).rejects.toThrow("size limit");
    const old = await readGeneration(join(bundled, "coding-2026.10.0.json"));
    const pack = generationFrom(old);
    const remote = server([pack]);
    const controller = new AbortController();
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      const response = await remote.fetcher(input, init);
      if (String(input).endsWith(`${pack.id}.json`)) controller.abort();
      return response;
    }) as typeof fetch;
    const registry = new LocalRegistry(config, bundled, fetcher);
    await expect(registry.apply(controller.signal)).rejects.toThrow("cancelled");
    expect((await registry.resolve(["coding"]))[0]?.id).toBe(old.id);
    expect((await new LocalRegistry(config, bundled, remote.fetcher).apply()).installed).toBe(true);
  });
  it("installs authenticated releases, pins old snapshots and rolls back without deleting history", async () => {
    const config = await setup();
    const old = await readGeneration(join(bundled, "coding-2026.10.0.json"));
    const current = generationFrom(old);
    const remote = server([current]);
    const registry = new LocalRegistry(config, bundled, remote.fetcher);
    expect(await registry.check()).toEqual({ configured: true, available: true, release: 1 });
    expect(await registry.apply()).toEqual({ installed: true, release: 1 });
    expect((await registry.resolve(["coding"]))[0]?.id).toBe(current.id);
    expect((await registry.resolve(["coding"], [old.id]))[0]?.id).toBe(old.id);
    await registry.rollback(old.id);
    expect((await registry.resolve(["coding"]))[0]?.id).toBe(old.id);
    expect((await registry.resolve(["coding"], [current.id]))[0]?.id).toBe(current.id);
    expect(await registry.apply()).toEqual({ installed: false, release: 1 });
  });
  it("never fetches in offline or unconfigured operation", async () => {
    const config = await setup();
    let calls = 0;
    const fetcher = (async () => {
      calls++;
      throw new Error("forbidden");
    }) as typeof fetch;
    const registry = new LocalRegistry({ ...config, offline: true }, bundled, fetcher);
    expect((await registry.list()).length).toBe(4);
    expect(await registry.check()).toEqual({ configured: true, available: false, release: null });
    await expect(registry.apply()).rejects.toThrow("disabled");
    const unconfigured = new LocalRegistry({ ...config, registryUrl: null }, bundled, fetcher);
    expect(await unconfigured.apply()).toEqual({ installed: false, release: null });
    expect(calls).toBe(0);
  });
  it("rejects an untrusted signing key before downloading packs", async () => {
    const config = await setup();
    const pack = generationFrom(await readGeneration(join(bundled, "coding-2026.10.0.json")));
    const remote = server([pack]);
    await expect(
      new LocalRegistry({ ...config, registryKeys: {} }, bundled, remote.fetcher).apply(),
    ).rejects.toThrow("not trusted");
    expect(remote.requests).toEqual(["manifest.json", "manifest.sig"]);
  });
  it("rejects modified signed manifest bytes", async () => {
    const config = await setup();
    const remote = server([]);
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
      const response = await remote.fetcher(input, init);
      if (String(input).endsWith("manifest.json"))
        return new Response((await response.text()).replace('"release":1', '"release":2'));
      return response;
    }) as typeof fetch;
    await expect(new LocalRegistry(config, bundled, fetcher).apply()).rejects.toThrow();
  });
  it("rejects traversal and remote plaintext endpoints", async () => {
    const config = await setup();
    const pack = generationFrom(await readGeneration(join(bundled, "coding-2026.10.0.json")));
    const remote = server([pack], 1, (manifest) => {
      (manifest.packs as Array<{ path: string }>)[0]!.path = "../evil.json";
    });
    await expect(new LocalRegistry(config, bundled, remote.fetcher).apply()).rejects.toThrow(
      "Invalid registry manifest",
    );
    await expect(
      new LocalRegistry(
        { ...config, registryUrl: "http://registry.example" },
        bundled,
        remote.fetcher,
      ).apply(),
    ).rejects.toThrow("HTTPS");
  });
  it("rejects checksum mismatch before activating an install", async () => {
    const config = await setup();
    const pack = generationFrom(await readGeneration(join(bundled, "coding-2026.10.0.json")));
    const remote = server([pack], 1, (manifest) => {
      (manifest.packs as Array<{ sha256: string }>)[0]!.sha256 = "0".repeat(64);
    });
    const registry = new LocalRegistry(config, bundled, remote.fetcher);
    await expect(registry.apply()).rejects.toThrow("checksum");
    expect((await registry.resolve(["coding"]))[0]?.version).toBe(1);
  });
  it("rejects release downgrade and conflicting immutable generation", async () => {
    const config = await setup();
    const old = await readGeneration(join(bundled, "coding-2026.10.0.json"));
    await new LocalRegistry(config, bundled, server([generationFrom(old)], 2).fetcher).apply();
    await expect(
      new LocalRegistry(config, bundled, server([generationFrom(old)], 1).fetcher).apply(),
    ).rejects.toThrow("downgrade");
    const collision = generationFrom(old, { id: old.id, version: 1, createdAt: "2026-11-01" });
    await expect(
      new LocalRegistry(config, bundled, server([collision], 3).fetcher).apply(),
    ).rejects.toThrow("collision");
  });
  it("rejects changing a task while retaining its ID and version", async () => {
    const config = await setup();
    const old = await readGeneration(join(bundled, "coding-2026.10.0.json"));
    const tasks = old.tasks.map((task, i) =>
      i === 0 ? { ...task, prompt: "Different question" } : task,
    );
    await expect(
      new LocalRegistry(config, bundled, server([generationFrom(old, { tasks })]).fetcher).apply(),
    ).rejects.toThrow("task version collision");
  });
  it("authenticates cached packs even when corruption recalculates the generation digest", async () => {
    const config = await setup();
    const pack = generationFrom(await readGeneration(join(bundled, "coding-2026.10.0.json")));
    const registry = new LocalRegistry(config, bundled, server([pack]).fetcher);
    await registry.apply();
    await writeFile(
      join(config.dataDir, "registry", "generations", `${pack.id}.json`),
      JSON.stringify(generationFrom(pack, { createdAt: "tampered" })),
    );
    await expect(registry.list()).rejects.toThrow("signed provenance");
  });
  it("rejects oversized downloads and concurrent writers", async () => {
    const config = await setup();
    const pack = generationFrom(await readGeneration(join(bundled, "coding-2026.10.0.json")));
    const remote = server([pack]);
    const fetcher = (async (input: string | URL | Request, init?: RequestInit) =>
      String(input).endsWith(`${pack.id}.json`)
        ? new Response("x".repeat(4 * 1024 * 1024 + 1))
        : remote.fetcher(input, init)) as typeof fetch;
    await expect(new LocalRegistry(config, bundled, fetcher).apply()).rejects.toThrow("size limit");
    await mkdir(join(config.dataDir, "registry"), { recursive: true });
    await writeFile(join(config.dataDir, "registry", "write.lock"), "");
    await expect(new LocalRegistry(config, bundled, remote.fetcher).apply()).rejects.toThrow(
      "busy",
    );
  });
  it("does not silently resolve missing or ambiguous generations", async () => {
    const registry = new LocalRegistry(await setup(), bundled);
    await expect(registry.resolve(["coding"], ["absent"])).rejects.toThrow("unavailable");
    await expect(registry.resolve(["unsupported"])).rejects.toThrow("exactly one");
  });
});
