# Expanded V1 ADR amendments — 2026-10-07

- ADR-013: Node minimum 24.12.0; experimental/active-development built-in SQLite isolated in a single worker. No native addon required for end users.
- ADR-014: Direct OpenAI Responses and Anthropic Messages adapters and Markdown/HTML reports included in expanded V1. Mock-first tests; paid calls never implicit.
- ADR-015: Runs pin multiple immutable suite generations; historical task/model snapshots never silently change.
- ADR-016: OpenCode is a distinct harness, catalog-only until safe execution compatibility is verified. Tools/plugins must be isolated before invocation; failure closes the gate.
- ADR-017: Quick measurements abstain from best labels. Ranking requires 20 common distinct tasks, 2 repeats, 95% coverage and comparable conditions; no confidence claim.
- ADR-018: TUI checks verified data daily and auto-installs compatible releases. Active runs retain pinned data; headless runs never background-update. Production trust remains unconfigured until release.
- ADR-019: MIT application; bundled benchmark references independently licensed. Data remains outside the repository by default, secrets are environment references, full response retention opt-in.
