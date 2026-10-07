# AI Context, Memory, Token, and Prompt Engineering Rules

## Source-of-truth precedence

1. Actual repository files, lockfile, generated type contracts, tests, runnable tool output.
2. Approved V1 spec and signed benchmark generations.
3. Architecture decisions (`DECISIONS.md`, ADRs), security & scoring invariants.
4. Current handoff/task packet.
5. Prior assistant responses/chat history (historical context, not source of truth).
6. Assumptions, explicitly labeled.

## Thin root instructions

`AGENTS.md` and `CLAUDE.md` stay short. `skills/helm-engineering/SKILL.md` stays under ~2 pages. Load deep docs only by task; do NOT paste the entire 30-file pack into each subagent's context.

## Task context packet (required)

Include: goal, necessary repo paths, base revision/branch, relevant interfaces, constraints, precise acceptance tests, out-of-scope and deliverable. Link docs by path, not by copying their full bodies. No full-repo dump.

## Checkpoint / compaction protocol

After each major decision or before context exhaustion, write a short durable `handoffs/<task>.md`:
- branch + commit SHA;
- what changed and why;
- exact interface signatures/versions;
- tests executed and their results;
- unresolved issues;
- exact next step;
- known caveats.

Never rely on an agent remembering hidden reasoning, previous context windows, or chat summaries to reconstruct authoritative behavior. Agents inherit **files**, not implicit mental state.

## Token and inference spending

- Use deterministic fixture providers for the dev loop.
- No paid API is required for tests, generated benchmark content, or UI smoke tests.
- When hosted models are selected, show an opt-in usage/cost warning, enforce task/model/timeout/repeat limits, preserve provider-rate-limit errors.
- Token metrics may be missing and differ by tokenizer: preserve source and nulls; never estimate as ground truth.
- `context_window` is metadata (possibly unknown), not proof of effective long-context reasoning.
- Avoid duplicate prompts and unlimited retries. Use short, versioned evaluator instructions and structured outputs for evals.
- If external model-as-judge is used later, judge usage is explicit/optional with versioning and reproducibility caveat.

## Files owned by source-of-truth component

| Information | Authority |
|---|---|
| Engineering design | Git docs + ADRs |
| Runtime data and past runs | SQLite |
| Current benchmark questions | immutable registry pack + digest |
| Runtime settings | validated config |
| Secrets | environment/secure local store; never Git/history |
| AI agent checkpoints | handoff files |
| CLI state | transient application state machine |
| Model provider catalog | observed provider output + timestamp |

## Truthfulness rubric

`VERIFIED`: observed and tested; `INFERRED`: logically derived; `UNKNOWN`: insufficient evidence; `BLOCKED`: cannot test/implement safely.

No “it works” when only mock tests ran. No false `npx` package / repository existence. No invented confidence/benchmark metrics. Describe unknowns in release notes.
