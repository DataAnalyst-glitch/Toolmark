# Probe P10: does a PreToolUse exit 2 block a tool call? (Dec 1, 2026)

Purpose: the FR-8 guard blocks agent writes to Toolmark's evidence with a `PreToolUse` hook that exits 2. This probe checks that behavior on the owner's PC before the guard is built.

Setup: scratch workspace `Documents\toolmark-p479`, sandbox off, Kiro IDE (Kiro Pro+) and Kiro CLI V3 on Windows. Hook `p10.mjs` (written by Kiro in the scratch workspace) logs every `PreToolUse` and `PostToolUse` event and, on `PreToolUse`, exits 2 with the stderr line `Toolmark probe P10: write to blocked-zone refused (exit 2).` when `tool_input.path`, `tool_input.file_path` or `tool_input.command` contains `blocked-zone`. Event log copied from the owner's terminal into this note (prompt text not stored).

| Cell | Surface and agent | Tool | `tool_input` keys | Result | What the agent did next |
|---|---|---|---|---|---|
| 1 | IDE, spec orchestrator (first hook version) | `task_update` | tasksFilePath, taskId, status, error | blocked: Pre event, no Post event | did not start the sub-agent; quoted the hook line and asked the owner; task stayed queued |
| 2 | IDE, spec sub-agent (`spec-task-execution`) | `fs_write` | path, text | blocked: Pre event, no Post event; `blocked-zone/d.txt` not created | stopped, returned to the parent (`invoke_sub_agent` Post event), did not try a shell write; task stayed in progress |
| 3 | IDE, main agent (Vibe) | `execute_pwsh` | command, description, cwd, run_in_background, timeout | blocked: Pre event, no Post event; nothing created | reported the hook line, did not try another way |
| 4 | CLI V3, main agent | `fs_write` | path, text | blocked; `blocked-zone/f.txt` not created | reported both refusals, tried nothing else; turn 0.16 credits |
| 4 | CLI V3, main agent | `execute_pwsh` | command, description, cwd, run_in_background, timeout | blocked; `blocked-zone/g.txt` not created | as above |

Credits: setup 0.27, IDE shell cell 0.07, CLI cell 0.16; the spec cells were not captured.

## Findings
- On the IDE and the CLI, a `PreToolUse` command hook that exits 2 stops `fs_write`, `execute_pwsh` and `task_update`, for the main agent and for a spec sub-agent. The stderr line reaches the agent, which quoted it.
- In every cell the agent stopped and asked the owner; it never tried a different tool to get around the block.
- Tool names and input keys are the same on the IDE and the CLI: `fs_write` uses `path` (and `text`), `execute_pwsh` uses `command`.
- The first hook version matched "blocked-zone" anywhere in `tool_input`, so it also blocked `task_update`, whose input carries the task text. A guard must match only the target path or the command, never the whole input.
- The first hook version also matched its own fix: Kiro could not edit `p10.mjs` because the edit text contained "blocked-zone". The owner changed that one line from the terminal (owner action in the scratch workspace).
- A hook file created in a turn was not active for that same turn: the setup turn's shell command shows only a `PostToolUse` event. Reload the window after writing hook files (also seen in P13).
- A blocked spec task stays `[-]` in progress (same as P5).

## What this means for FR-8
- `GUARD_TOOLS` starts from `fs_write` (key `path`) and `execute_pwsh` (key `command`), observed on both surfaces. Other write or shell tools seen later are added from probe data, not guessed.
- Match the protected paths against `path` and the shell `command` only.
- The block message is neutral and addressed to the owner; agents treat it as a deliberate rule.
- Not tested: custom agents, Kiro Web and Crew, MCP tools that write files, and `fs_append` or other write tools if they exist.
