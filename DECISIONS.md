# Architecture Decision Records (ADRs)

## ADR-001: Product brand vs binary
**Decision:** Product `Helm`; CLI executable `helm-eval` pending publishing checks. **Reason:** Kubernetes Helm already uses `helm`; avoid PATH collisions. Scoped npm package placeholder `@YOUR_SCOPE/helm-eval` is NOT claimed available.

## ADR-002: Language/runtime
**Decision:** TypeScript Node 24 LTS for npm/npx + Ink TUI + shared GUI-ready core. Replaces old Python-first proposal. Python optional future isolated worker. **Caveat:** Node built-in sqlite RC; isolate interface + pin runtime.

## ADR-003: UI layers
**Decision:** TUI and conventional CLI both call application services; future GUI thin client. Hosts use headless CLI via skill/command, not raw nested PTY.

## ADR-004: Model provider vs agent adapter
**Decision:** separate. Raw model output != agent trajectory. OpenCode via CLI can be agentic; label harness differences.

## ADR-005: Benchmark update security
**Decision:** immutable verified data-only packs with stable anchors and rotating tasks; periodic checks separate from npm app updates.

## ADR-006: Benchmark scoring
**Decision:** emphasize correctness and coverage + separate performance metrics; no opaque universally combined score or invented token counts.

## ADR-007: User task prompt
**Decision:** V1 deterministic mapping to verified suites; V2 AI-generated verified tasks. Avoid dependency on paid LLM judges.

## ADR-008: Slash/skill host integration
**Decision:** `/helm` on Claude/OpenCode, `$helm` on Codex, no promise custom `/btw` native overlay.

## ADR-009: No unsafe generated-code execution
**Decision:** static/non-executing safe evaluators V1; isolated sandbox only after security review.

## ADR-010: Local-first / free-first
**Decision:** no API key/GPU/hosted DB/cloud account needed for default development/tests. Providers remote optional.

## ADR-011: Plan Mode before worktrees
**Decision:** contracts and dependency graph accepted first, then narrow worktrees with integration gates.

## ADR-012: Release claims
**Decision:** package/host support/benchmarks must be proven by smoke and real integration tests; mock tests do not establish live provider support.
