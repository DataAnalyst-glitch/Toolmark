# Toolmark — Judges guide

**Category:** Frankenstein · **Repo:** https://github.com/DataAnalyst-glitch/Toolmark · **Demo:** https://dataanalyst-glitch.github.io/Toolmark/demo/report.html · **Video:** https://youtu.be/GIMPoXVlsr8

> Kiro marks a task done. Toolmark asks: did your test pass?

Toolmark is an evidence layer for Kiro spec projects. Every ticked task becomes a case file. Every case file needs the owner's own test to pass. The agent never certifies its own work.

---

## 60-second check

```
git clone https://github.com/DataAnalyst-glitch/Toolmark && cd Toolmark
npm run demo
```

Opens `docs/demo/report.html` — a real case-file report with PROVEN, CONTRADICTED and UNKNOWN claims, an evidence board, and a tamper demo that breaks one ledger byte and shows `Ledger chain broken at seq 5.`

---

## Kiro features used

| Feature | What Toolmark uses it for | Evidence |
|---|---|---|
| **Specs** (IDE + CLI) | 3 specs, 44 tasks; each task has its own `Check:` line that `init` turns into a verifier | [.kiro/specs/](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/specs) |
| **Hooks** (6 triggers) | `task_update` + `PostTaskExec` record each claim; `PreToolUse` guard blocks agent writes; `PreTaskExec` gate blocks the next task while a claim is CONTRADICTED | [docs/probes/README.md](docs/probes/README.md) · 11 probe cells |
| **Steering** (3 modes) | always-on evidence policy; manual preflight; `fileMatch` wording rules for report source files | [.kiro/steering/](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/steering) |
| **MCP server** | Blocked agent reads CONTRADICTED evidence through read-only `toolmark_verdicts`; agent never runs verify itself | [src/mcp.mjs](src/mcp.mjs) |
| **Power** | Import from `power/`: setup skill creates the collect hook, MCP server and owner CLI in a clean workspace | [power/](power/) · import took 4:10 (stopwatch, [journal](docs/kiro-journal.md#closed-loop-demo-runs)) |
| **Custom agent** | `toolmark-reviewer`: read tools only; guard hook is the hard write block | [.kiro/agents/toolmark-reviewer.md](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/agents/toolmark-reviewer.md) |
| **Property-based tests** | fast-check across all 3 specs; found 2 real defects in CI | [docs/kiro-usage.md](docs/kiro-usage.md) · [friction-log.md](docs/friction-log.md) rows 10, 16 |
| **Kiro Web** | Planning assistant reviewed every spec task, sent 38 docs pull requests; no product code | [docs/authorship.md](docs/authorship.md) |
| **Kiro CLI** | Probes P1–P10 ran on CLI V3; same hook triggers and tool keys as IDE | [docs/probes/p10-pretooluse-exit2.md](docs/probes/p10-pretooluse-exit2.md) |

---

## Why Frankenstein

Five parts from different worlds, stitched into one loop:

```
AGENT LAYER    Kiro specs · 6 hook triggers · MCP server · Power · steering
  +
FORENSIC LAYER SHA-256 hash-chained ledger · case files · evidence board
  +
DEV TOOLING    git worktree (fail-before run) · owner test runner · PBT · CI

= one loop where the agent cannot certify its own work
```

The hooks that usually help an agent move faster are used here to stop it, until the owner's test proves the work.

---

## The closed loop (live footage in the video)

1. Kiro ticks task 1 with a planted bug (stated on screen).
2. Owner runs `verify`, types `YES`. Test fails: `add(2, 3)` got `-1`. Verdict: **CONTRADICTED**.
3. Owner tries to start task 2. The `PreTaskExec` gate blocks it and names the open claim.
4. Kiro calls `toolmark_verdicts` through MCP. Reads the failing output: `-1 !== 5`.
5. Kiro fixes the code. Owner runs `verify` again: **PROVEN**.
6. Task 2 starts. Owner verifies: **PROVEN=2, Open items: 0**.

---

## Numbers (every number links to a file)

| Number | Value | Source |
|---|---|---|
| Tests | 464 passing | CI on PR #31 (Windows + Linux) |
| Spec tasks | 44 (19 + 16 + 9) | `.kiro/specs/*/tasks.md` |
| PBT defects | 2 found in CI (`-0` payload, CR in HTML) | [friction-log.md](docs/friction-log.md) rows 10, 16 |
| Probe cells | 11 (cells 1–9, P10, P11) | [docs/probes/README.md](docs/probes/README.md) |
| Hook events | 128 events in 8 probe runs (cells 1–7, 9; P10 and P11 are notes-only) | [docs/probes/](docs/probes/README.md) |
| AI review findings | 29 | [docs/ai-strategy-log.md](docs/ai-strategy-log.md) |
| Kiro surprises | 8 documented | [docs/kiro-usage.md](docs/kiro-usage.md) |
| Self-audit | **65 of 71 PROVEN, 0 CONTRADICTED, 6 UNKNOWN** | [docs/self-audit.md](docs/self-audit.md) |
| Power import | 4:10 (stopwatch) | [docs/kiro-journal.md](docs/kiro-journal.md#closed-loop-demo-runs) Run 1 |
| First verdict (clean run) | ~12 min | [docs/kiro-journal.md](docs/kiro-journal.md#closed-loop-demo-runs) Run 2 |

---

## Self-audit

Toolmark verified its own 44-task Kiro build tick by tick:

```
Open items before merge: 6  PROVEN=65  CONTRADICTED=0  UNKNOWN=6
```

65 tasks had the owner's test pass on the recorded tree. 6 are UNKNOWN with a reason (1 NO_VERIFIER, 5 CAPTURE_INCOMPLETE). 0 were silently passed. The 6 UNKNOWN are explained in [docs/self-audit.md](docs/self-audit.md).

In the first spec, 10 of 19 ticked tasks still needed a fix found in review. That is the problem Toolmark exists for.

---

## Honest notes

- PROVEN means the owner's test passed on the recorded tree. A weak test gives a weak PROVEN.
- The ledger is tamper-evident, not tamper-proof.
- Setup took 4:10 (Power import) and ~12 minutes to first verdict in a clean run. Gate and guard hooks are added by hand; the Power installs only the collect hook.
- Kiro Web and Crew were not tested.
- The agent never certifies its own work. The owner types `YES`. Every verdict is the owner's.

Full authorship disclosure: [docs/authorship.md](docs/authorship.md)
