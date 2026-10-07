# Helm — AI agent instructions (thin entrypoint)

Work from actual files/tests; don't trust conversational memory over code. **On first prompt use Plan Mode only.** Start with `FIRST_PROMPT_PLAN_MODE.md`, and load relevant specs/rules by task. Read `skills/helm-engineering/SKILL.md` before significant implementation changes.

Non-negotiable: accuracy, runtime/schema correctness, immutable benchmark generations, no generated-code execution on host, no invented metrics, no secrets, no paid API requirement for tests, no unsupported `/btw` host-UI claims. V1 is TypeScript/Node with interactive Ink TUI + headless CLI; `helm-eval` is provisional binary. Provider interface != agent interface. One worktree/agent/owned scope. Run tests and report exact evidence. Persist decisions in ADRs/handoffs, not hidden context.
