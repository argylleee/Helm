# Helm Roadmap After V1

## V1.1 — Robustness and breadth

Direct OpenAI/Anthropic providers if not shipped in V1; more provider adapters, fine-grained metrics, optional richer reports, more tests, cross-platform package hardening, provider budget controls, signature key rotation, model probing, optional reproducibility bundles, sampling and confidence intervals.

## V2 — Intelligent task-specific benchmarking

- Natural-language **custom benchmark generation**, not just curated-suite mapping.
- Local AI model (or optional authorized remote model) generates candidate tasks.
- Validation: test reference solutions, schema, ambiguity, duplication, provenance, contamination, difficulty balancing, adjudication; **human approval for uncertain tasks**.
- Stable vs dynamic vs aggressive freshness controls with explicit comparability warnings.
- Prompt-based question refinement in Helm task composer.
- More sophisticated opt-in model-judge with auditability, judge-bias research and calibration.

## V2 — Actual coding-agent benchmarks

Separate `AgentAdapter` for Codex, Claude Code, OpenCode agents. Detect agent installations and capabilities but do not assume login/subscription equals API access. Compare safe repo snapshots, patches, tests, tool trajectories, planning overhead, iterations, recoverability, constraints and latency. Must have an isolated execution environment. Do not mix these results with raw model results.

## V2 — Native desktop/floating GUI

Downloadable always-on-top compact desktop application with task prompt, models, progress, benchmark results, dashboard, history. Candidate stack Tauri + React using same TypeScript `domain/app/providers/evaluators/storage` as core (via suitable bridge); choose after actual integration review. GUI must NOT duplicate benchmark logic. Signed cross-platform builds/security model; separate from terminal modal.

## V2 — Expanded suites

RAG retrieval and citations, tool/function calling, multi-step agents, dataset quality, vision, long context, multilingual and more authentic code execution evaluation with sandbox.

## V3 — Community/ecosystem

Contributed benchmark packs, author provenance, licenses, schema validation, community review, signed registry publication, trust levels, anonymous opt-in report exports, reproducible benchmark leaderboards without misleading mixed conditions.

## V3 — Advanced analytics and hardware

CPU/RAM/VRAM/quantization/throughput/cold-start, cost/latency constraints, repeated trials/variance/confidence intervals, time-series trends for shared anchors, statistical significance (only when justified), hardware-aware recommendations, distributed workers optional.

## Long-term research

Dynamic contamination-resistant benchmarking, calibration of task difficulty, judge ensembles, benchmarking agent harnesses vs base models, adversarial evaluation, robust inference reproducibility, offline private benchmark packs.

## Non-goals unless demand proven

Mandatory account/login; centralized paid cloud; universal single-number ranking; unsupervised unsafe generated-code execution; hidden metrics; mandatory provider telemetry; unethical star manipulation.
