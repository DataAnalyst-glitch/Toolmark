# Toolmark

[![CI](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml/badge.svg)](https://github.com/DataAnalyst-glitch/Toolmark/actions/workflows/ci.yml)

**Every Kiro tick, backed by your own test.**

Toolmark checks every ticked Kiro task with your own test. An agent's "done" is a claim, not evidence.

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
- Import the Power from `power/` (Kiro Powers panel, Add Custom Power), or copy `.kiro/hooks/toolmark-*.json` and `src/`.
- Run `node src/cli.mjs init` to turn the `Check:` lines Kiro wrote in your `tasks.md` into owner verifiers (you type `YES`; the config is written outside the repository).
- Reload the window and check the Agent Hooks panel: hook files written outside the IDE stay inactive until a reload ([probe finding](docs/friction-log.md)).
- Measured adoption time: see [docs/kiro-journal.md](docs/kiro-journal.md) (recorded after the Power import test).

## What it does not do
- PROVEN means your test passed, not that the code is correct. A weak test gives a weak PROVEN; fail-before/pass-after shows whether the test catches the change.
- It works with Kiro specs (IDE and CLI). Kiro Web and Crew were not tested.
- The ledger is tamper-evident, not tamper-proof: rewriting the whole file with a new head hash is not detected; keep the head hash in the pull request line.
- The gate fails open on a missing or broken ledger, and says so.

## More
[Kiro usage](docs/kiro-usage.md) · [Probe results](docs/probes/README.md) · [AI development log](docs/ai-strategy-log.md) · [Self-audit](docs/self-audit.md) · [Authorship](docs/authorship.md) · [PRD](docs/PRD.md)

MIT License. Built for Kiroween 2026.
