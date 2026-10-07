import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { generateKeyPairSync } from "node:crypto";
import { resolve, join } from "node:path";
import { expect, it } from "vitest";
import { loadConfig, saveConfig } from "../../src/config/config.js";
it("accepts environment references and public trust keys, rejects embedded credentials", async () => {
  await mkdir("tmp/config", { recursive: true });
  const dataDir = await mkdtemp(resolve("tmp/config/fixture-"));
  const config = await loadConfig({ dataDir });
  expect(config.openaiKeyEnv).toBe("OPENAI_API_KEY");
  await expect(
    loadConfig({ ...config, ollamaUrl: "http://secret:password@localhost:11434" }),
  ).rejects.toThrow("validation");
  await expect(loadConfig({ ...config, openaiKeyEnv: "sk-secret-value" })).rejects.toThrow(
    "validation",
  );
  const keys = generateKeyPairSync("ed25519");
  const publicKey = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
  await expect(loadConfig({ ...config, registryKeys: { test: publicKey } })).resolves.toMatchObject(
    { registryKeys: { test: publicKey } },
  );
  const privateKey = keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  await expect(loadConfig({ ...config, registryKeys: { test: privateKey } })).rejects.toThrow(
    "validation",
  );
  await saveConfig(config);
  expect((await loadConfig({ dataDir })).retainResponses).toBe(false);
  await writeFile(join(dataDir, "config.json"), "{bad json}");
  await expect(loadConfig({ dataDir })).rejects.toThrow("invalid JSON");
});
