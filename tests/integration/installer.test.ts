import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { integrationAction } from "../../src/integrations/installer.js";
it("previews without mutation, installs idempotently, preserves edited files and backs up replacement", async () => {
  const root = await mkdtemp(join(tmpdir(), "helm-installer-"));
  const templates = resolve("integrations/templates");
  const preview = await integrationAction("opencode", "install", root, templates, { dryRun: true });
  expect(preview.after).toContain("headless");
  await expect(readFile(preview.target)).rejects.toThrow();
  await integrationAction("opencode", "install", root, templates, { yes: true });
  expect(
    (await integrationAction("opencode", "install", root, templates, { yes: true })).state,
  ).toBe("unchanged");
  await writeFile(preview.target, "user work");
  await expect(
    integrationAction("opencode", "uninstall", root, templates, { yes: true }),
  ).rejects.toThrow("unowned or edited");
  await expect(
    integrationAction("opencode", "install", root, templates, { yes: true }),
  ).rejects.toThrow("unowned or edited");
  await integrationAction("opencode", "install", root, templates, { yes: true, replace: true });
  const ownership = JSON.parse(await readFile(join(root, ".helm-integrations.json"), "utf8"));
  expect(await readFile(ownership[".opencode/commands/helm.md"].backup, "utf8")).toBe("user work");
  await integrationAction("opencode", "uninstall", root, templates, { yes: true });
  await expect(readFile(preview.target)).rejects.toThrow();
});
