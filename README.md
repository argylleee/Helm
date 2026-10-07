# Helm

A model benchmarking application with an interactive terminal UI and a headless JSON CLI. The primary workflow uses models available through your signed-in agent platform, beginning with Codex, and selects curated tests from your task description.

**Working platform flow:** describe your task, select Codex models, review the request count, and press Enter to authorize the comparison. No local model server or separate API key is needed. A real 12-task comparison of GPT-6.1 Sol and GPT-6 Astra completed through Codex sign-in on Windows. Both answered all 12 correctly; this quick sample does not establish a best model.

Execution currently supports the audited native Codex CLI **0.160.1**, personal ChatGPT accounts, and machines without inherited system configuration. Other versions/configurations remain catalog-only with a diagnostic. macOS execution remains disabled pending isolation verification. Test fixtures are development checks, never model performance evidence.

**Local development release:** `0.1.0`. The private package identity `@helm-local/helm-eval` is a local packaging placeholder. Nothing has been published to npm. The executable is `helm-eval`, avoiding Kubernetes Helm's `helm` command.

## Start

Requires Node **24.12.0 or newer in the Node 24 release line** and npm. Production use needs no Python runtime.

```powershell
npm ci
npm run build
npm run start
```

An interactive terminal opens the Ink TUI. Enter your task description to see a matching benchmark, or press Enter to choose one. Select models with Space, continue with Enter, then authorize the run on the review screen. **/models** reads your Codex catalog; **/doctor** checks platform access. Helm uses Codex's managed sign-in without reading or copying credential files. Runs consume your Codex allowance.

The menu has one **/benchmark** entry. **/history** opens saved runs. `--plain` removes colors. Review and results show concise summaries; **d** reveals technical evidence. Direct local/API adapters remain available through `--platform direct`.

## Headless use

Use `node dist/bin.js` when stdout must contain only JSON; `npm run start` adds npm's own script banner.

```powershell
node dist/bin.js doctor --json
node dist/bin.js models --json
node dist/bin.js ask "Python debugging with JSON extraction" --json
node dist/bin.js benchmarks --offline --json
node dist/bin.js benchmark run coding --model codex/gpt-6.1-sol --model codex/gpt-6-astra --task-cap 12 --repeats 1 --timeout 60000 --max-requests 26 --effort low --allow-remote --yes --json
node dist/bin.js results latest --format markdown --output report.md
node dist/bin.js results latest --format html --output report.html
```

`ask` proposes curated suites. It makes no model call unless `--run` is provided. Unsupported workflows abstain; coding suites cover static/code-reading tasks rather than repository repair execution.

The model IDs above must appear in your own catalog. The request budget includes explicit callability probes. Codex does not expose a hard output-token cap; Helm enforces timeout and output-byte limits. Native authentication recovery can replay an unauthorized HTTP request, so the budget counts harness invocations rather than exact HTTP attempts or monetary spend.

Development-only deterministic workflow check (synthetic; excluded from real benchmark claims):

```powershell
node dist/bin.js benchmark run coding structured --fixture --offline --json --model fixture/reference --model fixture/baseline --task-cap 12 --repeats 1 --timeout 1000 --max-requests 50 --yes
node dist/bin.js history --json
node dist/bin.js results latest --json
node dist/bin.js results latest --format markdown --output report.md
node dist/bin.js results latest --format html --output report.html
```

Exports refuse to overwrite existing files. Results omit raw responses by default. Use `compare --runs idA,idB --json` for identical scheduled anchors under compatible conditions.

Quick runs use 12 tasks per selected suite once and produce preliminary measurements. Standard runs use 24 twice. Recommendations require 20 common distinct tasks, two repeats, 95% valid coverage, and equivalent harness/request settings; ties remain ties. This policy is not a statistical confidence claim.

## Providers and privacy

Codex is the default platform. Discovery reads the installed app-server catalog, authentication type and plan category; it does not generate text. Models retain their actual selector and supported reasoning efforts. A successful explicit probe verifies callability for that context. Each benchmark task runs as an ephemeral, text-only turn in an empty temporary directory with tools, plugins, hooks and workspace instructions disabled. Codex results carry a distinct `codex-harness` identity and cannot be ranked together with direct API results. Unsupported output-token and temperature parameters are recorded explicitly.

With `--platform direct`, Ollama and LM Studio use configured loopback HTTP endpoints. Helm never pulls models automatically. `probe provider/model` explicitly tests callability.

Direct OpenAI Responses and Anthropic Messages adapters require environment-variable API keys and `--allow-remote`. No remote benchmarking is implicit; paid/live calls are not part of the automated tests. Capability errors are reported rather than silently adapting prompts or settings. Some models reject temperature or output settings; use only compatible models. API credentials remain environment references and are never saved in config.

OpenCode has a separate harness boundary. Default discovery/execution subprocesses are disabled because safe plugin/config isolation has not been proven. The provider extension exposes an explicit catalog transport for audited native executables; this is not a claim of working live OpenCode benchmarking.

`--offline` / `--local-only` disable registry and remote provider traffic while permitting configured loopback model servers. HTTP redirects are refused. No telemetry or generated-code execution exists.

History/settings default to the OS application-data directory outside this checkout. `--data-dir <path>` isolates them. Full response retention is opt-in:

```powershell
node dist/bin.js config show --json
node dist/bin.js config set retainResponses true --json
```

Setting retention does not automatically include raw responses in exports. The TUI settings screen supports persistent privacy/offline/update toggles; results offer JSON/Markdown/HTML export and paginated evidence.

## Benchmark updates

Four bundled suites contain 128 active original CC0 tasks: 24 anchors and 8 dynamic tasks per suite. Historical generations remain immutable. All evaluators are built-in, deterministic and data-driven.

Production registry URL and Ed25519 public keys are intentionally unconfigured. Once an approved registry is configured, online TUI startup checks at most daily and automatically installs verified data. Headless runs never background-update; active runs remain pinned.

```powershell
node dist/bin.js update --check --json
node dist/bin.js update --apply --json
node dist/bin.js update --rollback reasoning-2026.10.0 --json
```

Data updates require trusted signatures, SHA-256 digests, schemas, immutable identities and bounded downloads. Application code updates separately through a new local package or future npm release.

## Host integrations

The installer supports project scope, dry-run/diff preview, explicit authorization, collision protection, backups, and owned-file uninstall:

```powershell
node dist/bin.js integrations list --json
node dist/bin.js integrations install --host codex --scope project --dry-run --json
node dist/bin.js integrations install --host codex --scope project --yes --json
```

Claude/OpenCode use `/helm`; Codex uses `$helm`. Templates invoke headless JSON commands and cannot inject host-native overlays. Host installation/invocation must be verified in the actual host before claiming live support.

## Verify

```powershell
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
npm run schemas:check
npm run packs:validate
npm run pack:check
npm run smoke:tarball
npm run smoke:source
```

Tests use isolated fixtures and require no API key, external endpoint, GPU, or paid provider. PTY tests use development-only native tooling. The CI workflow defines Windows/Linux/macOS jobs; local evidence is Windows only unless recorded otherwise.

See [methodology](docs/METHODOLOGY.md), [provider setup](docs/PROVIDERS.md), [security and recovery](docs/SECURITY.md), [release status](docs/RELEASE_STATUS.md), and [architecture decisions](docs/ADRS.md). The original imported development-pack README is preserved in [docs/IMPORTED_PACK_README.md](docs/IMPORTED_PACK_README.md); the imported specs remain design references, while current code/tests and ADR amendments describe implemented behavior.

Application code: MIT. Benchmark data: CC0-1.0 with per-task provenance. Public package scope, repository URL, production registry/signing keys, live providers/hosts and cross-platform release evidence remain release gates.
