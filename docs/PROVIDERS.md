# Provider setup and compatibility

## Codex platform (default)

Sign in through Codex and run Helm. No separate API key or local LLM server is required. Discovery reads the managed model catalog without generating text. Select models in the terminal UI; Enter on Run review explicitly authorizes requests using your Codex allowance. Headless runs require `--allow-remote`, explicit models, task cap, repeats, timeout and request budget. `--effort low` is the default and is recorded for comparison.

The text-only harness is gated to native `codex-cli 0.160.1`, personal ChatGPT plans and absent inherited machine configuration. Unsupported versions, managed accounts/configuration and macOS remain catalog-only with concrete diagnostics. User/project configuration, instructions, shell/editing tools, MCP, plugins, hooks, apps and network tools are denied using a source-audited static model catalog and fixed invocation flags. Each task uses an empty temporary working directory and ephemeral conversation; Helm never executes generated code.

Helm records a separate `codex-harness` execution class, policy/instruction identity, requested reasoning effort and source-tagged usage. The native JSON event stream does not expose an effective model revision/effort, and hard output-token/temperature settings are unsupported. Timeout and byte limits are enforced. Generation/stream retries are disabled; native authentication recovery can independently replay an unauthorized HTTP request. Maximum requests therefore limits harness invocations, not exact HTTP attempts, tokens or cost.

On 2026-10-08, an explicit Sol probe and a real quick comparison of `gpt-6.1-sol` and `gpt-6-astra` completed on Windows: 12 common coding tasks per model, one repeat, low reasoning effort, all 24 trials valid and correct. This small static JavaScript code-reading sample cannot establish general coding ability or a best model. See the execution handoff for the recorded run ID and evidence.

## Local runtimes

Start Ollama separately with a model you already downloaded; default URL is `http://127.0.0.1:11434`. Helm uses `/api/tags` and non-streaming `/api/generate`. It does not download or pull models.

Start LM Studio's local API server; default URL is `http://127.0.0.1:1234`. Helm uses native `/api/v1/models` and `/api/v1/chat`, excludes embedding models, disables integrations, and sets `store:false`. If server authentication is enabled, supply `LM_API_TOKEN` in the process environment. Download/load models through LM Studio yourself.

Change endpoints with `config set ollamaUrl` or `config set lmstudioUrl`. Remote addresses need `--allow-remote`; offline mode allows loopback only. Redirects and endpoint credentials/query strings are rejected.

## Direct hosted APIs

Use `OPENAI_API_KEY` for OpenAI Responses or `ANTHROPIC_API_KEY` for Anthropic Messages. Alternative environment-variable names can be saved as references; keys themselves never enter settings. Discover models with `models --allow-remote --json`, and select explicit IDs like `openai/<model-id>` or `anthropic/<model-id>`. All automated benchmark bounds must be supplied. Paid calls remain opt-in and separate from default tests.

Helm sends one task at a time with no tools, bounded output, and no prior conversation. OpenAI response storage is disabled with `store:false`; this is not a universal zero-retention promise. Request parameters unsupported by a model return `UnsupportedCapability`. No hardcoded catalog or universal compatibility claim exists. Authentication, quota, model revisions and provider terms can change.

## OpenCode

The adapter is a distinct `opencode-harness` and fails closed for execution. Ambient plugins and merged configuration can have side effects, so the application does not spawn the installed CLI by default. A bounded native-executable catalog transport is available to an explicitly audited integration; it produces `catalog_only` records and never makes them executable. Offline OpenCode calls remain disabled.

## Verification status

All four HTTP adapters have fake transport contract tests. Missing tokens, malformed output, rate limits, redirects/network boundaries and usage normalization are covered. No real Ollama, LM Studio, OpenAI, Anthropic or OpenCode model call was made during implementation. Before releasing live-support claims, separately test server/API version, discovery, explicit probe, two curated tasks, usage provenance, cancellation and authentication/error behavior with authorized access. Subscription login to a coding agent is not assumed to grant direct API access.
