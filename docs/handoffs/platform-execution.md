# Codex execution handoff — 2026-10-08

## Result

The primary Helm workflow now benchmarks models through the user's native Codex sign-in. It needs no local model server or separate API credential. Default terminal launch uses the platform catalog; fixtures require explicit development flags. Describe a task → review curated coverage → select models → review counts/effort/allowance → Enter to authorize → durable results/History.

The audited text-only boundary uses Codex CLI 0.160.1, a static tool-denying model catalog, ignored user/project instructions, absent inherited machine configuration, personal ChatGPT plan projection and an empty temporary working directory. Deny shell/editing/code tools, MCP, plugins, hooks, apps and network tools. macOS remains disabled pending managed configuration proof. Unexpected tool events/rerouting fail the trial. Native subprocess output, timeout and process-tree cleanup are bounded; raw stderr/reasoning are not exposed as scoring evidence.

The separate `helm_codex` process-local provider preserves native OpenAI authentication while disabling generation/stream retries and websockets. Native authentication recovery can still replay an unauthorized HTTP request; budgets count harness invocations, not physical attempts or monetary spend. Output-token/temperature settings are unsupported and recorded as such. Accepted effort is recorded separately from unknown effective settings. Preserve harness policy/instruction/effort metadata in recommendations and cross-run comparison.

The terminal review compares options by value rather than JSON property order. Enter authorization copies the exact reviewed plan; it does not resolve updated generations or change tasks/models. The shortcut covers Codex remote models only; other remote adapters retain explicit charge authorization.

## Real evidence

- Explicit `codex/gpt-6.1-sol` probe completed through Helm at 2026-10-07T16:18:44.557Z (2026-10-08 local). The recorded context became callable; this is not a universal capability assertion.
- Run ID: `f3a56751-43bd-427d-bad0-1c0db5f77b5c`, normal OS application-data history.
- Command: `node dist/bin.js benchmark run coding --model codex/gpt-6.1-sol --model codex/gpt-6-astra --task-cap 12 --repeats 1 --timeout 60000 --max-requests 26 --effort low --allow-remote --yes --format markdown --output tmp/live-codex-quick.md`.
- Completed, 24/24 valid trials, 12 common distinct tasks, no excluded trials. Both models scored 12/12 correct. Median measured latency: Sol 6284.4 ms; Astra 6274.1 ms. No p95 with fewer than 20 successful observations per model.
- Generation coding-2026.10.0; low effort; one repeat. Preliminary evidence, no best-model recommendation. Small static JavaScript tasks do not establish repository repair ability or language-specific coverage.
- Reloaded the saved run and exported JSON/Markdown/standalone HTML. Zero raw response fields retained/exported; source-tagged usage and bounded evaluator evidence remain. Local reports stay in gitignored `tmp/`, not the package or commit.

## Verification

Independent source audit: official Codex release commit `d27764b82f7118f674371e6d6e76271d9d606edb`, recorded in platform-research.md. Independent implementation review passed the initial harness contracts/process checks (11 tests), then provider/runner/TUI review (40 tests), then final consent/compare review (16 tests), with no remaining blocking findings and no independent live calls.

Final Windows validation passed: typecheck, lint, formatting, build, six published schemas, all pack definitions and **109 tests in 21 files**, including renderer/native PTY, contracts, migrations/recovery, registry, privacy and installation boundaries. Package allowlist passed (99 files); isolated tarball installation passed with bundled offline assets and durable synthetic execution. Clean-source installation of implementation checkpoint **6760a7a** passed: local clone → `npm ci` → build → start, using only offline fixtures. Automated tests use isolated fixtures; they do not make live model calls. No private agent credential store was read or copied. No public npm release, remote Git write or deployment occurred.
