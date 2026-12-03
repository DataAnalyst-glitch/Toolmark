# How Kiro was used

| Feature | Role in Toolmark | Status | Observed result | Without Kiro |
|---|---|---|---|---|
| Spec mode (IDE) | 3 specs: toolmark-core (19 tasks), toolmark-report (16), toolmark-loop (9); each task has its own `Check:` test file | Done | 44 tasks run with Start task; requirements and design reviewed before tasks ([AI log](ai-strategy-log.md)) | The tick would be a checkbox with no structure to verify against |
| Hooks | `PostToolUse` on `task_update`, `PostTaskExec`, `UserPromptSubmit`, `Stop` record claims; `PreToolUse` guard; `PreTaskExec` gate | Done | Probes cells 1 to 9, P10, P11 ([probes](probes/README.md)) | A tick could only be seen later from a `tasks.md` diff; tick-time evidence would be lost |
| Steering | always: project memory, evidence policy, credits guard; manual: preflight; fileMatch: report wording | Done | `report-wording` appears in the Agent Steering panel | Wording rules would have to be repeated in every prompt |
| Custom agent | `toolmark-reviewer`: read tools only, write and shell denied | Done | Agent loaded. Vibe-mode write attempt: not blocked (`fs_write: deny` is an instruction in Vibe mode, not a hard block; guard hook is the hard block). See [journal](kiro-journal.md) | — |
| MCP | read-only server: `toolmark_report`, `toolmark_verdicts` (redacted evidence for a CONTRADICTED claim) | Done | Tested over stdio in CI and the assistant sandbox; called by Kiro in the closed-loop demo. Run 1 finding F2: started from the Power install folder it answers "no ledger" until `--root <workspace>` is set in a workspace `.kiro/settings/mcp.json` ([journal](kiro-journal.md#closed-loop-demo-runs)) | A blocked agent could not read why it was blocked |
| Powers | `power/`: plugin.json, mcp.json, setup skill, self-contained server copy | Done | Imported from `power/` in 4:10 (Run 1, [journal](kiro-journal.md#closed-loop-demo-runs)); installs the collect hook only, gate and guard are added by hand; MCP needs `--root` (F2) | — |
| Property-based tests | fast-check properties across all three specs | Done | Found real defects: `-0` in a payload (core), a CR leaking into HTML (report) | — |
| CLI | probes P1 to P10 run on Kiro CLI V3 too | Done | Same tool names and keys as the IDE (P10) | — |
| Kiro Web | planning assistant: reviewed each task with sandbox tests, sent docs pull requests | Used | Wrote no product code ([authorship](authorship.md)); hooks not probed | — |
| Crew | not tried | Not tested | Crew hooks docs say task events do not fire there | — |

## Numbers (P7)
All numbers link to a file; none are stated without a source.

| Number | Value | Source |
|---|---|---|
| Tests | 464 passing | CI on PR #31; `npm.cmd test` on the owner PC |
| Spec tasks | 44 (19 + 16 + 9) | `.kiro/specs/*/tasks.md` |
| PBT defects found | 2 (`-0` payload, CR in HTML) | [friction-log.md](friction-log.md) rows 10, 16 |
| Probe cells | 11 (cells 1–9, P10, P11) | [docs/probes/](probes/README.md) |
| Self-audit | 65 of 71 PROVEN, 0 CONTRADICTED, 6 UNKNOWN | [self-audit.md](self-audit.md) |
| D1b credits | 5.82 | [credit-log-fixes.md](credit-log-fixes.md) |
| Power import time | 4:10 | [kiro-journal.md](kiro-journal.md#closed-loop-demo-runs) Run 1 |
| First verdict (clean run) | ~12 min | [kiro-journal.md](kiro-journal.md#closed-loop-demo-runs) Run 2 |

## Specs vs vibe
Spec tasks: 44, each verified by its own test. In toolmark-core, 10 of 19 ticked tasks still needed a fix found in review ([self-audit](self-audit.md), Number C). Vibe (Default chat) was used for about 15 small fixes outside `tasks.md`, each committed separately, and once by mistake for a whole task. D1b (report polish: board layout, labels, folder tabs) is the example: a spec built the report, a vibe chat polished it (5.82 credits, [fixes log](credit-log-fixes.md)). A tick written in a vibe chat as a plain `tasks.md` edit is not captured (Run 1, F1).

## Kiro surprised us
- Ticks are written by `task_update`; no `PostFileSave` fires for `tasks.md` (cell 6).
- Exit code 0 can hide a blocked action under the sandbox (cells 2 and 5).
- A hook file written outside the IDE stays "(disabled)" until the window is reloaded.
- `PreToolUse` stdout at exit 0 showed no effect on the agent (P9); exit 2 does block, on IDE and CLI, for sub-agents too (P10).
- A probe hook that matched its own text blocked Kiro from fixing it (P10).
- The repository state is read from git and the ledger, as with any tool, rather than from an agent summary.
