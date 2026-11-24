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
P3, P4, P5 (task hooks and blocking), spec sub-agents, custom agents, COMMON_DEPENDENCIES (needs Windows admin setup), MCP wrapping. P7 (read truncation) is skipped: it only serves an idea outside the PRD.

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
- P4 (non-zero `PostTaskExec` or `Stop` makes the agent act again): not tested yet. FR-10 requires it, and the collector design exits 1 when it cannot write the ledger, so it is scheduled together with P7 and P9 in one probe session before core task 15 (collector).
- P7 (read truncation): not tested yet; FR-10 lists it. Scheduled with P4 and P9 before core task 15. The idea it serves (I-29) stays outside the PRD.