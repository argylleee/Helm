# Conversation-to-requirement Traceability

| Conversation requirement / previous answer | Where covered | Phase |
|---|---|---|
| Open-source portfolio tool useful to other workflows | README, distribution, docs, testability | V1 |
| Compare models user has access to, not global rankings | Providers, V1 | V1 |
| OpenCode free / stealth provider catalogs | Providers: distinguish catalog vs callable/free | V1 |
| Local models and hardware | Ollama/LM Studio V1; richer VRAM V3 | V1/V3 |
| Provider-agnostic, not OpenCode-only | Architecture, providers | V1 |
| Claude Code + Codex compatibility | Host adapter skill rules and direct model providers | V1 boundary |
| Claude Code / Codex full agent benchmarking | Separate AgentAdapter roadmap | V2 |
| Which model best at particular task? | curated suite + recommendation, abstention | V1 |
| Custom prompt/chat specifying desired eval task | `ask` deterministic mapping V1; generator V2 | V1/V2 |
| Scoring coding, reasoning, instructions, structured | benchmark packs + score design | V1 |
| Metrics: accuracy/latency/tokens/cost/efficiency | V1 metrics, nullable provider costs; calibrated cost later | V1/V1.1 |
| Dynamic benchmark self-updates | signed registry + TTL, immutable generations | V1 |
| Stable and rotating task sets | benchmark pack and anchor rules | V1 |
| Longitudinal accuracy / versions | anchor trends + storage provenance | V1 |
| Code task correctness | safe static deterministic V1; sandbox execution V2 | V1/V2 |
| User-facing recommendation with caveats | explainable policy, coverage thresholds | V1 |
| SQLite history, JSON exports | storage, CLI spec | V1 |
| Free development tools and providers | tools/costs + no-cost CI | V1 |
| Offline usage | local-only run, cache | V1 |
| CLI first then GUI | Ink V1, native GUI V2 | V1/V2 |
| Full-screen interactive agent-like CLI | TUI UX + modals, palette, chat composer | V1 |
| npm/npx installation | scoped npm package and smoke tests | V1 |
| Git clone direct source installation | scripts, lockfile, CI | V1 |
| `/helm` skill invocation | Claude/OpenCode /helm; Codex $helm | V1 |
| /btw-like popup | In-app TUI modal only; host-native limitation | V1 |
| Rename product Helm | brand; collision-safe binary | V1 |
| Future desktop mini floating GUI | Tauri candidate roadmap | V2 |
| Multiple AI coding subagents / worktrees | branch ownership, contract-first, integration | Dev process |
| Plan Mode first, before coding | FIRST_PROMPT_PLAN_MODE | Dev process |
| Context/memory/token limitations | rules + task handoffs | Dev process |
| Testing/reliability/accuracy/robustness | quality security, acceptance | V1 |
| Extensibility / community packs | registries, future ecosystem | V2/V3 |
| Model benchmark updates without application releases | data registry separate from npm runtime | V1 |
| Model best overall/fastest/most efficient | recommendation categories, clear metrics | V1 |
| Publish PyPI from earlier Python architecture | superseded by npm-first single runtime; ADR | Superseded |
| Past claim native slash popup possible | corrected: cannot inject built-in overlay | Corrected |
| Past 'AI benchmark generator in MVP' ambiguity | V1 deterministic mapping, V2 validated task generation | Corrected |
