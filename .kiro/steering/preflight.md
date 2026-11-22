---
inclusion: manual
---

# Preflight (run with `/preflight` before every task)

Answer each item in the chat before changing anything. Stop and ask the owner if an item fails.

## A. Context
1. Read `.kiro/steering/project-memory.md`. List the OPEN items that touch this task.
2. Which tier, step, and TODO item is this? Are its dependencies done? Is the previous tier exit check (A, B, or C) passed?
3. Is the task in a spec (`tasks.md`) with a requirement id? If not, update the spec first.

## B. Eligibility and rules
4. Is this work in the new repo, started on or after Oct 30, 2026, with no copied code? If anything pre-existing is used, note it for disclosure.
5. Does this contradict `docs/rules-summary.md` or the PRD? Only what is in `docs/PRD.md` may be built; if not, stop and ask for a PRD change.
5b. Repo rules: `/.kiro` committed and NOT in `.gitignore`; GitHub only; license visible; any pre-existing work disclosed.

## C. Safety
6. No secrets in files, logs, fixtures, or prompts. Fake credentials only.
7. The ledger is written only by hooks or the collector.
8. Any command Toolmark runs on its own is on the allowlist, has a timeout, and needs approval.

## D. Cost (see `credits-guard.md`)
9. Note the current credit counter. Run tasks one at a time (do not use "Run all tasks"). New workflows run in Supervised mode. Subagents need approval. Stop if one task seems to run away.
10. Check the thresholds (start 780): 240 or fewer credits left means stop stretch work; 120 or fewer means feature freeze. Keep the last 120 for video, write-up, fixes.
11. If the T2 demo is not ready by Nov 28, simplify the report (FR-9). The minimal guard (FR-8) stays.

## E. Method
11a. Plan the test first: which property or example proves this task? Prefer property-style tests for hashing, scoring, verdicts, and recovery.
12. Use the right Kiro feature for the job (spec, steering, hook, custom agent, sub-agent, MCP, Power, PBT, CLI) and note which one, with a proof (screenshot or output), in `docs/kiro-journal.md`. The Rules write-up must cover: IDE/CLI/Web/Crew differences, custom agents, hooks, specs vs vibe, steering, MCP, PBT, powers.
12b. MCP server: read-only only. It must never run the verifier or write the ledger.

## After the task
13. Run the tests. Do not mark the task done without evidence.
14. Write any friction in `docs/friction-log.md` (expected vs actual, evidence, workaround) and the Kiro feature used in `docs/kiro-journal.md`.
15. Update `docs/TODO.md` and `project-memory.md` (decisions, verified facts, ideas).
16. Commit on a branch, open a PR that cites the task and requirement, and note credits spent.
17. Check wording against `evidence-policy.md`.