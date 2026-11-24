---
inclusion: always
---

# Credits guard (start balance 780 on Nov 22; the owner buys more if needed)

Plan and numbers: `docs/credit-plan.md`. Shell hooks cost no credits; agent-prompt hooks do.

## Rules
1. One spec task at a time. Never "Run all tasks". Stay in Supervised mode.
2. Sub-agents start only with the owner's approval. No Crew bots or unattended runs.
3. Do deterministic work in scripts and shell hooks, not in agent prompts. Run tests locally.
4. After every task, add a row to `docs/credit-log.md`: task id, "Est. Credits Used", tool calls, minutes, credits remaining.
5. Stop and ask if a task runs over 10 minutes or costs over 3 times the median of the last five tasks.
6. At most two retries of a failing check without a human decision.
7. At 240 or fewer credits remaining: pause and tell the owner, who decides whether to buy more. At 120 or fewer: no new feature work until the owner has bought credits or chosen to stay on fixes, tests, video and write-up. Nothing is cut for credits.

## Kill switch
Stop the turn in the IDE chat (CLI: Ctrl+C, to be verified). Then log it in `docs/friction-log.md`.