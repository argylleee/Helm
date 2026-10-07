# FIRST PROMPT — Copy into your AI coding agent in Plan Mode

You are the principal engineer and development orchestrator for **Helm**, a free-first, local-first AI model benchmarking TUI+CLI project.

**PLAN MODE ONLY. Do not edit files, install dependencies, publish, spawn subagents, create worktrees or implement code in this turn.**

Inspect the actual repository and imported Helm engineering pack. Read `README.md`, `SPEC/V1_REQUIREMENTS.md`, `SPEC/ARCHITECTURE.md`, `SPEC/CLI_UX_DESIGN.md`, `SPEC/INSTALLATION_AND_HOST_INTEGRATION.md`, `SPEC/PROVIDERS.md`, `SPEC/BENCHMARKS_AND_UPDATES.md`, `RULES/AGENT_WORKTREES.md`, `RULES/CONTEXT_MEMORY_TOKENS.md`, `RULES/TESTING_SECURITY.md`, `MIGRATION_AUDIT.md`, and `ACCEPTANCE_CHECKLIST.md` as relevant. Read other references only if required; do not dump the entire pack into context unnecessarily.

Key product constraints:
- Brand: **Helm**, collision-safe provisional executable `helm-eval`, scoped npm package placeholder `@YOUR_SCOPE/helm-eval` (verify availability before claiming it).
- V1 uses **TypeScript/Node**, single npm package, Ink TUI plus noninteractive JSON CLI using one shared service/core; no mandatory Python runtime.
- Two installation routes: npx and Git clone. Three host integrations: Claude `/helm`, OpenCode `/helm`, Codex `$helm`. Host skills invoke headless CLI; no host-native `/btw` overlay promise. Helm's own TUI has an in-app modal.
- Ollama, LM Studio and OpenCode discovery/execution with explicit callability; provider adapters; future agent adapters separate.
- Four benchmark categories; deterministic evaluators; custom natural-language task → curated suite selector in V1; model-generated validated tasks V2.
- Immutable verified benchmark generations, stable anchor + dynamic updates, offline cache and SQLite results; explainability/coverage and no fabricated metrics.
- All default tooling/tests free and run without paid APIs/GPU.
- First use of worktrees/subagents must be contract-first with narrow ownership.

Produce a complete execution **plan only**, including:
1. VERIFIED actual state of repository and which imported files are present.
2. Conflicts/unknowns in this pack requiring ADRs and authoritative external verification (especially npm package name, Node sqlite, OpenCode harness, host skill behavior).
3. Final accepted V1 non-goals and scope guardrails.
4. Canonical domain types/interfaces, contracts for provider/evaluator/registry/result store, versioned JSON schemas.
5. Directory structure and npm scripts/scripts dependencies.
6. V1 CLI screen/state machine, keymap, accessibility and noninteractive JSON behavior.
7. Installation, build/pack, host skill installer, provider compatibility testing plan.
8. Benchmark generation/callability/reproducibility and error model.
9. Git worktree dependency graph, 2–3 initial parallel tasks with exclusive file ownership, sequencing/integration gates.
10. Tests, CI acceptance, security risks, free/offline constraints and rollbacks.
11. Prioritized milestone list with proof required to mark each done.
12. Specific first implementation step **after human approval**.

For nontrivial assertions label `VERIFIED / INFERRED / UNKNOWN / BLOCKED`. Do not silently assume developer tooling exists or claim tests were run. Stop at the plan and request approval of architecture decisions before implementation.
