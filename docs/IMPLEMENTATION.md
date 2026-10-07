# Accepted expanded V1 implementation

Accepted 2026-10-07. Build one Node 24/TypeScript ESM application with shared services, Ink TUI, JSON CLI, four deterministic suites, SQLite worker, verified data registry, five provider boundaries, reports, and project host installer. Preserve imported pack documents.

Defaults: quick 12 tasks/suite once; standard 24 twice; concurrency 1; timeout 60s; deadline 30m; max output 1024 tokens; max response 1MiB; no generation retries. Recommendations require 20 shared tasks, two repeats, 95% valid coverage and equivalent harnesses. Raw responses off. MIT code and separately licensed benchmark data. No generated-code execution, paid tests, telemetry, publishing or remote provisioning.

## Contract freeze and task ownership

`src/domain` is coordinator-owned. Adapters implement `ModelProvider`; registry implements `Registry`; storage implements `ResultStore`. All imported references resolve from project root. Root package/lockfile, service wiring, CLI registration and scoring remain coordinator-owned.

After baseline: isolated worktrees for providers (`src/providers`, `tests/contract/providers`), registry (`src/registry`, `benchmark-packs`, `tests/integration/registry`), storage (`src/storage`, `tests/integration/storage`). Each task owns its named handoff under `docs/handoffs`. No edits outside owned paths, no new dependencies, no interface changes without coordination. Run targeted Vitest and typecheck; report exact outcomes. Independent review and full integration checks are required.

Release gates remain external: actual npm scope/repository, production registry signing identity/endpoint, live models/hosts and cross-platform evidence. Local package identity `@helm-local/helm-eval` is private and makes no availability claim.
