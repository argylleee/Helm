# Helm — AI Engineering Development Pack v2

**Helm** is a local-first, provider-agnostic model benchmarking and recommendation product. The first shipping product is a polished, interactive **terminal user interface (TUI)** with a fully scriptable/headless CLI. A floating native desktop GUI is a later release.

> This pack is a **specification, engineering rules and installable skill templates** — not an implemented Helm application, published npm package, or working slash-command integration. AI coding agents must verify every integration before reporting it as working.

## Read in this order in your FIRST Plan Mode session

1. `FIRST_PROMPT_PLAN_MODE.md`
2. `SPEC/V1_REQUIREMENTS.md`
3. `SPEC/ARCHITECTURE.md`
4. `SPEC/CLI_UX_DESIGN.md`
5. `SPEC/INSTALLATION_AND_HOST_INTEGRATION.md`
6. `SPEC/BENCHMARKS_AND_UPDATES.md`
7. `SPEC/PROVIDERS.md`
8. `RULES/AGENT_WORKTREES.md`
9. `RULES/CONTEXT_MEMORY_TOKENS.md`
10. `RULES/TESTING_SECURITY.md`
11. `ROADMAP.md`
12. `ACCEPTANCE_CHECKLIST.md`

Other docs: `MIGRATION_AUDIT.md`, `REQUIREMENTS_TRACEABILITY.md`, `DECISIONS.md`, `REFERENCES.md`, `TOOLS_AND_COSTS.md`, `AGENTS.md`, `CLAUDE.md`, and `skills/` and `integrations/templates/`.

## V1 must deliver

- An **interactive TUI** on interactive terminals, with in-app quick overlays/dialogs, command palette, selectable model list, task prompt, progress and comparison results.
- Headless CLI for CI, skills and scripts (especially machine-readable JSON; no ANSI/interactive prompts when non-TTY).
- Accessible model discovery via **Ollama, LM Studio and OpenCode**; optional hosted OpenAI/Anthropic adapter boundaries with provider capability gates.
- Benchmarks for coding, reasoning, instruction-following and structured output; correctness, reliability, latency, available token metrics and category-specific recommendations.
- `ask` that **maps a natural-language workflow into curated, verifiable benchmark suites**; autonomous LLM-written benchmark creation is deferred to V2.
- Stable/rotating task suites, versioned manifests, updates from a registry, immutable runs, offline cache, SQLite history, JSON export and diagnostics.
- Both installation routes: **npm/npx** and **Git source clone**; project-local host integration installation for Claude Code (`/helm`) and OpenCode (`/helm`); Codex portable skill invoked as **`$helm`**.
- Full automated test suite with no paid APIs; clear error states; all major command flows demoable using fake providers.

## Brand and command naming

**Product:** Helm. **Provisional npm package:** `@YOUR_SCOPE/helm-eval`. **Provisional executable:** `helm-eval`.

Reason: the binary `helm` is already used by the Kubernetes package manager, and npm names are unverified. Rename the package/executable only after actual name/registry/command availability checks and ADR approval; keep the product brand Helm. A direct `helm` alias is **not** the default.

## TUI vs host overlay

Inside Helm's own TUI, implement an accessible small overlay (the desired `/btw`-like experience). However, a skill `/helm` inside another agent's CLI **cannot add a native custom overlay** to the host's renderer. Claude/OpenCode skills can ask the host to invoke Helm **headlessly** and present compact results; for Helm's real interactive UI, launch it in a separate terminal/PTY. Do not claim otherwise. See host adapter spec.

## Stack decision

V1 favors **TypeScript + Node.js 24 LTS** to make `npx` and an Ink-based TUI genuinely simple. `node:sqlite` is a Node 24 release-candidate API, not a stable guarantee: hide it behind `ResultStore`, pin/test a supported minimum Node minor, and keep an escape hatch to an alternative free SQLite adapter if compatibility requires it. Do not add a mandatory Python runtime. Python may later implement isolated benchmark execution workers without becoming a CLI prerequisite.

## Local-first, free-first

TypeScript, Node.js, Git, SQLite, Vitest, Biome/ESLint or equivalent free lint+format, `tsc`, Ink/React, Zod and Playwright/PTY test tooling are free/open-source tools. Ollama and LM Studio offer local runtime workflows. Local hardware, downloads, hosted APIs, agent subscription/usage and CI minutes may still cost resources. Default tests must use fakes/mocks and require **no API key, GPU, external endpoint, or paid subscription**.

## Not included in this ZIP

The real npm package, application implementation, published registry, executable GUI and operative host plugins are **not yet built**. `integrations/templates/` contains blueprints and seed skill definitions to implement in V1; do not present templates as completed integrations.

## Import and preview

See `DEV_SKILL_IMPORT.md` for Claude Code, Codex and OpenCode dev skill paths. `design/helm-cli-preview.html` is an optional browser-based clickable design mockup (not the running TUI).
