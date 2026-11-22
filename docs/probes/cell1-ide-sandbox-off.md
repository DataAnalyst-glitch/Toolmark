# Probe cell 1: Kiro IDE, sandbox off (Nov 23, 2026)

Setup: Kiro IDE (version not yet recorded), Default agent, Supervised mode, sandbox Off. Hooks from `.kiro/hooks/probe-record.json` record each event's STDIN to `.toolmark-probe/events.jsonl` (copy: `cell1-ide-sandbox-off.events.jsonl`, timestamps UTC). One prompt: create a file, run `node -v`, append a line, ask the general-purpose sub-agent to read README.md.
Result: Est. Credits Used 0.3, 48 s, 4 parent tool calls plus 1 sub-agent tool call.

## Observed
| Probe | Result |
|---|---|
| P1 hooks for sub-agent tool calls | YES. `read_file` Pre and Post fired between `invoke_sub_agent` Pre and Post. They carry the parent session id; no field marks the sub-agent. Only the general-task-execution sub-agent was tested |
| P2 PostToolUse carries the result | YES: field `tool_response` exists (content not inspected) |
| P3 PreTaskExec/PostTaskExec fields | NOT TESTED |
| P4 non-zero Stop makes the agent act again | NOT TESTED |
| P5 PreTaskExec blocks a task | NOT TESTED |
| P6 hooks write to the workspace | YES with sandbox off. Hook env names seen: KIRO_SESSION_ID, KIRO_TRUST_CLASSIFIER_MODE. Inside or outside the sandbox: not tested |
| P7 read truncation | NOT TESTED |
| P8 CLI --tui hooks | NOT TESTED (CLI not run yet) |

## Fields per hook
- SessionStart: session_id, hook_event_name, cwd
- UserPromptSubmit: session_id, hook_event_name, cwd, prompt
- PreToolUse: session_id, hook_event_name, cwd, tool_name, tool_input
- PostToolUse: session_id, hook_event_name, cwd, tool_name, tool_input, tool_response
- PostFileCreate and PostFileSave: session_id, hook_event_name, cwd, file_path
- Stop: session_id, hook_event_name, cwd
Tool IDs seen: fs_write, execute_pwsh, read_file, invoke_sub_agent.

## Notes
- The chat showed `second line"` for the Add-Content output, but the file contains the two correct lines. A display artifact, not a file defect.
- The sub-agents page lists "Hook triggers" as isolated per sub-agent. In this one cell the workspace hooks still fired for the sub-agent's tool call. The reason is not determined; other sub-agent types and surfaces may differ.

## Use for Toolmark
- `PostFileSave` on `tasks.md` and `PostToolUse` can feed claim extraction (FR-1, D3 fallback).
- `UserPromptSubmit` gives the prompt text for D6.
- Sub-agent work can be attributed by the time window between `invoke_sub_agent` Pre and Post.