# Toolmark guard (FR-8)

The guard is a `PreToolUse` command hook (`node src/guard.mjs`). It exits 2 and prints one line to stderr when an agent tool call would write to something the Owner holds. Probe P10 (`docs/probes/p10-pretooluse-exit2.md`) recorded that an exit 2 stops `fs_write`, `execute_pwsh` and `task_update` on the IDE and the CLI, for the main agent and for a spec sub-agent.

## What is protected

| Kind (in the message) | Paths |
|---|---|
| the ledger | everything under `.toolmark/` |
| the verifier config | the folder of the default config (`~/.toolmark/configs/`) |
| a Toolmark hook file | `.kiro/hooks/toolmark-*.json` (directly in that folder) |
| an owner-held test | any path matching an `ownerTests` glob in the verifier config |
| an owner command | a shell command with `cli.mjs verify` or `cli.mjs allow` |

`ownerTests` is an optional array of repo-relative globs in the verifier config: `*` matches anything except `/`, `**` matches anything including `/`, the rest is literal (case-insensitive on Windows).

## What the guard reads

Only the target path (`path`, `targetFile`, `sourcePath`, `destinationPath`, `tasksFilePath` by tool) and the shell `command`. It never matches the whole `tool_input`, so a text field that mentions `.toolmark/` does not block (P10 finding). The tool list is `GUARD_TOOLS` in `src/guard.mjs`; a test checks that every tool name in the P10 note is in it.

## Limits

- The shell match is text-only and best effort. A determined command can pass it (for example by building a path in pieces). This is why the ledger is hash-chained: a change outside the guard is detected by `ledger-verify`, not prevented.
- Symlinks are not resolved.
- The guard reads only the default config path. If you keep your config elsewhere (`--config`), `ownerTests` is not protected and the guard says so on stderr.
- When the config is missing or invalid, the guard protects the other paths and exits 0 with one stderr line.
- Not tested: custom agents, Kiro Web and Crew, MCP tools that write files.

## Hook files

The hook files `.kiro/hooks/toolmark-guard.json` (`PreToolUse`) and `.kiro/hooks/toolmark-gate.json` (`PreTaskExec`) register the guard and the gate. After these files exist, reload the window and check the Agent Hooks panel. From then on the guard blocks agent writes to `.kiro/hooks/toolmark-*.json`.
