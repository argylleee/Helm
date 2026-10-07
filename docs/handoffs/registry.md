# Registry task handoff

Owned scope: `src/registry`, `benchmark-packs`, `tests/integration/registry`, this handoff. Shared domain interfaces and dependencies unchanged.

Exports: `LocalRegistry(config, bundledDir?, fetcher?)` implements Registry; `readGeneration(path)` and `verifyGeneration(value)` are available to pack validators. Both source and compiled default paths resolve the root benchmark-packs directory.

Implemented runtime pack validation, deterministic generation digests, task identity/prompt uniqueness, immutable task-version protection, signed manifest authentication over raw bytes, pinned trusted keys, HTTPS requirement outside loopback, redirect rejection, bounded streaming downloads, checksum/byte limits, immutable cache verification against stored signed proofs, cross-process exclusive writer lock, atomic active-pointer commit, release/generation downgrade rejection, offline no-network reads, pinned resolution and explicit rollback retaining cached generations.

Four original CC0 packs each contain 32 different deterministic tasks, 24 anchors and 8 dynamic tasks. References include literal answer constraints or mathematical/language derivations. The small baseline does not establish broad coding/agent ability; independent curation review remains a release requirement. No generated code is executed.

Evidence: `npm run typecheck` passed. `npm exec vitest run tests/integration/registry` passed 13 tests on Windows after using workspace temporary directories (sandbox temp rename returned EPERM). `npm exec -- biome check --write src/registry tests/integration/registry` passed after formatting.

Tests cover pack structure, digest/category/identity corruption, signed installation, pinned snapshots, rollback, offline and unconfigured no-network behavior, unknown signing keys, modified manifest, traversal/plaintext endpoints, checksum failure, release downgrade, immutable generation/task collision, tampered cache with recalculated digest, oversized response, writer lock and missing selection.

Operational limitations: interrupted update can leave valid inactive cache files and proof records; they never become active automatically. A process killed while holding the write lock leaves a lock requiring diagnosis/removal after verifying that no updater runs; we deliberately do not silently break another process's lock. A missing or corrupted cache proof fails closed, even if that generation is inactive. No production registry/network test or signing provisioning was performed. Parent owns daily TUI update scheduling and local-only config mapping.
