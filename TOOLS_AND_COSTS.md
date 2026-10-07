# Free-first Toolchain & Cost Caveats

| Layer | Default choice | Free development use? | Caveats |
|---|---|---|---|
| Runtime/package | Node.js 24 LTS + npm | Yes | `node:sqlite` RC, pin/test minimum minor |
| Language/type | TypeScript strict + `tsc` | Yes | Type checking is not runtime validation |
| TUI | Ink + React + optional `@inkjs/ui` | Yes | Version/license/security must be checked at implementation |
| Validation | Zod | Yes | Generate/publish stable schemas |
| Storage | SQLite via isolated adapter | Yes | Node built-in SQLite RC in Node24; fallback ADR possible |
| HTTP | Node `fetch`/undici | Yes | Timeouts, abort, auth, retries |
| Tests | Vitest; terminal PTY harness | Yes | PTY on Windows may need alternative test strategy |
| Formatting | Biome or free ESLint/Prettier | Yes | Choose one consistent set in Plan Mode |
| Version control | Git + worktrees | Yes | Parallel work increases merge risk |
| Distribution | npm + GitHub Releases | Free options | Publishing/account/repo constraints apply; don't assume unlimited free CI |
| Model runtime | Ollama | Local no per-token API fee | Models, RAM/VRAM, electricity, downloads |
| Model runtime | LM Studio | Local model workflow | Check application licensing and supported platforms |
| Optional model APIs | OpenAI/Anthropic/provider via OpenCode | Not guaranteed free | Usage/plan/auth/rate limitations |
| Coding agent | Claude Code / Codex | Optional | Agent usage may be paid; not required by V1 |

Avoid mandatory cloud servers, GPU renting, proprietary paid evaluators, mandatory telemetry and hosted-only tests.
