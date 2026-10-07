# Local release status — 2026-10-07

Helm 0.1.0 is an unpublished local implementation. Public distribution is not authorized or configured.

## Implemented

- Shared TypeScript service, headless CLI and interactive Ink TUI.
- Four curated suites, 128 active tasks, deterministic evaluators and seeded selection/order. A prior reasoning generation is retained for immutable history.
- Bounded execution, explicit remote consent, cancellation, transactional durable trials, recovery and immutable recommendations.
- Ollama, LM Studio, OpenAI Responses and Anthropic Messages HTTP adapters tested with mock transports. OpenCode remains fail-closed pending verified isolation.
- SQLite worker, migrations/backups, read-only future-schema access and privacy defaults.
- Signed data registry/cache, rollback and nonblocking daily TUI updates. Production endpoint/trust keys remain unconfigured.
- JSON/Markdown/standalone HTML reports, compatible shared-anchor comparisons and project-scoped host template installer.
- Locked dependency versions, schemas, package/source installation checks and three-platform CI definitions.

## Verification record

Windows validation passed: 87 tests in 17 files, including renderer and native PTY checks; typecheck, lint, formatting, build, six published schemas, 160 immutable task definitions / 128 active tasks, package allowlist, clean-source installation and isolated tarball installation. The npm advisory audit reported zero known vulnerabilities on 2026-10-07. Exact checks are recorded in the implementation handoff. All benchmark/demo tests use explicitly labelled synthetic fixtures. No live provider requests, paid calls, real host invocations, publishing, pushes or deployments have occurred.

Only Windows is verified locally. Linux/macOS CI jobs are defined but have not run. Node built-in SQLite remains experimental/active development. Provider adapters are implemented; live integration is unverified. OpenCode execution intentionally cannot start without a separately established isolation gate.

## Release gates

Real provider/host compatibility, Windows/Linux/macOS CI evidence, npm scope ownership, repository URL, supported runtime patches, production registry/signing identity and a final publication-time dependency review remain required before public release. No fictitious endpoints or credentials are included.

The bundled tasks are small deterministic proxies, not a general coding-agent capability test. The coding pack primarily tests JavaScript code reading. Suite selection by workflow keyword does not establish language-specific coverage. Operational recommendation thresholds are not statistical confidence claims.
