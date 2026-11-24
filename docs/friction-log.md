# Friction log (expected vs actual, evidence, workaround)

Wording follows `evidence-policy.md`: "observed", "documented limitation", "cause not determined". Evidence files are in `docs/probes/`.

| # | Date | Expected | Actual | Evidence | Workaround |
|---|---|---|---|---|---|
| 1 | Nov 23 | A ticked task in `tasks.md` triggers a file-save hook | No `PostFileSave` for `tasks.md`; the tick is written by the `task_update` tool | cell6-ide-spec-tasks.* | Capture ticks from `PostToolUse` (`task_update`) and `PostTaskExec` |
| 2 | Nov 23 | The agent runs steps in the order written in the prompt | Tool calls ran in parallel; a shell write failed with ENOENT because the folder did not exist yet; the agent noticed and re-ran the step | cell5-cli-sandbox-on.summary.txt | The ledger stores event sequence numbers |
| 3 | Nov 23 | A blocked network call returns a non-zero exit code | `net blocked: fetch failed` with Exit Code 0 (the script caught the error) | cell2, cell5 | Exit code 0 is never treated as proof |
| 4 | Nov 23 | A `PreTaskExec` hook that exits 2 leaves the task untouched | The task did not run, but its status was already `[~]` (in progress) | cell6 | Do not read `[~]` as "running" |
| 5 | Nov 23 | A completed task has been checked | The agent said it had not checked the file and ran no tests; `task_success` was true and the box was ticked | cell6 | This is the gap Toolmark checks |
| 6 | Nov 23 | Sub-agents page lists hook triggers as isolated per sub-agent | Workspace hooks fired for sub-agent tool calls (general-task-execution and spec-task-execution). Cause not determined | cells 1 to 4, 6 | Attribute sub-agent work by time window |
| 7 | Nov 23 | `--legacy-ui` opens the classic UI | The hook env name `KIRO_CLASSIC_NUDGE_RELAUNCHED` appeared; the footer still looked like the new TUI. Inconclusive | cell4 | Not pursued |
| 8 | Nov 23 | (own process) pasting a generated PowerShell block once | An old block pasted again overwrote `docs/PRD.md` twice | commits 7fed8fe, 77c2fb4 | `git restore` from an earlier commit; PRD set read-only |
| 9 | Nov 24 | (own process) pasting a large script into PowerShell | The chat copy button failed for a 33 KB block; when split, `\n` escapes inside strings arrived as real line breaks and the script failed with a SyntaxError (no files changed) | owner terminal output, Nov 24 | Repo moved to GitHub; the Kiro Web assistant now sends changes as pull requests |
| 10 | Nov 24 | Example tests cover the ledger round trip | fast-check found -0 in a payload: stored as 0, held in memory as -0, deepEqual failed. The run had passed before, the failure appeared on a later random run | test/ledger.test.mjs Property 3; commit 7518a93 | Store the canonical payload; keep the property test strict |
| 11 | Nov 24 | Small fixes to finished tasks can be asked in the spec chat | The spec chat runs in orchestrator mode and only dispatches staged tasks; it proposed re-opening a finished task | Use a Default agent chat for fixes outside tasks.md |
| 12 | Nov 24 | Only tasks.md changes when a spec task's status changes | Kiro also writes .kiro/specs/toolmark-core/tasks.meta.json; it appears in every task commit (1c099ad to 593d149) | git log -- .kiro/specs/toolmark-core/tasks.meta.json | Excluded from the tree fingerprint |
| 13 | Nov 24 | Hooks in `.kiro/hooks/*.json` activate when a session starts; `enabled` defaults to true (docs) | A hook file written by a script before the folder was opened was listed "(disabled)" while its detail showed "Hook enabled"; nothing ran until Developer: Reload Window | cell7-p479-ide (Task 1 run left no events) | Setup and smoke check tell the user to reload and check the Agent Hooks panel |
| 14 | Nov 24 | `PreToolUse` stdout at exit 0 reaches the agent | No code word from the hook line appeared in any reply, IDE or CLI | cell7-p479-ide, cell9-p479-cli | FR-18 as written has no observed effect; owner decides |
| 15 | Nov 24 | A failing `Stop` hook is only logged | Its stderr reached the agent, which spent one more reply (credits) on it, IDE and CLI | cell7-p479-ide, cell9-p479-cli | Collector error text stays neutral and addressed to the owner |
