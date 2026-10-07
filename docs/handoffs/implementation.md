# Expanded V1 integration handoff

## Ownership and decisions

The coordinator froze contracts/package dependencies and integrated separate provider, registry and storage worktrees, then the TUI work. Independent storage/application review and registry task curation review informed the integrated changes. Local branches and ignored worktrees remain recoverable; no remote actions occurred.

ADRs 013–019 describe the approved amendments. The original imported README is preserved as docs/IMPORTED_PACK_README.md; PACK_MANIFEST.json remains the original import record rather than a manifest of the new application. Other imported specifications remain in place.

## Review corrections

- Compatible newer SQLite schemas permit history reads without write-based recovery.
- Invalid export formats and existing output paths are rejected before benchmarking.
- Cross-run comparisons require matching timeout/deadline, adapter/model snapshots and request/harness conditions.
- Automatic updates catch filesystem failures, have a 20-second aggregate network budget, and abort/settle before storage closes.
- Unconfirmed provider effective parameters remain null; accepted requests are recorded separately and comparison limitations are disclosed.
- Public reports remove retained raw output. Terminal and HTML output is escaped/sanitized.

## Validation

Windows / Node 24.12.0 / npm 11.10.0:

- npm run typecheck, lint, format:check and build: passed.
- npm test: 16 files, 85 tests passed, including native Windows ConPTY. Earlier runs exposed a fixed keyboard/render synchronization race; no tests were skipped. Subprocess startup allowances are test-only and do not raise application request budgets.
- npm run schemas:check: six versioned schemas verified.
- npm run packs:validate: 160 immutable task definitions / 128 active tasks across four suites verified, including reference witnesses and provenance.
- npm run pack:check: 87 allowlisted files; no local history, fixtures or credentials.
- npm run smoke:source: isolated local Git clone, cached/offline npm ci, build and start passed against integration commit 8095f63.
- npm run smoke:tarball: isolated consumer install, installed helm-eval command via offline npm exec, executable shebang, offline assets and persisted fixture benchmark passed.
- npm audit --json: zero known vulnerabilities on 2026-10-07. This is an advisory snapshot, not a security guarantee or dependency-license audit.

Validation uses no paid API, production database or real model evidence. Tests use temporary project-local directories to avoid Windows sandbox temp-path restrictions; escalated isolated test execution was required for SQLite/PTY filesystem/process permissions. Linux/macOS CI, live providers, actual host invocations, public package ownership and production registry/signing are unverified release gates. See RELEASE_STATUS.md.

Milestones M0–M5 are implemented with local evidence. M6 has local documentation/security review and validation; public release remains gated by the unavailable live/cross-platform checks. The installer templates are implemented and filesystem behavior is tested; installing a template does not prove host compatibility.

## Demo usability correction — 2026-10-07

The user reported an unclear and apparently inert demo. The two fixture entries are now ready named demo responders, and the TUI marks demo mode explicitly. The command palette exposes one /benchmark entry, with legacy aliases retained only for typed commands. Empty home Enter chooses a category; model Enter uses the highlighted model; review Enter starts with defaults. Advanced limits are behind a. Space still enables explicit multi-model selection. Opening /models without a suite leads to choosing a category before a run. --plain launches the real TUI instead of exiting with help. npm run demo rebuilds and launches the offline demo.

Verification: 87 tests / 17 files passed; typecheck, lint and build passed. New real-CLI ConPTY test launches --plain, selects a category/model, starts a twelve-task synthetic run, exits and reads its completed persisted history. Normal local discovery found no Ollama/LM Studio server in the checked sandbox context; hosted calls remained disabled and no paid calls were made. Demo functionality does not establish live model compatibility.
Independent review: no actionable correctness or consent regressions. Reviewer ran the final renderer, real CLI terminal workflow and headless CLI cases: 16/16 tests passed across three files. Final scoped TUI checks: 13/13 passed across three files.
