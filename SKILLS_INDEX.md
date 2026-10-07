# Helm skills and engineering pack index

This index organizes the imported development pack by purpose. It does not approve an architecture or start application implementation. All original pack files stay at their imported paths so existing references and `PACK_MANIFEST.json` remain valid.

## Skills by role

| Role | Canonical source | Project activation | When to use |
| --- | --- | --- | --- |
| Development | [helm-engineering](skills/helm-engineering/SKILL.md) | `.agents/skills/helm-engineering/SKILL.md` for Codex | Planning, implementation, review, and integration of Helm |
| End-user evaluation | [portable Helm skill](skills/helm-evaluation/SKILL.md) | Deferred until the CLI is functional | Discover models, select suites, and report actual benchmark evidence |

The development skill is the only skill installed for this project. Its installed file is an exact copy of the canonical source; synchronize it if the source changes. Resolve its repository document references from the Helm project root. Do not install another `helm-engineering` copy into a second skill discovery path used by the same host.

The portable evaluation skill declares the name `helm`, even though its source directory is named `helm-evaluation`. It is a source template, not a second development skill or a working CLI integration.

## Future host integrations

These files remain templates. Do not activate them until Helm's headless CLI exists and the relevant host behavior has been verified.

| Host | Template | Intended project destination |
| --- | --- | --- |
| Claude Code | [Helm skill](integrations/templates/claude/.claude/skills/helm/SKILL.md) | `.claude/skills/helm/SKILL.md` |
| Codex | [Helm skill](integrations/templates/codex/.agents/skills/helm/SKILL.md) | `.agents/skills/helm/SKILL.md` |
| OpenCode | [Helm command](integrations/templates/opencode/.opencode/commands/helm.md) | `.opencode/commands/helm.md` |

See [development import instructions](DEV_SKILL_IMPORT.md) for other hosts' engineering-skill paths. Only Codex's project development skill is installed by this preparation step.

## Load references by task

Start with [AGENTS.md](AGENTS.md) and the engineering skill. Use the following map to load relevant documents on demand.

| Task | References |
| --- | --- |
| First planning session | [planning prompt](FIRST_PROMPT_PLAN_MODE.md), [requirements](SPEC/V1_REQUIREMENTS.md), [roadmap](ROADMAP.md), [acceptance checklist](ACCEPTANCE_CHECKLIST.md) |
| Domain contracts and shared core | [architecture](SPEC/ARCHITECTURE.md), [storage and result schemas](SPEC/STORAGE_RESULT_SCHEMAS.md) |
| Interactive TUI and headless CLI | [CLI UX](SPEC/CLI_UX_DESIGN.md), [design preview](design/helm-cli-preview.html) (mockup only) |
| Providers and callability | [providers](SPEC/PROVIDERS.md), [testing and security](RULES/TESTING_SECURITY.md) |
| Suites, evaluators, registry, and updates | [benchmarks and updates](SPEC/BENCHMARKS_AND_UPDATES.md), [storage and result schemas](SPEC/STORAGE_RESULT_SCHEMAS.md) |
| Installation and host integration | [installation specification](SPEC/INSTALLATION_AND_HOST_INTEGRATION.md), [import guide](DEV_SKILL_IMPORT.md), host templates above |
| Verification and security | [testing and security](RULES/TESTING_SECURITY.md), [acceptance checklist](ACCEPTANCE_CHECKLIST.md), [traceability](REQUIREMENTS_TRACEABILITY.md) |
| Worktrees and delegated ownership, when authorized | [agent worktrees](RULES/AGENT_WORKTREES.md), [handoff template](TASK_HANDOFF_TEMPLATE.md) |
| Context and durable decisions | [context rules](RULES/CONTEXT_MEMORY_TOKENS.md), [decisions](DECISIONS.md), [migration audit](MIGRATION_AUDIT.md) |
| External verification and tooling | [references](REFERENCES.md), [tools and costs](TOOLS_AND_COSTS.md) |

## Preparation boundary

- The imported pack contains specifications, rules, skills, and integration templates; it is not an implemented Helm application.
- The project directory had no Git repository at preparation time. Git initialization, commits, dependencies, worktrees, and application code are outside this organization step.
- `PACK_MANIFEST.json` describes the original imported files. This index and the installed project skill are local additions, outside that original manifest.
- Continue with `FIRST_PROMPT_PLAN_MODE.md` in the host's Plan Mode when project planning begins. Installing the skill does not change the current host mode; a new session may be needed for skill discovery.
