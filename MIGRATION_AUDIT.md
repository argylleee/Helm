# Architectural Re-audit of the Earlier Development Pack

**This v2 pack was rebuilt from the previous pack's source content visible in the conversation and the requirements/decisions from this chat. The previous ZIP binary was not mounted in this runtime.** It is a complete replacement pack, **not a binary patch of that earlier ZIP**.

| Earlier pack issue | Risk | V2 correction |
|---|---|---|
| Python/Typer/Rich core selected before npx requirement | npx merely wraps Python; cross-platform installer complexity | TypeScript/Node first, no mandatory Python runtime |
| Model/provider/agent terms blurred | False comparability of OpenCode agent responses and raw models | Separate adapter types, harness provenance |
| OpenCode catalog/free models assumed executable | Authentication/rate/terms variability | `catalog_only` vs verified `callable`; bounded execution probe |
| Promise of `/btw`-like skill modal | Custom skill cannot inject host-native overlay | Host command/skill headless summaries; in-app TUI overlay |
| `/helm` implied for all hosts | Codex skills invoked as `$helm` | Explicit host mapping |
| Direct `helm` CLI binary name | Conflicts with Kubernetes Helm | Provisional `helm-eval`, brand Helm |
| Benchmarks 'automatically change' interpreted as score continuity | Changing difficulty invalidates trends | Immutable generations + anchor-only trends |
| Automatic generation treated as trusted | Ambiguity, contamination, wrong answer keys | Curated V1, validated generator later |
| Composite 'overall score' simplistic | Unstable normalization, invalid tradeoffs | correctness+coverage, separate latency/tokens; optional explicit profiles |
| Unsafe testing of model generated code | arbitrary host execution | no host exec; sandbox later |
| Raw tokens/capabilities treated exact | unavailable metadata misreported | nullable, source-tagged telemetry; unknown capability state |
| Runtime updates confused with benchmark content | unsafe automatic code replacement | data-only verified registry separate npm versions |
| Packaging not specified for npx/Git | non-working install commands | explicit build scripts, npm pack + clone smoke tests |
| TUI not covered in tests | works in snapshot but breaks in real terminal | PTY/resizing/no color/CI tests |
| No installable host integration paths | slash command not discovered | concrete templates + V1 idempotent installer requirements |
| Plan Mode/worktree unclear | parallel agents editing contracts | contract freeze/ownership/integration protocol |
| Too much project context in every AI prompt | token waste/context drift | thin root instructions, specialized skills, handoff summaries |

Remaining uncertain and must be verified during implementation: npm scoped package availability, supported Node/Ink version matrix, native sqlite release-candidate behavior on target platforms, providers' evolving authentication behavior, which custom slash-command features each agent host exposes, and local model licensing/terms.
