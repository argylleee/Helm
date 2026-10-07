# V1 Release Acceptance and Definition of Done

## Product end-to-end
- [ ] Fresh Node 24 LTS environment can run both npm `npx` and Git source paths as documented.
- [ ] No `helm` collision introduced with Kubernetes Helm binary.
- [ ] Terminal TUI home, model picker, ask, benchmark, progress, result, history, settings, in-app modal all work under PTY.
- [ ] `--json` is parseable output with no spinner/ANSI text; usable by agents and scripts.
- [ ] Claude `/helm`, OpenCode `/helm`, Codex `$helm` templates tested according to host-supported mechanisms or clearly labelled blocked, not claimed functional without validation.
- [ ] Local Ollama and LM Studio adapters tested against at least one real local setup OR flagged as integration unverified; simulated runs cannot be promoted to real support claims.
- [ ] OpenCode discovery identifies catalog-only vs callable; tool-harness caveat documented.
- [ ] Task natural-language matcher returns validated suite selection and abstains when unsupported.
- [ ] Four benchmark categories, correct scoring, no fabricated usage/latency, recommendation evidence/limitations.
- [ ] Immutable verified registry generation auto-check, safe update/rollback, offline cache.
- [ ] SQLite history survives updates and failures; JSON export correct.
- [ ] Partial runs can be cancelled/recovered cleanly.

## Quality
- [ ] CI typecheck/lint/tests pass; actual commands recorded.
- [ ] Package metadata, executable shebang, built asset inclusion and dependency license validation.
- [ ] Windows/Linux/macOS behavior validated or limitations documented accurately.
- [ ] Registry integrity, SQL injection guards/parameterized queries, secret redaction, malicious task/input handling checked.
- [ ] No arbitrary code execution from model responses/registry.
- [ ] Offline test suite passes with fake providers and no paid services.
- [ ] User docs show only working commands; placeholder scoped package never claimed published.
- [ ] Reproducible report IDs/digests/settings; invalid comparisons are blocked/annotated.
- [ ] README, docs, LICENSE, CHANGELOG, CONTRIBUTING, release examples current.

## Per-agent completion
Every agent reports changed paths, commit hash, exact checks executed/passed/failed/not run, scope risks and integration notes. Integration agent re-runs full checks after merges. Unexecuted tests are not marked PASS.
