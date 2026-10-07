# Worktrees, Subagents and Integration Protocol

## Plan first, implement second

User intends FIRST imported prompt to run in **Plan Mode**. Do not create worktrees, edit source or publish releases before a reviewed plan and accepted domain contracts.

## Safe parallelization

One worktree/branch per independent task. Suggested dependency DAG:

```text
[Plan + interface agreement]
          |
[core types + errors + schemas + CI scaffold]  ← serialize
          |
      +---+---------+-------------+-------------+
      |             |             |             |
 [provider fake] [registry]    [SQLite store] [Ink shell wireframe]
      |             |             |             |
      +-------- [runner/evaluators/scoring] -----+
                          |
                    [CLI integration]
                          |
                [host skill installer]
                          |
                [release/CI/E2E audit]
```

Do **not** parallelize modification of `package.json`, lockfile, shared domain schemas, central CLI command registration, root docs, migration index and scoring policy without exclusive ownership. Merge contracts before dependent branches.

## Each agent task contract

Must specify: objective, rationale, worktree + branch name, base commit, owned file globs, forbidden files, inputs/interfaces, allowed dependencies, invariants, acceptance criteria, exact tests, expected handoff files, risk/rollback.

## Rules for every agent

1. Inspect actual code/tests, not prior chat assumptions.
2. Never edit another worktree or commit shared files from another agent.
3. Keep one logical feature per PR/branch and limit diff size.
4. Use domain type contracts, not speculative convenience helper APIs.
5. Do not force-push, rewrite shared history or delete others' work.
6. Run targeted tests, typecheck/lint, inspect diff, report actual outcomes.
7. Never invent results or say “tests passed” without command output.
8. Review agent must be independent of implementation and check regression/security/schema risk.
9. Integration agent merges by dependency order, reruns full E2E and npm pack smoke test.
10. Any interface change triggers updated schema/tests/ADR before merge.

## Parallelism limit

Start at 2–3 agents once contracts are stable; scale based on merge/conflict rate, not nominal throughput. Use no background “infinite autonomous maintenance” promises. Integration is a single coordinated stage.

## Typical commands (run by development agent when appropriate)

```sh
git worktree add ../helm-wt-ollama -b feat/provider-ollama
git worktree add ../helm-wt-tui -b feat/tui-shell
# ... each agent runs in its own checkout
# integration only after reviewing all diffs and tests
```

Use project-level worktree-specific scratch files under a gitignored `tmp/` rather than shared writable coordination files.

## Handoff report

```
Branch/commit:
Owned files changed:
Behavior and compatibility:
Evidence (commands + results):
Open problems and unknowns:
Integration/migration risks:
Follow-up tests:
```
