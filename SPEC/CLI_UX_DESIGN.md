# Helm TUI UX Specification — V1

## Design goal

Familiar ease of Claude Code/OpenCode/Hermes-style terminal interaction; **original Helm information hierarchy and visual identity**. Do not copy proprietary brand assets, code, or distinctive layouts pixel-for-pixel. Focus on accessibility, readability and low-noise interaction.

## Visual identity

- Product label: `HELM` (text logo, no heavy ASCII art by default).
- Primary style: dark neutral/blue-gray with restrained sea-green accent; light/no-color fallback; **not color-dependent** for score meaning.
- High legibility and compact density: monospace terminal; clear borders; no excessive animation.
- Status: `LOCAL`, `REMOTE`, `OFFLINE`, `UPDATES`, `RUNNING`, `ERROR` derived from real state.
- Terminal first: 80-col standard layout, fluid 60–79, simple list fallback <60, no crash on resized terminals.
- Reduced-motion and screen-reader/plain-text mode. Keyboard controls have visible labels.

## Main entry screen (example only; invented names/scores must NOT appear as real results)

```text
 ┌────────────────────────────────────────────────────────────────────┐
 │ HELM                                     Local-first model intelligence │
 ├────────────────────────────────────────────────────────────────────┤
 │ Find the best available model for your work.                        │
 │                                                                    │
 │ > I need a model to debug Python repositories                      │
 │                                                                    │
 │ Detected:  Ollama ✓  LM Studio ✓  OpenCode ?                        │
 │ Benchmark registry: cached generation 2026.10 (verified)           │
 │                                                                    │
 │ /models  /benchmarks  /history  /update  /doctor  /help             │
 ├────────────────────────────────────────────────────────────────────┤
 │ Enter: continue  Tab: select  /: commands  Esc: back  Ctrl+C: quit │
 └────────────────────────────────────────────────────────────────────┘
```

## Model picker modal (inside Helm TUI)

```text
                     ┌── Choose models ──────────────────────┐
                     │ Search: [qwen___]                     │
                     │ [x] ollama/model-a         ready      │
                     │ [x] lmstudio/model-b      ready       │
                     │ [ ] opencode/model-c     catalog-only│
                     │                                      │
                     │ Selected: 2 / 3   Enter to continue  │
                     │ Esc: close                           │
                     └──────────────────────────────────────┘
```

## Task setup modal

Fields:
- request/description text
- matched suites, confidence/coverage and why
- models selected + availability
- stable/dynamic mode: `Stable`, `Mixed` (default), `Fresh` with comparability warning
- task cap, repeats, timeout, concurrency
- network/provider billing warning if selecting remote metered models
- explicit `Start benchmark` confirmation

## Running state

```text
 HELM  /  Benchmark: coding + instruction / Generation: 2026.10
 ─────────────────────────────────────────────────────────────────────
 Model A       21/30  ████████████░░░░░░  task: bug-117
 Model B       18/30  ██████████░░░░░░░░  task: json-018
 Status: running | elapsed: 02:13 | failures: 1 | Ctrl+C: cancel
```

No fake progress percentages based on elapsed time; show actual completed/total task counts. Persist partial results on cancellation.

## Results / comparison

```text
 HELM / Results / 2026.10  [EXAMPLE DATA ONLY]
 ─────────────────────────────────────────────────────────────────────
 MODEL                CORRECT   MEDIAN LATENCY  TOKENS*  COVERAGE
 provider/model-a       89%         1.2s          835      30/30
 provider/model-b       84%         0.8s            —      29/30

 Best accuracy on these tasks: model-a
 Fastest measured response: model-b
 Caveats: sample small; 1 task skipped; token data missing for model-b

 [See task evidence] [Compare] [Export JSON] [Back]
 *Provider-reported token counts; not directly standardized across tokenizers
```

Never display `Confidence: High` without computed statistical support. Do not show fabricated live score values. Results must carry run/generation IDs and evidence.

## Chat-like prompt — V1

Users write a natural-language task in Helm's composer; **this is not a general-purpose LLM chat**. Helm proposes curated benchmark suites. Examples:
- 'Which model writes valid SQL queries?'
- 'I need Python debugging' (coding suite)
- 'Best model for JSON extraction' (structured output)
- 'Compare models for instructions and reasoning' (two suites)
If unsupported: 'No validated benchmark pack matches this workflow yet; choose an available suite or contribute one.'

## In-app overlays vs agent-host `/helm`

**In Helm's own TUI** implement popup palettes/modals with terminal renderer; supports Esc, filter, selection, focus restoration.
**In Claude/OpenCode/Codex host** a custom skill or command does not control host overlays. It can issue prompts, run Helm headlessly with user permission, then show summarized output. Do not try nested raw-TTY Ink rendering inside host tool output. To use full Helm TUI launch `npx @YOUR_SCOPE/helm-eval` from a real terminal.

## Keymap V1

| Key | Action |
|---|---|
| `/` | Command palette when composer empty |
| `Enter` | Submit/select when appropriate |
| `Tab`/`Shift+Tab` | Focus next/previous |
| `Up`/`Down` | Choice list |
| `Esc` | Close modal/back; never discard running results silently |
| `Ctrl+C` | First cancels active run, second quits with warning/cleanup |
| `?` or `/help` | Show help |
| `Ctrl+L` | Redraw (when supported) |

Conflicting bindings are resolved by active focus context; visible help reflects actual behavior. No forced vi-mode.

## UX states to implement and test

Splash/first run; loading; no models; local model server offline; OpenCode installed without authorized providers; available catalog but no callable models; error; no registry; offline; invalid signature; benchmark running; partially failed; cancelled; completed; narrow terminal; terminal without color; redirected output/CI; broken pipe.

## CLI parser contract (examples; package not yet published)

```sh
npm exec --yes --package=@YOUR_SCOPE/helm-eval -- helm-eval
npm exec --yes --package=@YOUR_SCOPE/helm-eval -- helm-eval models --json
helm-eval ask 'Best for Python debugging' --json
helm-eval benchmark run coding --model ollama/example --generation 2026.10 --offline
helm-eval results latest --json
helm-eval compare --runs <idA>,<idB> --json
helm-eval update --check
helm-eval update --apply
helm-eval integrations install --host claude --scope project
```

TTY without arguments => interactive. Non-TTY without arguments => helpful usage + nonzero exit, not blocked waiting for input. JSON to stdout only, diagnostics to stderr.
