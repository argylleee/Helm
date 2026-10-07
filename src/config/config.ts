import { homedir } from "node:os";
import { createPublicKey } from "node:crypto";
import { join } from "node:path";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import type { Config } from "../domain/contracts.js";
import { configSchema } from "../domain/schemas.js";
import { HelmError } from "../domain/errors.js";

export function defaultDataDir(): string {
  return (
    process.env.HELM_DATA_DIR ??
    (process.platform === "win32"
      ? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Helm")
      : process.platform === "darwin"
        ? join(homedir(), "Library", "Application Support", "Helm")
        : join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"), "helm"))
  );
}
export function defaults(dataDir = defaultDataDir()): Config {
  return {
    schemaVersion: "1.0",
    dataDir,
    offline: false,
    retainResponses: false,
    reducedMotion: false,
    updateIntervalHours: 24,
    autoUpdate: true,
    ollamaUrl: "http://127.0.0.1:11434",
    lmstudioUrl: "http://127.0.0.1:1234",
    lmstudioKeyEnv: "LM_API_TOKEN",
    openaiKeyEnv: "OPENAI_API_KEY",
    anthropicKeyEnv: "ANTHROPIC_API_KEY",
    registryUrl: null,
    registryKeys: {},
  };
}
export async function loadConfig(overrides: Partial<Config> = {}): Promise<Config> {
  const dataDir = overrides.dataDir ?? defaultDataDir();
  let stored: Partial<Config> = {};
  try {
    stored = JSON.parse(await readFile(join(dataDir, "config.json"), "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      throw new HelmError("InvalidInput", "Settings are unreadable or invalid JSON.");
  }
  try {
    const result = configSchema.parse({ ...defaults(dataDir), ...stored, ...overrides, dataDir });
    for (const endpoint of [result.ollamaUrl, result.lmstudioUrl, result.registryUrl].filter(
      Boolean,
    )) {
      const url = new URL(endpoint!);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        !["http:", "https:"].includes(url.protocol)
      )
        throw new Error("Unsafe endpoint");
    }
    for (const key of [result.lmstudioKeyEnv, result.openaiKeyEnv, result.anthropicKeyEnv])
      if (!/^[A-Z_][A-Z0-9_]*$/.test(key)) throw new Error("Invalid key reference");
    for (const key of Object.values(result.registryKeys)) {
      if (
        !key.startsWith("-----BEGIN PUBLIC KEY-----") ||
        key.includes("PRIVATE KEY") ||
        createPublicKey(key).asymmetricKeyType !== "ed25519"
      )
        throw new Error("Registry trust requires Ed25519 public keys only");
    }
    return result;
  } catch {
    throw new HelmError("InvalidInput", "Settings fail schema or endpoint validation.");
  }
}
export async function saveConfig(config: Config): Promise<void> {
  const validated = configSchema.parse(config);
  await mkdir(validated.dataDir, { recursive: true });
  const temp = join(validated.dataDir, `config.${process.pid}.tmp`);
  await writeFile(temp, `${JSON.stringify(validated, null, 2)}\n`, { mode: 0o600 });
  await rename(temp, join(validated.dataDir, "config.json"));
}
