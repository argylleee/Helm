# Helm V1 — Authoritative Requirements and Deliverables

## Product contract

Helm's first public release is a **CLI-first MVP** for selecting the best **accessible** AI model for a task based on reproducible evidence. It runs locally as an app; supported providers may be local or remote. No blanket claim that all listed OpenCode models are callable, free, or comparable. Every discovered model has an explicit `availability`: `callable | catalog_only | unavailable | unknown`; unknown is not success.

## P0 — Every item must be implemented and demonstrated before V1 release

### Terminal experience

- [ ] When launched interactively, show a modern branded TUI (Home, Models, Task, Run, Results, History, Settings/Registry/Help).
- [ ] Task prompt resembles chat; natural-language task selection selects curated category/suite(s) and explains selections. No LLM required.
- [ ] In-TUI `/help`, `/models`, `/benchmark`, `/ask`, `/results`, `/history`, `/update`, `/doctor`, `/settings`, `/exit` and `/helm` (optional alias for Home/launcher, **inside Helm only**).
- [ ] Keyboard-driven palette; focused input and modals; Back/Escape; progress; cancellation; responsive 80-column and narrow-terminal layouts; no-color fallback.
- [ ] Non-TTY output is plain/JSON; `--json` writes only valid machine-readable JSON to stdout, logs to stderr.
- [ ] TUI does not own core business logic; headless and TUI call the same application services.

### Installation, invocation, portability

- [ ] npm/npx entry via **scoped package name checked for availability before publication**. Document Node version requirement.
- [ ] Git clone → `npm ci` → `npm run build` → `npm run start`; include exact reproducible scripts in the actual repository.
- [ ] Optional `npm install -g ...` documented, not required.
- [ ] `helm-eval` executable avoids Kubernetes Helm binary collision.
- [ ] Host adapter installation command design for `claude`, `opencode`, `codex`, project scope default; explain permissions and terminal limitations.
- [ ] Claude Code project skill invoked `/helm`; OpenCode project custom command invoked `/helm`; Codex portable skill invoked `$helm` (not falsely `/helm`).
- [ ] Host skills call **noninteractive** `helm-eval ... --json` (or `npm exec` package form) and summarize results; never start Ink inside a captured non-PTY host tool.

### Providers and discovery

- [ ] Canonical `ModelProvider` interface; health, list, generate, capabilities, metrics and structured errors.
- [ ] Ollama local adapter: model discovery, text generation, response normalization; missing-server handling.
- [ ] LM Studio local adapter: native v1 API/model list and appropriate inference endpoint; capability detection; auth error handling.
- [ ] OpenCode adapter: `opencode models` discovery, mark catalog-only until verified callable; safe optional `opencode run` invocation when installed/configured, bounded execution and verified output handling. Account for model/provider auth and terms. Do not read or transmit credentials from OpenCode internal stores.
- [ ] Provider extension path for OpenAI/Anthropic and other remote APIs; **optional** direct hosted adapters may be deferred behind an accepted extension contract if implementation is incompatible with P0 local/offline schedule, but model-level compatibility must be documented honestly.
- [ ] Separate `AgentAdapter` design for Codex/Claude Code/OpenCode agent benchmarking; **full agent benchmarking is NOT part of V1**.
- [ ] Model IDs, declared capabilities and known/unknown status; no capability inference from marketing names.
- [ ] Clear selection/skip logic for noncallable and incompatible models; avoid trying to benchmark every catalog entry blindly.

### Benchmark engine

- [ ] Task format is data-driven: JSON + Zod schema and JSON Schema published for contributors.
- [ ] Minimum 4 curated benchmark packs: coding, reasoning, instruction, structured output.
- [ ] Model receives **identical task inputs**, explicitly normalized request parameters and recorded differences/unsupported parameters.
- [ ] Built-in deterministic evaluators (exact/normalized answer, schema, answer key, static-only coding checks where safe).
- [ ] Never execute arbitrary generated code on host; code execution reserved for isolated sandbox adapter later.
- [ ] Per-task results: correctness, evaluator mode, latency, failure/error, token counts if provider supplies, traceable score.
- [ ] Aggregate by category with explicit versioned weights and task coverage; enough evidence is required for “best” labels. Latency/speed and correctness are reported separately; mixed headline score only when its scale and weighting are transparent.
- [ ] Local run manager with bounded concurrency, timeout, retry with safe/idempotent policy, cancellation, partial failure isolation, and limits for task/requests/output.
- [ ] Structured output compare, coding compare, reasoning compare, instruction compare; optional per-task explanation/evidence.

### Natural-language task interface — V1 safe subset

- [ ] `helm-eval ask "I want the best model for Python debugging"` maps request to existing curated suites using deterministic keyword/rule mapping or optional local classifier; returns matched suites, assumptions and requested clarification on ambiguity.
- [ ] Interactive task prompt can accept plain English, proposes suite and model selection, then asks confirmation before nontrivial usage.
- [ ] Supports `--no-confirm`/`--yes` for automation **only with explicit limits**.
- [ ] If no appropriate suite exists, state insufficient coverage; do not invent a benchmark or arbitrary score.
- [ ] Truly AI-generated new benchmark tasks + automatic correctness validation are V2, clearly labelled.

### Reproducibility / updates

- [ ] Manifest-based registry with signed release manifest **or equivalent documented integrity/authenticity design**, checksums, pinned trust material, size limits, allowed safe evaluator types, and no arbitrary remote code execution.
- [ ] Data-only update on startup at most e.g. once per 24 hours when online; nonblocking check, explicit status, safe verified install/rollback; user-configurable off/interval/offline. Fresh task content may be delivered without changing executable.
- [ ] Explicit `helm-eval update --check`, `helm-eval update --apply`, `helm-eval benchmark list`, `--generation <id>`, `--offline`, `--no-update`.
- [ ] Anchor sets are immutable; dynamic/rotating tasks published as **new immutable generations**. Do not compare rolling aggregate scores from different suites as if equivalent; anchor-only trend or calibrated comparisons.
- [ ] Store registry version, manifest digest, every task hash, prompt/evaluator/scoring version, request config, environment, failure modes, model/provider version/snapshot.
- [ ] Automatic update means **checking and securely installing benchmark content**. Automatic high-quality AI question generation every minute is NOT promised; publication is gated. Installed runtime code updates separately through npm releases.
- [ ] Offline mode works from bundled/cache registry; never fetches silently.

### Persistence, analysis and export

- [ ] SQLite results/history with migrations, transactions, conflict handling, stored task snapshots/digests, durable aborted/partial run records, no credentials.
- [ ] `models`, `benchmarks`, `benchmark run`, `results`, `compare`, `history`, `update`, `doctor`, `config`, `ask`.
- [ ] JSON export, readable table, Markdown report optional; stable JSON schema with `schemaVersion`, deterministic exit codes, normalizable timestamps.
- [ ] Recommendations by tested category, fastest and efficient (only if metrics comparable), with task/sample coverage and explicit caveats; abstain if insufficient evidence.
- [ ] Stats/hardware: CPU/RAM OS/runtime info if safe/available; GPU/VRAM and detailed local inference metrics **future**, no invented telemetry.

### Quality / delivery

- [ ] Unit tests, provider contract tests with fakes, CLI tests, TUI interaction tests using PTY or terminal renderer, registry tests, SQLite migration/rollback tests, E2E golden fixture, negative/failure tests.
- [ ] Typecheck, lint/format, cross-platform CI matrix where feasible, dry-run npm `pack` content verification and install-from-tarball smoke tests, Git-from-clean-clone smoke test.
- [ ] README, installation, use cases, limitations, benchmark methodology, provider setup, settings/permissions, offline mode, security, architecture, contributing, changelog, license, public demo terminal recording/screenshots with non-fabricated output.
- [ ] SBOM/dependency review as practical, leak scanning, model output privacy controls, no telemetry without opt-in.

## P1 — Strongly recommended for V1 if P0 passes, otherwise V1.x

- [ ] Anthropic direct API adapter and OpenAI direct API adapter with opt-in keys and mock-first tests.
- [ ] richer metric breakdown and median/p95 latency per model from repeated trials.
- [ ] HTML/Markdown report output.
- [ ] Command to install/uninstall project host integrations idempotently with backup/dry-run.
- [ ] Cache/registry signature rotation and mirror policy.
- [ ] Export anonymized reproducibility bundle.

## Explicit non-goals for V1 (V2+)

- True Claude Code `/btw` native overlay extension inside Claude host.
- Floating OS desktop GUI.
- Full Claude Code, Codex, OpenCode **agent trajectory** benchmark.
- Untrusted generated-code execution without real sandboxing.
- Autonomous LLM-generated benchmarks published without quality review.
- Public leaderboard, distributed benchmark workers, community marketplace, comprehensive RAG/vision/long-context/multilingual evaluations.
- User registration, cloud platform, mandatory cloud backend, paid API for default functionality.

## Guardrail against overclaiming

CI/test demos with fake models are **not** evidence that remote providers work. A catalog entry is **not** evidence that a model is callable. A synthetic score is **not** a real leaderboard. A skill invoking a tool is **not** a host-native modal.
