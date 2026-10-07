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

Final command results will be appended after installation checks. Validation uses no paid API, production database or real model evidence.
