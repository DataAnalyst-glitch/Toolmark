---
name: toolmark-setup
description: Set up Toolmark in this workspace in three steps: the collect hook, the owner's verifier config, and the wording rules.
---
# Set up Toolmark

Toolmark checks every ticked Kiro task with the owner's own test. In this guide `<server-dir>` is the folder that holds this power's `server` folder (the `power/server` folder). Replace it with that real path before writing anything.

You (the agent) only prepare files and explain. You never run `verify`, `allow` or `init` yourself. Those commands record owner decisions, so you tell the user to run them in their own terminal.

## Step 1: Create the collect hook

Ask the user to approve first. Only after the user says yes, create `.kiro/hooks/toolmark-collect.json` with this content (replace `<server-dir>` with the real folder):

```json
{
  "version": "v1",
  "hooks": [
    { "name": "toolmark-collect-prompt", "trigger": "UserPromptSubmit", "action": { "type": "command", "command": "node <server-dir>/src/collector.mjs" } },
    { "name": "toolmark-collect-task-update", "trigger": "PostToolUse", "matcher": "task_update", "action": { "type": "command", "command": "node <server-dir>/src/collector.mjs" } },
    { "name": "toolmark-collect-task-exec", "trigger": "PostTaskExec", "action": { "type": "command", "command": "node <server-dir>/src/collector.mjs" } },
    { "name": "toolmark-collect-stop", "trigger": "Stop", "action": { "type": "command", "command": "node <server-dir>/src/collector.mjs" } }
  ]
}
```

Then tell the user to reload the window and check the Agent Hooks panel.

You should see four hooks named `toolmark-collect-...` in the Agent Hooks panel after the window reloads, and a `.toolmark/ledger.jsonl` file after the next agent turn.

## Step 2: Create the verifier config

The verifier config lists which owner-side test checks which task. It lives outside the repository, so the agent cannot edit it. Tell the user to either write it by hand or run this in their own terminal:

```
node <server-dir>/src/cli.mjs init
```

`init` prints a proposal from the spec's `tasks.md` and writes the config only after the user types `YES`. Then the user runs `node <server-dir>/src/cli.mjs verify` in their own terminal.

You should see a proposal list from `init`, a prompt that waits for `YES`, and after `verify` one summary line with verdict counts and `Open items before merge: N`.

## Step 3: Keep the wording rules

When you describe Toolmark results, follow these rules:

- There is no safe state. A claim is PROVEN, NOT_PROVEN, CONTRADICTED or UNKNOWN.
- UNKNOWN is not safe. It means Toolmark could not check the claim.
- The ledger is tamper-evident, not tamper-proof.
- Make no uniqueness claim. Say what was found and what was not.

You should see your summaries use only those four verdict words, and no sentence that calls a claim safe or the ledger tamper-proof.
