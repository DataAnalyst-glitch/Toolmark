# Probe cell 3: Kiro CLI 3.3.0, default TUI, sandbox off (Nov 23, 2026)

Setup: `kiro-cli chat` in the workspace, default interface (the new TUI), `.kiro/settings/sandbox.json` = `{"enabled": false}`. One-line prompt: create `probe/hello3.txt`, run `node -v`, ask the general-purpose sub-agent to read README.md, reply DONE. Hook events copy: `cell3-cli-tui-sandbox-off.events.jsonl` (UTC).

## Observed
| Probe | Result |
|---|---|
| P8 hooks in the default TUI | YES. SessionStart, UserPromptSubmit, PreToolUse, PostToolUse, PostFileCreate, PostFileSave and Stop all fired in kiro-cli 3.3.0. Issue #7828 reported hooks skipped with --tui; not reproduced here. The issue page was not read, and the affected version is unknown |
| P1 in the CLI | YES. `read_file` Pre and Post fired between `invoke_sub_agent` Pre and Post, with the parent session id |
| P2 in the CLI | Same fields as the IDE; `tool_response` is the string `Output:\n...\nExit Code: N` |
| Tool IDs | Same as the IDE: fs_write, execute_pwsh, read_file, invoke_sub_agent |

## Notes
- Hook environment in the CLI exposes many more `KIRO_*` variable names than in the IDE (names recorded only, never values), including KIRO_VERSION, KIRO_SESSION_ID and KIRO_AGENT_ENGINE.
- The CLI fires SessionStart for each new session. In the IDE, cells 1 and 2 shared one session, so SessionStart appeared only once.
- Est. Credits Used was not captured for this cell.
- Not tested: --legacy-ui, CLI with the sandbox on, spec task hooks.

## Use for Toolmark
KIRO_VERSION from the hook environment could record the Kiro version in the ledger baseline (value not inspected yet).