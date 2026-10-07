# Contributing

Use Node 24 (minimum24.12), `npm ci`, and the root verification scripts. Default tests are offline/fake and need no credentials or GPU. Do not add generated-code execution, mandatory paid APIs, telemetry, invented metrics, or a second runtime.

Shared domain schemas/services own behavior. TUI and CLI remain thin consumers. Update versioned schemas and contract tests when changing an external interface. Keep provider capability/callability explicit. Curated task changes require new identities/versions and immutable generations, provenance/license, reference witnesses, independent answer audit and regression tests. Do not modify old generation files to change content.

Follow `AGENTS.md`, `docs/ADRS.md` and `RULES/AGENT_WORKTREES.md`. Use narrow owned worktrees after contract agreement and handoff exact verification. Do not commit secrets, local databases, model outputs, screenshots or logs. Publishing/remote provisioning needs separate authorization.
