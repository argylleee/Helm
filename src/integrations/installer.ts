import { mkdir, readFile, writeFile, rename, unlink, realpath, lstat } from "node:fs/promises";
import { dirname, join, resolve, relative, isAbsolute } from "node:path";
import { randomUUID } from "node:crypto";
import { HelmError } from "../domain/errors.js";
import { digest } from "../domain/util.js";
const paths = {
  claude: ".claude/skills/helm/SKILL.md",
  codex: ".agents/skills/helm/SKILL.md",
  opencode: ".opencode/commands/helm.md",
} as const;
export type Host = keyof typeof paths;
type Ownership = Record<string, { digest: string; backup: string | null }>;
export async function integrationAction(
  host: Host,
  action: "install" | "uninstall",
  root: string,
  templates: string,
  options: { dryRun?: boolean; yes?: boolean; replace?: boolean } = {},
) {
  if (!(host in paths))
    throw new HelmError("InvalidInput", "Unknown host. Choose claude, codex or opencode.");
  const project = await realpath(resolve(root));
  const target = join(project, paths[host]);
  // Reject symlink ancestors, including existing project host directories.
  let parent = dirname(target);
  while (parent !== project) {
    try {
      if ((await lstat(parent)).isSymbolicLink())
        throw new HelmError("InvalidInput", "Integration destination contains a symlink.");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    parent = dirname(parent);
    if (isAbsolute(relative(project, parent)) || relative(project, parent).startsWith(".."))
      throw new HelmError("InvalidInput", "Integration path escapes project.");
  }
  try {
    if ((await lstat(target)).isSymbolicLink())
      throw new HelmError("InvalidInput", "Integration destination is a symlink.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const ownershipPath = join(project, ".helm-integrations.json");
  let owned: Ownership = {};
  try {
    owned = JSON.parse(await readFile(ownershipPath, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT")
      throw new HelmError("InvalidInput", "Integration ownership record is invalid.");
  }
  let current: string | null = null;
  try {
    current = await readFile(target, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const source =
    action === "install" ? await readFile(join(templates, host, paths[host]), "utf8") : null;
  const state =
    action === "install" && current === source
      ? "unchanged"
      : current === null && action === "uninstall"
        ? "absent"
        : action;
  const preview = {
    host,
    scope: "project",
    target,
    state,
    dryRun: Boolean(options.dryRun),
    before: current,
    after: source,
  };
  if (options.dryRun || state === "unchanged" || state === "absent") return preview;
  if (!options.yes)
    throw new HelmError(
      "InvalidInput",
      "Review --dry-run first, then use --yes to authorize the displayed project file change.",
    );
  const existingOwnership = owned[paths[host]];
  if (action === "uninstall") {
    if (!existingOwnership || digest(current!) !== existingOwnership.digest)
      throw new HelmError("InvalidInput", "Refusing to remove an unowned or edited integration.");
    await unlink(target);
    delete owned[paths[host]];
  } else {
    if (
      current !== null &&
      (!existingOwnership || digest(current) !== existingOwnership.digest) &&
      !options.replace
    )
      throw new HelmError(
        "InvalidInput",
        "Existing unowned or edited file. Use --dry-run, then --replace --yes for a backed-up replacement.",
      );
    await mkdir(dirname(target), { recursive: true });
    let backup: string | null = null;
    if (current !== null) {
      backup = `${target}.backup-${randomUUID()}`;
      await writeFile(backup, current, { flag: "wx", mode: 0o600 });
    }
    const temp = `${target}.${randomUUID()}.tmp`;
    await writeFile(temp, source!, { flag: "wx", mode: 0o600 });
    await rename(temp, target);
    owned[paths[host]] = { digest: digest(source!), backup };
  }
  const tempOwnership = `${ownershipPath}.${randomUUID()}.tmp`;
  await writeFile(tempOwnership, `${JSON.stringify(owned, null, 2)}\n`, {
    flag: "wx",
    mode: 0o600,
  });
  await rename(tempOwnership, ownershipPath);
  return { ...preview, before: undefined, after: undefined };
}
export function listIntegrations() {
  return Object.entries(paths).map(([host, path]) => ({
    host,
    path,
    scope: "project",
    trigger: host === "codex" ? "$helm" : "/helm",
    status: "template; live host integration unverified",
  }));
}
