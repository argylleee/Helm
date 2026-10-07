# Distribution and Agent-Host Integration — V1

## Clarification: three independent interfaces

1. **`npx`** executes the published npm package's executable. Requires Node/npm and registry access on first uncached run.
2. **Git clone** installs from repository source using npm and lockfile.
3. **`/helm`** is a host-specific skill or command definition inside an AI-agent app, **not** the same mechanism as npm installation.

Installing with npx does NOT automatically install skills. Provide an explicit integrations installer after V1 package exists.

## Naming collision

Kubernetes Helm already installs an executable named `helm`. Protect users: **do not ship the default executable as `helm`**. Public product brand remains Helm. Proposed command `helm-eval`; npm package example `@YOUR_SCOPE/helm-eval` (placeholder — not yet checked or published). Make executable/package name an ADR before release. Never claim `npx helm` means this project.

## npm / npx route (publication-dependent)

```sh
npm exec --yes --package=@YOUR_SCOPE/helm-eval -- helm-eval
# After a single-bin package is published, `npx --yes @YOUR_SCOPE/helm-eval` may be supported; verify in CI.
```

Real package must include `bin` mapping to compiled JS with shebang, bundled production dependencies, cross-platform path handling and no postinstall execution. Run npm pack smoke test. Network dependency: first use and package update; `--offline` applies to benchmark execution, not fetching an uncached npm package. Clear errors when Node minimum isn't met.

## Git route

```sh
git clone https://github.com/<OWNER>/<REPO>.git
cd <REPO>
npm ci
npm run build
npm run start
# optional: npm run test
```

The real repo must supply those scripts and lockfile; `<OWNER>`/`<REPO>` are **placeholders**. Git clone installs source but does not implicitly create the host slash-command/skill.

## Agent host mapping (verified distinctions)

| Host | Host-native trigger | Template location (project) | Notes |
|---|---|---|---|
| Claude Code | `/helm` | `.claude/skills/helm/SKILL.md` | Runs a **skill prompt**; not the built-in `/btw` overlay |
| OpenCode | `/helm` | `.opencode/commands/helm.md` | Custom command template via `commands`; can load `.opencode/skills` separately |
| Codex | `$helm` | `.agents/skills/helm/SKILL.md` | Codex CLI skills are explicitly invoked via `$`; do NOT claim `/helm` support |

OpenCode loads some `.claude/skills/` and `.agents/skills/` too; avoid multiple duplicate skill names in the same project. The V1 installer should install only the appropriate host-selected template, check collisions, back up existing files on request and be idempotent.

## Critical limitation: native `/btw` overlay

Claude Code documents `/btw` as a built-in overlay for side questions. A custom user skill registers a slash command and can guide tool use but does **not** get arbitrary native UI component APIs. It cannot simply render a `Claude /btw` modal, and there is no documented general-purpose host-overlay injection contract. Do not hack terminal escape sequences into a captured tool output. In a real terminal, Helm has **its own** TUI dialog. Inside agent host, `/helm` provides a command-mediated textual summary.

## /helm skill safe contract

Host skill should:
1. clarify category/models if not provided;
2. run `helm-eval doctor --json` to verify installation (after user consent when host prompts);
3. optionally execute `helm-eval models --json` and `helm-eval ask '...' --json`;
4. show available suites/models/caveats; ask before expensive/networked benchmarks;
5. execute chosen benchmark via **headless command** with `--json`, bounded timeouts and explicit limits;
6. summarize actual JSON result; never invent scores;
7. if command unavailable, give installation steps, don't pretend work ran;
8. if user wants full interactive modal, tell them to open Helm in a standard terminal/PTY.

## CLI installer design

```sh
helm-eval integrations list
helm-eval integrations install --host claude --scope project
helm-eval integrations install --host opencode --scope project
helm-eval integrations install --host codex --scope project
helm-eval integrations uninstall --host claude --scope project
```

Required safeguards: file collision notice, `--dry-run`, idempotence, confirmation, no overwriting unowned files, diff preview, no unrequested global modifications, opt-in global scope. Detect host/version caveats, do not silently install paid agent software.

## Security boundary for skills

- Skill text is guidance, NOT executable extension to host renderer.
- Do not grant tool permission automatically or bypass approvals.
- Avoid shell interpolation of the user task: pass args via spawn(argv), not a shell string.
- Do not auto-send private repositories/files to remote models.
- JSON/stream size bounds; sanitize paths and environment values in output.
