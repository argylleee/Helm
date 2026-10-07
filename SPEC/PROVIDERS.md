# Model Discovery, Execution and Agent Compatibility

## Primary promise

Discover **accessible** models, not every model name in a catalog. Run only models verified callable for a task, unless user explicitly requests a probe with clear error handling. 'Free', 'stealth' and 'available' are provider-dependent and may change.

## Ollama

Adapter uses its documented local API; discovery, generation, normalized usage and latency where supplied. Handle server offline, missing model, model loading overhead, tokenization differences. No automatic model pull/download without consent. Local traffic stays localhost by default.

## LM Studio

Use current documented native REST `GET /api/v1/models` for models; use supported chat/responses endpoint for generation after capability detection. Some listings include embedding models, which aren't candidates for text generation. Handle local auth token and server load state. Do not assume a model is ready just because it is downloaded.

## OpenCode

`opencode models [provider]` exposes model IDs, including catalog metadata; `opencode run ... --model provider/model` is an execution path. Callability depends on credentials, access, provider terms, rate limits, and whether interactive authentication is required. OpenCode discovery **must distinguish catalog_only from callable**. First establish a safe adapter prototype with controlled subprocess invocation, output parsing, `--format json` where appropriate, hard timeout and failure mapping; investigate when JSON events encode tool/agent behavior instead of direct single-turn text.

OpenCode can act as an orchestration agent with tools, not just a raw model proxy: **do not assume** raw-model and agentic OpenCode outputs are directly comparable. When necessary, benchmark the direct underlying provider instead or explicitly label the path `opencode-harness` with tool restrictions and harness version. No reading private OpenCode credential files.

## OpenAI / Anthropic

Direct provider APIs are optional plug-ins. `Claude Code` and `Codex` are **agent applications**, not interchangeable names for a single model API. Their configured/authenticated models cannot necessarily be accessed through API keys or subscriptions. V1 documents model-level provider integration and isolates future agent runs under `AgentAdapter`.

## Model metadata contract

- provider/model ID; model version/snapshot if available
- text/structured/tool/vision capabilities: supported/unsupported/unknown
- available vs catalog_only vs unknown vs unavailable
- local/remote flag (unknown if unclear)
- context length nullable
- token counts nullable
- rate/cost info nullable, source + units + date if present
- model quantization/hardware metadata nullable

Never hard-code a changing model list. Never treat free-tier catalog offers as guaranteed perpetual access.

## Comparable request conditions

Record prompts, system instructions, temperature, max output, stop policy, reasoning effort, tools off/on, timeouts, retries, streaming mode and provider-specific unsupported fields. If two models cannot be run under approximately equivalent harness, **annotate comparability limits** instead of forcing a misleading leaderboard.

## Failure taxonomy

ProviderUnavailable; AuthenticationRequired; ModelCatalogOnly; ModelNotFound; UnsupportedCapability; RateLimited; RequestTimeout; Cancelled; MalformedResponse; BudgetExceeded; NetworkDisabled; ProviderChanged; EvaluationInvalid; StorageError; RegistryVerificationFailed.
