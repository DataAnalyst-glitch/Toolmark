# Toolmark

[![CI](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml/badge.svg)](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml)

**Every Kiro tick, backed by your own test.**

Toolmark checks every ticked Kiro task with your own test. A tick says done. Your test says proven.

**Why Frankenstein:** Kiro hooks, a hash-chained ledger, owner-held tests run outside the agent, a read-only MCP server and a Kiro Power: five parts from different worlds, stitched into one loop where the agent cannot certify its own work.

**Built on itself:** Toolmark verified its own 44-task Kiro build: 65 of 71 ticks PROVEN, 0 CONTRADICTED, 6 UNKNOWN ([reason for each](docs/self-audit.md)).

Video (under 3 minutes): https://youtu.be/GIMPoXVlsr8

**Judges, 60 seconds:** open the [demo report](https://dataanalyst-glitch.github.io/Toolmark/demo/report.html) (one static file, recorded fixture), or run `npm run demo` on a clean clone (no install, no network). Built with Toolmark watching its own build: `Open items before merge: 6  PROVEN=65 NOT_PROVEN=0 CONTRADICTED=0 UNKNOWN=6` ([how these numbers were counted](docs/self-audit.md)).

![Toolmark case-file report](docs/demo/report.png)

## How it works
1. **Record.** Kiro hooks capture each spec task tick (`task_update`, `PostTaskExec`), the turn end (`Stop`) and the tree fingerprint into a hash-chained ledger in `.toolmark/`.
2. **Verify.** You run `node src/cli.mjs verify` in your terminal and type `YES`. Your own test runs outside the agent. Piped input never counts as approval, and there is no `--yes` flag.
3. **Report and gate.** `node src/cli.mjs report` writes a Markdown and an HTML case file. A `PreTaskExec` gate keeps Kiro from starting the next task while a claim is CONTRADICTED; a `PreToolUse` guard keeps the agent from writing the evidence.

## The four verdicts
| Verdict | Meaning |
|---|---|
| PROVEN | Your test passed on the tree recorded at the tick |
| CONTRADICTED | Your test failed (or the file is missing) on that tree |
| NOT_PROVEN | A verifier exists, capture is complete, no run yet |
| UNKNOWN | Not enough evidence; the reason code says why (NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED) |

## Try it in 60 seconds
```
git clone https://github.com/DataAnalyst-glitch/Toolmark && cd Toolmark
npm run demo
```
It writes `docs/demo/report.md` and `report.html` from a bundled fixture, then breaks one byte in a copy of the ledger and shows `Ledger chain broken at seq 5.`

## Use it on your Kiro project
- Import the Power from `power/` (Kiro Powers panel, Add Custom Power, Import power from a folder). The Power gives you the collect hook (through its setup skill), a read-only MCP server and the owner CLI. Or copy `.kiro/hooks/toolmark-*.json` and `src/`.
- Run `init` from the Power's server copy (or `node src/cli.mjs init` in a clone) to turn the `Check:` lines Kiro wrote in your `tasks.md` into owner verifiers. You type `YES`; the config is written outside the repository. To make owner-held tests read-only for the agent, add `"ownerTests": ["owner-tests/**"]` to that config.
- Reload the window and check the Agent Hooks panel: hook files written outside the IDE stay inactive until a reload ([probe finding](docs/friction-log.md)).
- The Power does not install the gate and guard hooks. Add them by hand as two files in `.kiro/hooks/`:

`toolmark-gate.json`
```json
{
  "version": "v1",
  "hooks": [
    { "name": "toolmark-gate", "trigger": "PreTaskExec", "action": { "type": "command", "command": "node <path-to-toolmark>/src/gate.mjs" } }
  ]
}
```

`toolmark-guard.json`
```json
{
  "version": "v1",
  "hooks": [
    { "name": "toolmark-guard", "trigger": "PreToolUse", "action": { "type": "command", "command": "node <path-to-toolmark>/src/guard.mjs" } }
  ]
}
```

- The Power's MCP server reads the ledger from its working folder, which is the Power install folder, so it answers "no ledger". Point it at your workspace with `.kiro/settings/mcp.json` ([Run 1, finding F2](docs/kiro-journal.md#closed-loop-demo-runs)):

```json
{
  "mcpServers": {
    "toolmark-ws": {
      "command": "node",
      "args": ["<path-to-power>/server/src/mcp.mjs", "--root", "<path-to-your-workspace>"]
    }
  }
}
```

- A tick is captured when a task runs through Start task (the spec task path). A tick an agent writes by editing `tasks.md` as a plain file creates no claim.
- Measured adoption time (one run, one person, phone stopwatch): Power import 4:10; first verdict 25:00, which includes one failed attempt and adding the gate and guard hooks by hand. Steps and findings: [docs/kiro-journal.md](docs/kiro-journal.md#closed-loop-demo-runs).

## What it does not do
- PROVEN means your test passed, not that the code is correct. A weak test gives a weak PROVEN; fail-before/pass-after shows whether the test catches the change.
- It works with Kiro specs (IDE and CLI). Kiro Web and Crew were not tested.
- The ledger is tamper-evident, not tamper-proof: rewriting the whole file with a new head hash is not detected; keep the head hash in the pull request line.
- The gate fails open on a missing or broken ledger, and says so.
- A tick written as a plain file edit of `tasks.md` (for example in a vibe chat) is not captured; `verify` then says "No claims without a verdict." Use Start task.

## More
[Kiro usage](docs/kiro-usage.md) · [Probe results](docs/probes/README.md) · [AI development log](docs/ai-strategy-log.md) · [Self-audit](docs/self-audit.md) · [Authorship](docs/authorship.md) · [PRD](docs/PRD.md)

MIT License. Built for Kiroween 2026.
