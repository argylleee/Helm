# Import this pack into a local repo (before the first Plan Mode prompt)

This archive is a **development pack**, not an installable runtime. Copy the archive contents into your intended Helm repository. You do not have to publish the npm package first.

## Development AI skill

Copy `skills/helm-engineering/SKILL.md` to the selected host's project skill directory, **one per host**:

- Claude Code: `.claude/skills/helm-engineering/SKILL.md`; invoke `/helm-engineering` or let Claude read `CLAUDE.md`.
- Codex: `.agents/skills/helm-engineering/SKILL.md`; invoke `$helm-engineering`.
- OpenCode: `.opencode/skills/helm-engineering/SKILL.md` (OpenCode can also detect Claude-compatible skills; avoid duplicate names).

`AGENTS.md` and `CLAUDE.md` are short project-level entrypoints. Do not install duplicate `helm-engineering` skills in multiple search paths loaded by one agent host; it can create conflicts and waste context.

**First prompt:** Open `FIRST_PROMPT_PLAN_MODE.md` and submit its content in your host's Plan Mode. It instructs the agent to inspect and plan, not write code.

## User-facing `/helm` integration comes later

The templates under `integrations/templates/` are for the Helm *application* once built; they are not the same as `helm-engineering`. Installing a user-facing Helm skill before a functional CLI will make its command unavailable.

After V1 implementation, provide an idempotent host installer to place just the selected template:
- Claude Code `.claude/skills/helm/SKILL.md` → `/helm`
- OpenCode `.opencode/commands/helm.md` → `/helm`
- Codex `.agents/skills/helm/SKILL.md` → `$helm`

## Source control

Commit the pack to the repository before delegating worktrees so each worktree has the same approved rules. Keep handwritten engineering decisions in the repo and in ADRs rather than relying on conversation memory.
