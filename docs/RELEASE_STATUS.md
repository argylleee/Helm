# Local release status — 2026-10-08

Helm 0.1.0 is an unpublished local implementation. Public distribution is not authorized or configured.

The primary Codex workflow now executes real comparisons through managed ChatGPT sign-in without a local LLM server or separate API key. An explicit Sol probe and a complete 24-trial Sol/Astra comparison are live-verified on Windows using the audited native CLI 0.160.1 text-only harness. This is a working local build with a specific compatibility gate; universal platform support and public release readiness are not established.

## Implemented

- Shared TypeScript service, headless CLI and interactive Ink TUI.
- Four curated suites, 128 active tasks, deterministic evaluators and seeded selection/order. A prior reasoning generation is retained for immutable history.
- Bounded execution, explicit remote consent, cancellation, transactional durable trials, recovery and immutable recommendations.
- Default Codex catalog discovery and gated text-only execution, actual selectors/effort metadata, explicit allowance authorization, isolated ephemeral working directories, denied tools/configuration and bounded process cleanup. Optional direct Ollama, LM Studio, OpenAI Responses and Anthropic Messages adapters remain mock-tested. OpenCode execution remains disabled.
- SQLite worker, migrations/backups, read-only future-schema access and privacy defaults.
- Signed data registry/cache, rollback and nonblocking daily TUI updates. Production endpoint/trust keys remain unconfigured.
- JSON/Markdown/standalone HTML reports, compatible shared-anchor comparisons and project-scoped host template installer.
- Locked dependency versions, schemas, package/source installation checks and three-platform CI definitions.

## Verification record

The current Windows execution revision passed **109 tests in 21 files**, typecheck, lint, formatting, build, six published schemas, pack validation, package allowlist and isolated tarball installation. Independent review passed the harness and final integration; renderer and native PTY checks passed. Clean-source installation of implementation checkpoint 6760a7a passed: local clone → npm ci → build → start. The earlier advisory audit reported zero known vulnerabilities on 2026-10-07; it is not a publication-time audit.

Live run `f3a56751-43bd-427d-bad0-1c0db5f77b5c` completed with 24/24 valid trials: Sol 12/12 correct, Astra 12/12 correct, median measured latencies 6284.4 ms and 6274.1 ms respectively. It uses coding-2026.10.0, low reasoning effort and one repeat. It abstains from a best-model recommendation and p95; no raw responses were retained/exported. The report is stored in normal local history and exports successfully to JSON/Markdown/HTML. This run used the existing Codex allowance, not a separately configured paid API. No publishing, pushes or deployments occurred.

Only Windows is live-verified. Linux CI/live checks have not run; macOS execution is deliberately disabled pending MDM isolation verification. Node built-in SQLite remains experimental/active development. Direct provider generation and other host integrations remain live-unverified. Unsupported native versions, managed/unknown accounts and inherited machine configuration keep Codex models catalog-only. Native authentication recovery can replay HTTP requests, so request budgets count harness invocations rather than exact HTTP attempts or cost. See the platform research and execution handoffs for source evidence and limits.

## Release gates

Real provider/host compatibility, Windows/Linux/macOS CI evidence, npm scope ownership, repository URL, supported runtime patches, production registry/signing identity and a final publication-time dependency review remain required before public release. No fictitious endpoints or credentials are included.

The bundled tasks are small deterministic proxies, not a general coding-agent capability test. The coding pack primarily tests JavaScript code reading. Suite selection by workflow keyword does not establish language-specific coverage. Operational recommendation thresholds are not statistical confidence claims.
