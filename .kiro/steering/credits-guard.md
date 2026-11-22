---
inclusion: always
---

# Credits guard (start balance 780 on Nov 22; no more credits are coming)

Plan and numbers: `docs/credit-plan.md`. Shell hooks cost no credits; agent-prompt hooks do.

## Rules
1. One spec task at a time. Never "Run all tasks". Stay in Supervised mode.
2. Sub-agents start only with the owner's approval. No Crew bots or unattended runs.
3. Do deterministic work in scripts and shell hooks, not in agent prompts. Run tests locally.
4. After every task, add a row to `docs/credit-log.md`: task id, "Est. Credits Used", tool calls, minutes, credits remaining.
5. Stop and ask if a task runs over 10 minutes or costs over 3 times the median of the last five tasks.
6. At most two retries of a failing check without a human decision.
7. When 240 or fewer credits remain: stop stretch work. When 120 or fewer remain: feature freeze (fixes, tests, video, write-up). Never spend the last 120 on features.

## Kill switch
Stop the turn in the IDE chat (CLI: Ctrl+C, to be verified). Then log it in `docs/friction-log.md`.