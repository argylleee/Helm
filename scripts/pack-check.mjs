import { npmCommand } from "./process.mjs";
const result = npmCommand(["pack", "--dry-run", "--json", "--ignore-scripts"]);
if (result.status !== 0) throw new Error(result.stderr || "npm pack failed");
const metadata = JSON.parse(result.stdout)[0];
const files = metadata.files.map((file) => file.path);
for (const file of [
  "dist/bin.js",
  "dist/storage/worker.js",
  "schemas/report-v1.json",
  "benchmark-packs/coding-2026.10.0.json",
  "integrations/templates/codex/.agents/skills/helm/SKILL.md",
  "LICENSE",
])
  if (!files.includes(file)) throw new Error(`Missing package asset: ${file}`);
if (
  files.some((file) =>
    /(^|\/)(tests|tmp|\.env|\.git|node_modules)(\/|$)|\.db(?:-|$)|\.log$/.test(file),
  )
)
  throw new Error("Private/test assets included in tarball");
console.log(
  `Package allowlist verified: ${files.length} files, ${metadata.unpackedSize} unpacked bytes.`,
);
