# Evaluation Validity, Dynamic Updates, and Recommendation Rules

## Benchmark versioning model

- **Suite** (`coding`) has **generations** (`coding-2026.10.0`).
- A generation is immutable: manifest + tasks + evaluator versions + scoring policy + hashes.
- **Anchors** persist unchanged across generations; **dynamic tasks** may rotate in new generations.
- Task ID/version changes whenever a prompt, answer key, rubric or evaluator contract changes.
- A new task pack must pass automated validation and, for uncertain answers, curator approval. No unsupervised trusted publication of unchecked AI questions.

## Why this matters

If question difficulty changes, aggregate overall scores can move without the model changing. Only make time comparisons on shared anchors, equal task sets or with justified calibration. An AI-generated 'confidence: high' is not a statistical confidence interval.

## Registry lifecycle

```text
Git-managed candidate tasks → schema / duplicate / reference validator
    → reviewer/curator gate if uncertain
    → immutable release with hash + signature
    → optional scheduled client check (e.g., 24 h)
    → verify pinned trusted manifest + per-pack hashes
    → atomic install to local cache
    → run pinned generation (offline possible)
    → retain history and rollback generation
```

Use GitHub releases/static hosting and free scheduled CI within available limits; do not promise minute-by-minute task generation. Optional remote registry is an update transport, not a runtime backend. Never fetch unvalidated evaluators as code.

## Auto-update distinction

1. **Model discovery refresh**: providers/catalog may change. Refresh on demand / TTL; preserve status/callability.
2. **Benchmark data update**: signed immutable packs auto-checked on schedule; installs atomically if policy permits.
3. **Application update**: npm releases, handled separately, no silent self-modifying executable.

Offline forbids both benchmark registry and remote provider network calls; local loopback is allowed for local model servers if explicitly enabled by policy. `--offline` should be defined precisely; optionally `--local-only` disallows any external network including update checks.

## Deterministic evaluators first

| Category | V1 scoring strategy | Limitations |
|---|---|---|
| Coding | bug identification, code reading, expected patch/decision matching or safe static checks | not repository patch execution until isolated sandbox |
| Reasoning | closed-answer / normalized value / reference-specific rubric | free-form 'reasoning quality' subjective until validated judge |
| Instruction | machine-checkable constraints: format, exact inclusions/exclusions, bounded requirements | simplistic lexical checks can be gamed |
| Structured output | schema, types, field-value accuracy, parse success | valid JSON is not semantic correctness by itself |

Prefer reference solutions and executable deterministic checks inside isolation for later version. Rubric/model-as-judge is opt-in and labeled, with judge model, version, prompt and bias limitations tracked.

## Benchmark fairness

- One task, same input, explicit adaptation policy; task order randomized by recorded seed where relevant.
- Warm-up and load time separately if possible. Benchmark runtime, provider latency and model output tokens separately; don't treat first run cold-start as comparable steady state.
- Distinguish input/output/model-provider token counts; tokens across tokenizers not strictly equal. `n/a` is better than guessed numbers.
- Failed tasks reduce coverage and reliability; never count failure as success or silently omit.
- Report sample size, skips, error rates, repeat count, task provenance and timestamp.
- If selected models differ in unsupported capabilities, provide per-capability tables with coverage rather than one universal rank.

## Suggested V1 scoring

Per task correctness normalized [0,1]. Aggregate correctness as weighted mean of valid task outcomes, **plus report** success/coverage/reliability separately. Latency as median across successes, token use as provider-reported metric with caveats. Do not combine accuracy, speed, token usage into one '91.7' score by default; optional user-defined scoring profile with explicit weights and normalization/calibration belongs to later hardening.

## Recommendation semantics

“Best at Python debugging **on Helm Coding Generation 2026.10, among 4 tested callable models, 32 tasks, 2 repeats**.” Explain quality-vs-latency tradeoff, missing metrics, suite match to user workflow, confidence/coverage. Minimum sample requirements are policy, not guessed confidence. If sample/coverage threshold unmet => `INSUFFICIENT_EVIDENCE`.

## Generator roadmap

V1 uses curated offline packs and deterministic task variants with validated expected answers; V2 introduces user-prompt-to-suite synthesis and model-generated candidate tasks, with deterministic validation, deduplication, contamination checks, reference verification and reviewer gate. Aggressive freshness requires explicit uncertainty warning.

## Registry security must-haves

Signature of manifest or trusted end-to-end content-authenticated channel plus per-file SHA-256; explicit root of trust; schema version compatibility; disallow downgrade unless rollback requested; package size ceilings; zip-slip/path traversal prevention; atomic downloads/temp cleanup; cache integrity on read; do not execute registry code.
