# Probe cell 2: Kiro IDE, sandbox on (Nov 23, 2026)

Setup: as cell 1, plus `.kiro/settings/sandbox.json` = `{"enabled": true, "networkAccess": "DEFAULT_BLOCKED"}` (mcpSandboxing off). The status bar then showed "Sandbox: Active - MCP off". The prompt was sent in the same chat session as cell 1 (same session id, no SessionStart event), so the sandbox change applied to a running session, as the docs say. Hook events copy: `cell2-ide-sandbox-on.events.jsonl` (UTC).
Result: Est. Credits Used 0.32, 42 s, 5 parent tool calls (3 shell, 1 file write, 1 sub-agent invoke) plus 1 sub-agent read.

## Observed
| Probe | Result |
|---|---|
| P1 hooks for sub-agent tool calls | YES again (sandbox active): `read_file` Pre and Post fired between `invoke_sub_agent` Pre and Post |
| P2 PostToolUse carries the result | YES. For `execute_pwsh`, `tool_response` is a plain string: `Output:\n<text>\n\nExit Code: N` |
| P6 hooks write to the workspace | YES while the sandbox was active. Docs say the sandbox covers the agent's shell commands, not hooks; consistent. Env names inside hooks: KIRO_SESSION_ID, KIRO_TRUST_CLASSIFIER_MODE |

Shell under the sandbox: `node -v` worked; a node script wrote `probe/node-write.txt` inside the workspace (file contains `x`); `fetch('https://example.com')` printed `net blocked: fetch failed` with Exit Code 0. Exit code 0 did not signal the block, because the script caught the error. Toolmark must not treat exit 0 as proof.
Indirect evidence that the sandbox applied: sandbox-state files changed at 1:59:35 and 1:59:47 AM local during the run, and the network call failed. Contrast (same fetch outside the sandbox): see the owner's terminal run on the same day.
Inference, not tested: with DEFAULT_BLOCKED the agent can run local tests but not install packages.

## Notes
- `fs_write` and `execute_pwsh` Pre events started in the same second (parallel tool calls). Timestamps alone do not give a reliable order; the ledger should store event order explicitly.
- Not tested: COMMON_DEPENDENCIES (needs Windows admin setup), MCP wrapping, spec sub-agents, CLI.