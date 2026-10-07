import { verify } from "node:crypto";
import { mkdir, readdir, rename, writeFile, rm, open, type FileHandle } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Config, Generation, Registry, RegistryManifest } from "../domain/contracts.js";
import { HelmError } from "../domain/errors.js";
import { generationSchema, manifestSchema } from "../domain/schemas.js";
import { digest, objectDigest } from "../domain/util.js";

const fail = (message: string): never => {
  throw new HelmError("RegistryVerificationFailed", message);
};
const PACK_LIMIT = 4 * 1024 * 1024;
async function boundedFile(path: string, limit: number): Promise<Buffer> {
  const file = await open(path, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > limit) return fail("Registry file exceeds size limit.");
    // One extra byte detects growth without allocating according to untrusted file contents.
    const buffer = Buffer.alloc(info.size + 1);
    let length = 0;
    while (length < buffer.byteLength) {
      const result = await file.read(buffer, length, buffer.byteLength - length, null);
      if (result.bytesRead === 0) break;
      length += result.bytesRead;
    }
    if (length > info.size) return fail("Registry file changed during verification.");
    return buffer.subarray(0, length);
  } finally {
    await file.close();
  }
}
export function verifyGeneration(value: unknown): Generation {
  const parsed = generationSchema.safeParse(value);
  if (!parsed.success) return fail("Invalid benchmark generation schema.");
  const generation = parsed.data;
  const { digest: expected, ...body } = generation;
  if (objectDigest(body) !== expected) return fail("Benchmark generation digest mismatch.");
  if (new Set(generation.tasks.map((task) => task.id)).size !== generation.tasks.length)
    return fail("Duplicate benchmark task identity.");
  if (new Set(generation.tasks.map((task) => task.prompt)).size !== generation.tasks.length)
    return fail("Duplicate benchmark prompts.");
  if (generation.tasks.some((task) => task.category !== generation.suite))
    return fail("Task category differs from generation suite.");
  return generation;
}
export async function readGeneration(path: string): Promise<Generation> {
  const bytes = await boundedFile(path, PACK_LIMIT);
  if (bytes.byteLength > PACK_LIMIT) return fail("Benchmark pack exceeds size limit.");
  try {
    return verifyGeneration(JSON.parse(bytes.toString("utf8")));
  } catch (error) {
    if (error instanceof HelmError) throw error;
    return fail("Unreadable benchmark pack.");
  }
}
type State = { release: number; active: Record<string, string> };
export class LocalRegistry implements Registry {
  private readonly cache: string;
  constructor(
    private readonly config: Config,
    private readonly bundledDir = fileURLToPath(new URL("../../benchmark-packs/", import.meta.url)),
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.cache = join(config.dataDir, "registry");
  }
  private async state(): Promise<State> {
    try {
      const value: unknown = JSON.parse(
        (await boundedFile(join(this.cache, "state.json"), 65536)).toString("utf8"),
      );
      if (!value || typeof value !== "object") return fail("Invalid registry state.");
      const s = value as State;
      if (
        !Number.isSafeInteger(s.release) ||
        s.release < 0 ||
        !s.active ||
        typeof s.active !== "object" ||
        Object.values(s.active).some(
          (id) => typeof id !== "string" || !/^[a-z0-9][a-z0-9._-]{0,100}$/.test(id),
        )
      )
        return fail("Invalid registry state.");
      return s;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { release: 0, active: {} };
      throw error;
    }
  }
  private async all(): Promise<Generation[]> {
    const files: string[] = [];
    for (const directory of [this.bundledDir, join(this.cache, "generations")]) {
      try {
        for (const name of await readdir(directory))
          if (name.endsWith(".json")) files.push(join(directory, name));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
    }
    const byId = new Map<string, Generation>();
    for (const file of files) {
      const generation = await readGeneration(file);
      if (file.startsWith(join(this.cache, "generations"))) {
        try {
          const proof = JSON.parse(
            (
              await boundedFile(join(this.cache, "proofs", `${generation.id}.json`), 131072)
            ).toString("utf8"),
          ) as { manifest: string; signature: string };
          const manifest = this.authenticate(
            Buffer.from(proof.manifest, "base64"),
            proof.signature,
          );
          const pack = manifest.packs.find((p) => p.id === generation.id);
          const raw = await boundedFile(file, PACK_LIMIT);
          if (!pack || raw.byteLength !== pack.bytes || digest(raw) !== pack.sha256)
            return fail("Cached pack differs from its signed manifest.");
        } catch {
          return fail("Cached pack has no valid signed provenance.");
        }
      }
      const existing = byId.get(generation.id);
      if (existing && existing.digest !== generation.digest)
        return fail("Immutable generation identity collision.");
      byId.set(generation.id, generation);
    }
    return [...byId.values()];
  }
  async list(): Promise<Generation[]> {
    const all = await this.all();
    const state = await this.state();
    const selected = new Map<string, Generation>();
    // Uncommitted cache files from an interrupted installation never become active.
    const bundledIds = new Set(
      (await readdir(this.bundledDir))
        .filter((name) => name.endsWith(".json"))
        .map((name) => name.slice(0, -5)),
    );
    for (const generation of all)
      if (
        bundledIds.has(generation.id) &&
        (!selected.has(generation.suite) ||
          generation.version > (selected.get(generation.suite)?.version ?? -1))
      )
        selected.set(generation.suite, generation);
    for (const [suite, id] of Object.entries(state.active)) {
      const generation = all.find((g) => g.id === id && g.suite === suite);
      if (!generation) return fail("Active generation is missing from the verified cache.");
      selected.set(suite, generation);
    }
    return [...selected.values()].sort((a, b) => a.suite.localeCompare(b.suite));
  }
  async resolve(suites: string[], generationIds?: string[]): Promise<Generation[]> {
    const candidates = generationIds
      ? (await this.all()).filter((g) => generationIds.includes(g.id))
      : await this.list();
    if (generationIds && candidates.length !== new Set(generationIds).size)
      throw new HelmError("InvalidInput", "Requested generation is unavailable.");
    const result = suites.map((suite) => {
      const matches = candidates.filter((g) => g.suite === suite);
      if (matches.length !== 1)
        throw new HelmError("InvalidInput", "Select exactly one available generation per suite.");
      return matches[0]!;
    });
    return result;
  }
  private async bytes(url: URL, limit: number, signal?: AbortSignal): Promise<Uint8Array> {
    const combined = signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000);
    if (signal?.aborted) throw new HelmError("Cancelled", "Registry operation cancelled.");
    const response = await this.fetcher(url, { signal: combined, redirect: "error" });
    if (!response.ok || !response.body) return fail("Registry download failed.");
    if (Number(response.headers.get("content-length")) > limit)
      return fail("Registry response exceeds size limit.");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        if (signal?.aborted) throw new HelmError("Cancelled", "Registry operation cancelled.");
        const item = await reader.read();
        if (item.done) break;
        length += item.value.byteLength;
        if (length > limit) return fail("Registry response exceeds size limit.");
        chunks.push(item.value);
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    return Buffer.concat(chunks, length);
  }
  private authenticate(raw: Uint8Array, encoded: string): RegistryManifest {
    let parsed: RegistryManifest;
    try {
      parsed = manifestSchema.parse(JSON.parse(Buffer.from(raw).toString("utf8")));
    } catch {
      return fail("Invalid registry manifest.");
    }
    const key = this.config.registryKeys[parsed.keyId];
    try {
      if (
        !key ||
        !/^[A-Za-z0-9+/]{86}==$/.test(encoded) ||
        !verify(null, raw, key, Buffer.from(encoded, "base64"))
      )
        return fail("Registry signature is not trusted.");
    } catch {
      return fail("Registry signature is not trusted.");
    }
    if (
      new Set(parsed.packs.map((pack) => pack.id)).size !== parsed.packs.length ||
      new Set(parsed.packs.map((pack) => pack.path)).size !== parsed.packs.length
    )
      return fail("Duplicate manifest pack identity.");
    return parsed;
  }
  private async manifest(
    signal?: AbortSignal,
  ): Promise<{ value: RegistryManifest; raw: Uint8Array; signature: string } | null> {
    if (!this.config.registryUrl) return null;
    if (this.config.offline)
      throw new HelmError("NetworkDisabled", "Registry networking is disabled.");
    const base = new URL(
      this.config.registryUrl.endsWith("/")
        ? this.config.registryUrl
        : `${this.config.registryUrl}/`,
    );
    if (
      base.username ||
      base.password ||
      base.search ||
      base.hash ||
      !["https:", "http:"].includes(base.protocol)
    )
      return fail("Invalid registry endpoint.");
    if (base.protocol === "http:" && !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))
      return fail("Remote registries require HTTPS.");
    const raw = await this.bytes(new URL("manifest.json", base), 65536, signal);
    const signature = await this.bytes(new URL("manifest.sig", base), 1024, signal);
    const encoded = Buffer.from(signature).toString("utf8").trim();
    return { value: this.authenticate(raw, encoded), raw, signature: encoded };
  }
  async check(
    signal?: AbortSignal,
  ): Promise<{ configured: boolean; available: boolean; release: number | null }> {
    if (!this.config.registryUrl) return { configured: false, available: false, release: null };
    if (this.config.offline) return { configured: true, available: false, release: null };
    const manifest = (await this.manifest(signal))?.value;
    const state = await this.state();
    if (manifest && manifest.release < state.release)
      return fail("Registry release downgrade rejected.");
    return {
      configured: true,
      available: !!manifest && manifest.release > state.release,
      release: manifest?.release ?? null,
    };
  }
  private async locked<T>(operation: () => Promise<T>): Promise<T> {
    await mkdir(this.cache, { recursive: true });
    let handle: FileHandle;
    try {
      handle = await open(join(this.cache, "write.lock"), "wx");
    } catch {
      return fail("Registry writer is busy; retry after the active update finishes.");
    }
    try {
      return await operation();
    } finally {
      await handle.close();
      await rm(join(this.cache, "write.lock"), { force: true });
    }
  }
  private async saveState(state: State): Promise<void> {
    const path = join(this.cache, `state-${crypto.randomUUID()}.tmp`);
    try {
      await writeFile(path, JSON.stringify(state), { flag: "wx" });
      await rename(path, join(this.cache, "state.json"));
    } finally {
      await rm(path, { force: true });
    }
  }
  async apply(signal?: AbortSignal): Promise<{ installed: boolean; release: number | null }> {
    if (!this.config.registryUrl) return { installed: false, release: null };
    const verified = await this.manifest(signal);
    if (!verified) return { installed: false, release: null };
    const manifest = verified.value;
    return this.locked(async () => {
      const state = await this.state();
      if (manifest.release < state.release) return fail("Registry release downgrade rejected.");
      if (manifest.release === state.release) return { installed: false, release: state.release };
      const existing = await this.all();
      const base = new URL(
        this.config.registryUrl!.endsWith("/")
          ? this.config.registryUrl!
          : `${this.config.registryUrl}/`,
      );
      const downloads: Generation[] = [];
      const rawPacks = new Map<string, Uint8Array>();
      for (const pack of manifest.packs) {
        const raw = await this.bytes(new URL(pack.path, base), pack.bytes, signal);
        if (raw.byteLength !== pack.bytes || digest(raw) !== pack.sha256)
          return fail("Registry pack checksum or size mismatch.");
        let generation: Generation;
        try {
          generation = verifyGeneration(JSON.parse(Buffer.from(raw).toString("utf8")));
        } catch {
          return fail("Invalid registry generation.");
        }
        if (generation.id !== pack.id) return fail("Manifest pack identity mismatch.");
        const old = existing.find((g) => g.id === generation.id);
        if (old && old.digest !== generation.digest)
          return fail("Immutable generation identity collision.");
        for (const task of generation.tasks) {
          const prior = existing
            .flatMap((g) => g.tasks)
            .find((t) => t.id === task.id && t.version === task.version);
          if (prior && objectDigest(prior) !== objectDigest(task))
            return fail("Immutable task version collision.");
        }
        const current = existing
          .filter((g) => g.suite === generation.suite)
          .sort((a, b) => b.version - a.version)[0];
        if (current && generation.version < current.version)
          return fail("Generation downgrade rejected.");
        if (downloads.some((g) => g.suite === generation.suite))
          return fail("Multiple generations per suite in a release.");
        downloads.push(generation);
        rawPacks.set(generation.id, raw);
      }
      const directory = join(this.cache, "generations");
      await mkdir(directory, { recursive: true });
      await mkdir(join(this.cache, "proofs"), { recursive: true });
      // Files are immutable; the atomic active pointer is the install commit point.
      for (const generation of downloads) {
        if (signal?.aborted) throw new HelmError("Cancelled", "Registry operation cancelled.");
        const target = join(directory, `${generation.id}.json`);
        const proof = join(this.cache, "proofs", `${generation.id}.json`);
        const staged = join(directory, `${generation.id}-${crypto.randomUUID()}.tmp`);
        try {
          try {
            const old = await readGeneration(target);
            if (old.digest !== generation.digest) return fail("Immutable cache collision.");
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
            await writeFile(staged, rawPacks.get(generation.id)!, { flag: "wx" });
            await writeFile(
              proof,
              JSON.stringify({
                manifest: Buffer.from(verified.raw).toString("base64"),
                signature: verified.signature,
              }),
            );
            await rename(staged, target);
          }
        } finally {
          await rm(staged, { force: true });
        }
        state.active[generation.suite] = generation.id;
      }
      state.release = manifest.release;
      if (signal?.aborted) throw new HelmError("Cancelled", "Registry operation cancelled.");
      await this.saveState(state);
      return { installed: true, release: manifest.release };
    });
  }
  async rollback(generationId: string): Promise<void> {
    await this.locked(async () => {
      const generation = (await this.all()).find((g) => g.id === generationId);
      if (!generation) throw new HelmError("InvalidInput", "Rollback generation is unavailable.");
      const state = await this.state();
      state.active[generation.suite] = generation.id;
      await this.saveState(state);
    });
  }
}
