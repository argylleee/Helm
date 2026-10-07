# Official documentation checked for this revision (2026-10-07)

These are **design research references**, not proof of implementation or guaranteed API stability. Verify versions during Plan Mode and before release.

1. Anthropic Claude Code skills: https://code.claude.com/docs/en/skills — project `.claude/skills/<name>/SKILL.md`, `/name` skill invocation, frontmatter controls.
2. Claude Code `/btw`: https://code.claude.com/docs/en/interactive-mode — built-in side-question overlay, not general-purpose skill UI extension.
3. OpenCode custom commands: https://docs.opencode.ai/docs/commands — `.opencode/commands/<name>.md` for `/name`.
4. OpenCode skills: https://docs.opencode.ai/docs/skills/ — skill discovery and overlap across `.agents/`/`.claude/`.
5. Codex/ChatGPT skills: https://learn.chatgpt.com/docs/build-skills — repo `.agents/skills/<name>/SKILL.md`, explicitly `$skill-name` in Codex.
6. OpenCode CLI: https://docs.opencode.ai/docs/cli/ — `opencode models`, `opencode run`, metadata and JSON event options.
7. Node sqlite API: https://nodejs.org/download/release/latest-v24.x/docs/api/sqlite.html — Node 24 `node:sqlite` release candidate.
8. npm exec/npx: https://docs.npmjs.com/cli/v11/commands/npm-exec/ — execution via npm package binary.
9. Ink renderer: https://github.com/vadimdemedes/ink — React for terminal UX.
10. Ink UI components: https://github.com/vadimdemedes/ink-ui — input, spinner, progress.
11. LM Studio native REST: https://lmstudio.ai/docs/developer/rest and https://lmstudio.ai/docs/developer/rest/list — `GET /api/v1/models`.
12. Helm Kubernetes: https://helm.sh/docs/intro/introduction/ and https://helm.sh/docs/intro/install/ — existing official Helm CLI binary, naming conflict.

External docs can change. Treat all ecosystem-specific information as `VERIFIED as of date` and schedule compatibility tests, not blind imports.
