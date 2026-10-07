# Provider setup and compatibility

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
