# Probe results (T1): sandbox x surface matrix, Nov 23, 2026

Environment: Windows, Kiro IDE (version not recorded), kiro-cli 3.3.0, node v24.15.0. Recorder: `scripts/probe-record.mjs`. Evidence per cell: `.events.jsonl` (raw hook events, UTC), `.summary.txt` (script output), and for cells 1 to 3 a `.md` note.

| Cell | Surface | Sandbox | Est. credits | Evidence |
|---|---|---|---|---|
| 1 | IDE | off | 0.3 | cell1-ide-sandbox-off.* |
| 2 | IDE | on (DEFAULT_BLOCKED) | 0.32 | cell2-ide-sandbox-on.* |
| 3 | CLI, default TUI | off | not captured | cell3-cli-tui-sandbox-off.* |
| 4 | CLI, `--legacy-ui` flag | off | 0.37 | cell4-cli-legacyflag-sandbox-off.* |
| 5 | CLI, default TUI | on (DEFAULT_BLOCKED) | 0.25 | cell5-cli-sandbox-on.* |

## Findings
1. The seven recorded hooks (SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostFileCreate, PostFileSave, Stop) fired in all five cells.
2. P1: tool calls made by the general-purpose sub-agent triggered the workspace hooks (cells 1, 2, 3, 4). They carry the parent session id; no field marks the sub-agent. Spec sub-agents and custom agents were not tested yet.
3. P2: `PostToolUse` carries `tool_response`. For shell commands it is a string `Output:\n...\nExit Code: N`. Exit code 0 can hide a blocked action: the sandboxed network call printed `net blocked: fetch failed` with Exit Code 0 (cells 2 and 5).
4. Sandbox (DEFAULT_BLOCKED): shell commands run, workspace writes work, network is blocked. Hooks still ran and wrote their events (cells 2 and 5), consistent with the docs saying the sandbox covers the agent's shell, not hooks. The CLI footer showed `sandboxed`.
5. Parallel tool calls: events interleave and prompt order is not execution order. In cell 5 a shell write failed with ENOENT because the `probe/` directory did not exist yet; the agent noticed the race, said so, re-ran the step and it succeeded. This was not a sandbox effect.
6. P8: hooks run in the default CLI TUI of kiro-cli 3.3.0. The `--legacy-ui` comparison is inconclusive (cell 4).
7. The CLI prints credits per turn. In hooks, the CLI exposes many `KIRO_*` variable names (including KIRO_VERSION); the IDE exposed only KIRO_SESSION_ID and KIRO_TRUST_CLASSIFIER_MODE. Names only; values were not recorded.
8. Outside-sandbox contrast for the network call: see `contrast-net-outside-sandbox.txt`.

## Not tested
Custom agents, COMMON_DEPENDENCIES (needs Windows admin setup), MCP wrapping. P3 and P5 were tested in cell 6; P4, P7 and P9 in cells 7 to 9.

## What this means for Toolmark
- Capture sources available on the IDE and the default CLI TUI: PostToolUse (with result), PostFileSave and PostFileCreate (file path), UserPromptSubmit (prompt text for D6).
- Store a sequence number for every event; do not rely on timestamps for order.
- Never treat exit code 0 as proof. Claims are checked by the owner-side verifier.
- Coverage rows (FR-6): task and tool hooks Captured on the tested surfaces; sub-agent hooks Captured for the general-purpose sub-agent only.
## Cell 6: spec task run in the IDE (Nov 23, 2026)
Evidence: `cell6-ide-spec-tasks.*`. A throwaway spec with three tiny tasks; Task 1 was run with "Start task", Task 2 with a block marker.

- Sequence for Task 1: `task_get`, then `task_update` (in progress) with `PreTaskExec`, then `invoke_sub_agent` (`spec-task-execution`), then that sub-agent's own `list_directory`, `read_file` x3 and `fs_write` calls (hooks fired for them, with the parent session id), then `task_update` (completed) with `PostTaskExec`, then `Stop`.
- P3: `PreTaskExec` carries session_id, hook_event_name, cwd, spec_name (it holds the path of `tasks.md`) and task_name. `PostTaskExec` adds `task_success` (true here).
- The tick is written by the `task_update` tool, not by `fs_write`. No `PostFileSave` fired for `tasks.md`. File-save hooks miss ticks; capture them from `PostToolUse` (`task_update`) and `PostTaskExec`.
- The agent reported it had not checked the file and ran no tests, yet `task_success` was true and the box was ticked. That is a completion claim without evidence.
- P1 for spec sub-agents: YES, hooks fired for the `spec-task-execution` sub-agent's tool calls.
- P5: with the marker `.toolmark-probe/block-pre`, a `PreTaskExec` hook that exits 2 stopped Task 2 before the sub-agent started (no sub-agent call, no file written). The task status had already changed to in progress (`[~]`) and stayed. What Kiro displayed in the chat was not captured.
- P4 and P7: tested on Nov 24, see "Cells 7 to 9" below.

## Cells 7 to 9: P4, P7, P9 (Nov 24, 2026)
Scratch workspace `Documents\toolmark-p479`, kit in `scripts/p479/`, sandbox off, Kiro CLI V3. Evidence: `cell7-p479-ide.events.jsonl` (IDE: spec Task 2 from 06:13, big.txt read from 06:21) and `cell9-p479-cli.events.jsonl` (CLI). The hook stores prompt length, not prompt text. Est. credits: IDE Task 1 run 0.62 (hooks not loaded, no events), IDE Task 2 0.64, IDE read not captured, CLI 0.28. There is no cell 8: both IDE runs were saved in one file.

| Probe | IDE | CLI |
|---|---|---|
| P4 `PostTaskExec` exit 1 | The task stayed completed; the agent did not mention it; no further tool calls | Not tested (spec task run in the IDE only) |
| P4 `Stop` exit 1 | The stderr line reached the agent and it replied again ("A Stop hook reported a deliberate failure ... so I took no action"); no tool calls; no second `Stop` event | Same: one extra reply, no tool calls |
| P7 one `read_file` of a 6000-line file | Response cut at the 30000-character limit (line 577 of 6000); the tool added "This read hit the 30000-character limit. To continue, use offset 576." | Same limit, same note |
| P9 `PreToolUse` stdout at exit 0 | The hook printed a line asking for a code word (MARIGOLD on `task_update` completed, LANTERN on `read_file`) 5 times, including for the spec sub-agent; no code word appeared in any reply | Printed once for `read_file`; LANTERN did not appear |

Other observations:
- A hook file written by a script before the folder was opened was listed as "(disabled)" in the Agent Hooks panel; the hook detail showed "Hook enabled" on. Task 1 ran with no events. After "Developer: Reload Window" all six hooks ran and the label went away. The docs say hooks activate when a session starts and `enabled` defaults to true.
- "Start task" did not fire `UserPromptSubmit` (cells 6 and 7). A typed prompt did (prompt length 172 in both surfaces).
- Order at the tick: `PreToolUse task_update` (completed), then `PostTaskExec`, then `PostToolUse task_update`.
- The `task_update` input is `{tasksFilePath, taskId, status, error}`; `status` is `in_progress` or `completed` (cells 6 and 7).

What this means for Toolmark:
- P9: no sign that `PreToolUse` stdout at exit 0 reaches the agent on either surface. Whether the agent saw the line and ignored it was not determined. FR-18 as written has no observed effect (owner decision pending).
- P4: a collector that exits 1 gives the agent one more turn and its stderr text. The message must be neutral, address the owner, and contain no instruction for the agent.
- P7: an agent's "I read the output" covers at most 30000 characters per read; the owner-side verifier uses the exit code instead.
- Setup (FR-14, FR-17): tell the user to reload the window and check the Agent Hooks panel after the hook file is written; the smoke check should say so when no events were recorded.
- OWNER_DECISION prompt matching only sees typed prompts, not "Start task" clicks.
