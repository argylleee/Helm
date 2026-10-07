# V1 Architecture — Single Runtime, Isolated Boundaries

## Corrected decision versus earlier pack

Earlier guidance suggested Python/Typer/Rich and later bolting on npx. The new requirement `npx + interactive modern TUI + future GUI` makes that a fragile dual-runtime distribution story. **Use TypeScript + Node 24 LTS in a single npm package for V1.** Python is optional later for isolated offline code/test runners, not a mandatory dependency.

`node:sqlite` is still Node release-candidate as documented in Node 24.21; **pin/test the runtime and isolate SQL in a storage adapter**. If compatibility becomes problematic, use a free alternative behind the interface following an ADR, not an untested global switch.

## Boundaries

```text
npm binary (helm-eval)
├─ CLI commands (non-interactive) ─┐
├─ Ink-based terminal UX (TTY) ────┼─ Application service (use cases)
└─ Agent-host command/skill adapters┘         |
                                   ┌─────────┼───────────┬────────────┐
                                   |         |           |            |
                               Model     Benchmark    Recommendation   Registry
                              providers   engine        engine         client
                                   |         |           |            |
                                HTTP/CLI  evaluators   scoring       validated data
                                   └─────────┴───────────┴────────────┘
                                                     |
                                             ResultStore (SQLite)
```

## Proposed repository (one package, modular monolith)

```text
helm/
  package.json
  package-lock.json
  tsconfig.json
  AGENTS.md
  CLAUDE.md
  src/
    bin.ts
    app/{services,events}.ts
    cli/{router,commands,headless}.ts
    tui/{App,views,components,theme,keymap}.tsx
    domain/{models,tasks,benchmarks,results,errors}.ts
    providers/{base,ollama,lmstudio,opencode,openai,anthropic}.ts
    benchmarks/{loader,suite-selector,runner,evaluators,score}.ts
    registry/{manifest,verify,client,install}.ts
    storage/{interface,sqlite,migrations}.ts
    integrations/{installer,templates}.ts
    config/{config,secrets,defaults}.ts
  benchmark-packs/{coding,reasoning,instruction,structured}/
  integrations/templates/{claude,opencode,codex}/
  tests/{unit,contract,integration,tui,e2e,fixtures}/
  docs/
```

No separate GUI runtime in V1. Future GUI reuses `app/` + `domain/` + provider/store services as a library/API boundary rather than duplicating logic.

## Domain interfaces (conceptual TS; refine in Plan Mode)

```ts
type Metric<T> = { value: T | null; source: string; unit?: string; reasonUnavailable?: string };
type Availability = 'callable' | 'catalog_only' | 'unavailable' | 'unknown';
type Capability = 'supported' | 'unsupported' | 'unknown';

type DiscoveredModel = {
  provider: string;
  providerModelId: string;
  displayName: string;
  availability: Availability;
  capabilities: Record<string, Capability>;
  contextLength: number | null;
  isLocal: boolean | null;
  metadata: Record<string, unknown>;
};

type GenerationRequest = {
  model: DiscoveredModel;
  prompt: string;
  system?: string;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs: number;
};

type GenerationResult = {
  text: string;
  inputTokens: Metric<number>;
  outputTokens: Metric<number>;
  elapsedMs: number;
  providerRequestId?: string;
  normalizedParameters: Record<string, unknown>;
};

interface ModelProvider {
  readonly id: string;
  health(): Promise<{ status: 'ok' | 'degraded' | 'unavailable'; details?: string }>;
  discover(): Promise<DiscoveredModel[]>;
  generate(input: GenerationRequest, signal: AbortSignal): Promise<GenerationResult>;
}

interface ResultStore {
  migrate(): Promise<void>;
  recordRun(run: RunRecord): Promise<void>;
  recordTaskResult(result: TaskResult): Promise<void>;
  listRuns(query: RunFilter): Promise<RunSummary[]>;
}
```

Do not merge `ModelProvider` and `AgentAdapter`; agent adapter later includes workspace snapshot, tools, steps, filesystem outputs, patch, test results and container/sandbox lifecycle.

## Required invariants

- Core/business code imports no Ink/React or provider SDK types.
- TUI consumes typed application events and invokes application service actions.
- CLI and TUI route to **exactly the same services**.
- Registry is **data only**; never remotely download JS/evaluator code.
- Provider calls have explicit timeouts, bounded retries, structured errors and safe cancellation.
- No secret logging; model-generated output and benchmark datasets are treated as untrusted.
- `models` discovery excludes embedding-only models from text generation (or labels them noncallable for text benchmarks).
- SQLite writes are transactional and migrated; single-writer service prevents high-concurrency blocking.
- Event emitter and state store are bounded; no unbounded history kept in TUI memory.
- No raw generated-code execution without sandbox.

## Event architecture to enable GUI later

Application events have stable typed messages:
`model.discovered`, `benchmark.started`, `task.started`, `task.finished`, `benchmark.finished`, `registry.updated`, `error`.

TUI subscribes; headless CLI consumes and aggregates; future GUI can use the same events via a bridge. No benchmark logic inside a view.

## Free, reproducible environment

Node 24 LTS, npm lockfile, TypeScript strict mode, Ink, React, Zod, Vitest, free linter/formatter, Git, SQLite; fake provider transports. Install/run without a Python executable and without paid model access.
