# Local release status — 2026-10-07

Helm 0.1.0 is an unpublished local implementation. Public distribution is not authorized or configured.

The user's clarified product requirement is benchmarking models through their authenticated agent platform, beginning with Codex. This build is **not production ready for that workflow**. Live Codex catalog discovery now succeeds using managed ChatGPT authentication; generation remains disabled pending an enforceable isolated harness. No local LLM server or separate API key is required for platform discovery.

## Implemented

- Shared TypeScript service, headless CLI and interactive Ink TUI.
- Four curated suites, 128 active tasks, deterministic evaluators and seeded selection/order. A prior reasoning generation is retained for immutable history.
- Bounded execution, explicit remote consent, cancellation, transactional durable trials, recovery and immutable recommendations.
- Default Codex platform catalog discovery, actual model selectors and reasoning-effort metadata, and safe authentication projection. Separate optional direct adapters for Ollama, LM Studio, OpenAI Responses and Anthropic Messages tested with mock transports. Codex and OpenCode generation remain fail-closed pending verified isolation.
- SQLite worker, migrations/backups, read-only future-schema access and privacy defaults.
- Signed data registry/cache, rollback and nonblocking daily TUI updates. Production endpoint/trust keys remain unconfigured.
- JSON/Markdown/standalone HTML reports, compatible shared-anchor comparisons and project-scoped host template installer.
- Locked dependency versions, schemas, package/source installation checks and three-platform CI definitions.

## Verification record

Windows validation for the platform/layout revision passed: 96 tests in 19 files, including renderer and native PTY checks; typecheck, lint, formatting, build, six published schemas, package allowlist and isolated tarball installation. Prior clean-source installation checks apply to the earlier commit until rerun. The earlier npm advisory audit reported zero known vulnerabilities on 2026-10-07. All benchmark execution tests remain explicitly labelled synthetic fixtures. Live Codex catalog discovery through Helm returned eight models, including gpt-6.1-sol and gpt-6-astra. No live generation, paid calls, publishing, pushes or deployments have occurred.

Only Windows is verified locally. Linux/macOS CI jobs are defined but have not run. Node built-in SQLite remains experimental/active development. Direct provider generation remains live-unverified. Codex discovery is live-verified; Codex generation and OpenCode execution cannot start without a separately established isolation gate. Disabling shell execution alone leaves independent editing tools; the installed app-server lacks an exposed universal tool-denial policy. See the platform research handoff for exact release-source evidence.

## Release gates

Real provider/host compatibility, Windows/Linux/macOS CI evidence, npm scope ownership, repository URL, supported runtime patches, production registry/signing identity and a final publication-time dependency review remain required before public release. No fictitious endpoints or credentials are included.

The bundled tasks are small deterministic proxies, not a general coding-agent capability test. The coding pack primarily tests JavaScript code reading. Suite selection by workflow keyword does not establish language-specific coverage. Operational recommendation thresholds are not statistical confidence claims.
