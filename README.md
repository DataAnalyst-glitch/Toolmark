# Toolmark

[![CI](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml/badge.svg)](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml)

**Every Kiro tick, backed by your own test.**

Kiroween 2026 · Frankenstein

▶ [Video (under 3 min)](https://youtu.be/GIMPoXVlsr8) · [Demo report](https://dataanalyst-glitch.github.io/Toolmark/demo/report.html) · [Repo](https://github.com/DataAnalyst-glitch/Toolmark)

![Toolmark case-file report](docs/demo/report.png)

## What Toolmark says

| Verdict | What it means |
|---|---|
| **PROVEN** | Your test passed on the exact tree recorded at the tick |
| **CONTRADICTED** | Your test failed on that tree — the agent's claim is wrong |
| **NOT_PROVEN** | A verifier exists, capture is complete, no run yet |
| **UNKNOWN** | Not enough evidence; the reason code says why (NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED) |

## Proof it works on itself

Toolmark verified its own 44-task Kiro build — numbers read directly from the ledger:

**65 PROVEN · 0 CONTRADICTED · 6 UNKNOWN** · 128 hook events recorded in 8 probe runs · 464 tests · 29 AI review findings ([ai-strategy-log.md](docs/ai-strategy-log.md))

→ [how these numbers were counted](docs/self-audit.md)

> Kiro marks a task done. Toolmark asks: did your test pass?

**Who it is for:** teams and solo developers shipping code with Kiro specs who want evidence at review, not just a tick.

## Repository layout

```
src/          owner CLI, collector, guard, gate, MCP server, report generator
test/         464 tests (unit, integration, property-based with fast-check)
power/        Kiro Power: plugin.json, mcp.json, setup skill, self-contained server copy
scripts/      demo script, build-power, sync and task-done helpers
docs/         probes, self-audit, kiro-usage, journal, authorship, submission docs
docs/demo/    report.html and report.png — the one-click demo report (GitHub Pages)
.kiro/        specs (3), hooks (4), steering (5), agents (1), settings
```

## How the loop works

```mermaid
flowchart TD
    A[Kiro agent ticks a spec task] --> B[collect hook fires<br/>PostToolUse / PostTaskExec]
    B --> C[(hash-chained ledger<br/>.toolmark/ledger.jsonl)]
    G[guard hook<br/>PreToolUse] -. blocks agent writes<br/>to ledger and config .-> C

    C --> D{Owner runs verify<br/>types YES}
    D --> E[owner's test runs<br/>outside the agent<br/>on the recorded tree]
    E --> F[fail-before baseline run<br/>same test on code before tick]
    F --> V{verdict}

    V -->|PROVEN| P[next task starts<br/>PR line: Open items 0]
    V -->|CONTRADICTED| H[gate hook blocks<br/>PreTaskExec]
    H --> I[agent calls toolmark_verdicts<br/>read-only MCP server]
    I --> J[agent fixes the code]
    J --> D

    V -->|UNKNOWN or NOT_PROVEN| R[HTML report<br/>case file with cause]
    P --> R
```

The agent never certifies its own work. You type YES. You decide every verdict.


## Kiro features Toolmark uses

| Kiro feature | What Toolmark uses it for | Proof |
|---|---|---|
| **Specs** (IDE + CLI) | 3 specs, 44 tasks; each task has its own `Check:` test line that `init` turns into a verifier | [.kiro/specs/](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/specs) |
| **Hooks** (6 triggers) | `task_update` + `PostTaskExec` record each claim; `PreToolUse` guard blocks agent writes to the evidence; `PreTaskExec` gate blocks the next task while a claim is CONTRADICTED | [docs/probes/README.md](docs/probes/README.md) |
| **MCP server** | Blocked agent reads CONTRADICTED evidence through read-only `toolmark_verdicts`; agent never runs verify itself | [src/mcp.mjs](src/mcp.mjs) |
| **Power** | One-step install: collect hook + MCP + setup skill | [power/](power/) |
| **Steering** (3 modes) | always-on: evidence policy; manual: preflight checklist; fileMatch: report wording rules load only for report source files | [.kiro/steering/](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/steering) |
| **Custom agent** | `toolmark-reviewer`: read tools only; `fs_write` deny in its definition; in Vibe mode the deny is an instruction not a hard block (guard hook is the hard block) | [.kiro/agents/](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/agents) |
| **PBT** | fast-check properties found 2 real defects: a `-0` in a ledger payload and a CR leaking into the HTML report | [docs/kiro-usage.md](docs/kiro-usage.md) |
| **Kiro Web** | Planning assistant reviewed every spec task with sandbox tests and sent documentation pull requests; wrote no product code | [docs/authorship.md](docs/authorship.md) |

**Why Frankenstein:** Kiro hooks, a hash-chained ledger, owner-held tests run outside the agent, a read-only MCP server and a Kiro Power: five parts from different worlds, stitched into one loop where the agent cannot certify its own work.

**Anyone with a Kiro spec can use Toolmark.** Import the Power from this repo (Kiro Powers panel → Add Custom Power → Import power from a folder → `power/`). The setup skill creates the collect hook. Add the gate and guard hooks by hand (two JSON files, shown in "Use it on your Kiro project" below). Run `init` to turn your spec's `Check:` lines into verifiers. Measured setup time on one PC: Power import 4:10; first verdict 25:00 (includes one failed attempt and adding the gate and guard hooks by hand; all steps in the README and [docs/kiro-journal.md](docs/kiro-journal.md#closed-loop-demo-runs)).

**Judges, 60 seconds:** open the [demo report](https://dataanalyst-glitch.github.io/Toolmark/demo/report.html) (one static file, recorded fixture), or run `npm run demo` on a clean clone (no install, no network). Built with Toolmark watching its own build: `Open items before merge: 6  PROVEN=65 NOT_PROVEN=0 CONTRADICTED=0 UNKNOWN=6` ([how these numbers were counted](docs/self-audit.md)).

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
- Measured adoption time (one run, one person, phone stopwatch): Power import 4:10; first verdict in a clean second run: about 12 minutes; first-ever run with one failed attempt and manual gate/guard setup: 25:00. Steps and findings: [docs/kiro-journal.md](docs/kiro-journal.md#closed-loop-demo-runs).

## What it does not do
- PROVEN means your test passed, not that the code is correct. A weak test gives a weak PROVEN; fail-before/pass-after shows whether the test catches the change.
- It works with Kiro specs (IDE and CLI). Kiro Web and Crew were not tested.
- The ledger is tamper-evident, not tamper-proof: rewriting the whole file with a new head hash is not detected; keep the head hash in the pull request line.
- The gate fails open on a missing or broken ledger, and says so.
- A tick written as a plain file edit of `tasks.md` (for example in a vibe chat) is not captured; `verify` then says "No claims without a verdict." Use Start task.

## More
[Kiro usage](docs/kiro-usage.md) · [Probe results](docs/probes/README.md) · [AI development log](docs/ai-strategy-log.md) · [Self-audit](docs/self-audit.md) · [Authorship](docs/authorship.md) · [PRD](docs/PRD.md)

MIT License. Built for Kiroween 2026.
