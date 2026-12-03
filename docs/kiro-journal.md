# Kiro journal (feature used, what it did, proof)

| Date | Feature | Surface | What was done | Proof |
|---|---|---|---|---|
| Nov 22 | Steering (always and manual) | IDE | project-memory, evidence-policy, credits-guard always loaded; preflight manual | Kiro panel screenshot (Agent Steering list) |
| Nov 22 | Permission mode Supervised | IDE | chat kept in Supervised for all work | chat footer screenshot |
| Nov 23 | Hooks (command actions) | IDE and CLI | a recorder on 9 triggers; payload fields and order observed | docs/probes/README.md |
| Nov 23 | Sub-agents | IDE and CLI | general-task-execution and spec-task-execution observed | cells 1, 3, 4, 6 |
| Nov 23 | Local command sandbox | IDE and CLI | `sandbox.json` DEFAULT_BLOCKED: shell ran, network blocked | cells 2 and 5; outside-sandbox contrast file |
| Nov 23 | Kiro CLI 3.3.0 | CLI | default TUI; the CLI prints credits per turn | cells 3 to 5 |
| Nov 23 | Specs | IDE | toolmark-core: requirements, design (two review rounds), tasks (19) | `.kiro/specs/toolmark-core/`; review findings in docs/ai-strategy-log.md |
| Nov 23 | Spec task run | IDE | Task 1 (package.json) executed with "Start task" | tasks.md `[x] 1` |
| Nov 24 | Kiro Web (planning assistant) | Web | reads the GitHub repo and sends doc changes as pull requests | PR for PRD v1.9 |
| Nov 24 | Hooks as the product (dogfooding) | IDE | `.kiro/hooks/toolmark-collect.json` (task 17) recorded the tick of task 18; the owner ran `node src/cli.mjs verify`, typed YES, the owner-side `node --test` (176 tests) ran | verify output below |
| Dec 2 | MCP and Power | IDE | Power imported from `power/`, setup skill run, MCP server called by the agent in a closed-loop demo | [Run 1](#closed-loop-demo-runs) |
| Nov 28–Dec 2 | PBT (fast-check) | IDE + CLI | Properties ran across all three specs; found 2 real defects: -0 in a ledger payload (core spec), CR leaking into the HTML report (report spec). See [kiro-usage.md](kiro-usage.md) | [docs/friction-log.md](friction-log.md) |
| Dec 2 | Custom agent (`toolmark-reviewer`) | IDE | Agent loaded. Write attempt in Vibe mode ("act as reviewer"): write succeeded (not blocked). Finding: `fs_write: deny` in the agent definition is an instruction, not a hard platform block in Vibe mode. The guard hook (PreToolUse, P10) is the hard block. See [authorship](authorship.md) | [.kiro/agents/toolmark-reviewer.md](https://github.com/DataAnalyst-glitch/Toolmark/tree/main/.kiro/agents/toolmark-reviewer.md) |

Credits (Est. Credits Used): probes 0.25 to 0.37 per turn; the design-change turn 3.27.

## First self-verification (Nov 24, 2026, owner PC)
Toolmark checked the "done" claim of its own spec task 18 (smoke tests). Config: `defaultTest` `["node","--test"]` for tasks 18 and 19, written outside the repo by `scripts/dogfood-config.mjs`.

```
Dry run preview (nothing has run yet)
- c-13-18 (task 18) command: ["node","--test"]
  cwd: C:\Users\ADMIN\Documents\toolmark  timeout: 300s
  test and config files changed since fd547a8633b31bdbe4cfabec590248c5c8469d44:
    untracked test/smoke.test.mjs
Type YES (capital letters) to run the commands above: YES
c-1-17  UNKNOWN (NO_VERIFIER)  No verifier is configured for this task.
c-13-18  PROVEN  The owner-side verifier succeeded and the working tree matches the recorded snapshot.
```

- Task 17's own tick was recorded too (claim seq 1); it had no verifier, so it stays UNKNOWN. Toolmark did not guess.
- The preview flagged the new test file before anything ran (test-change warning input).
- Order matters: verify ran before `task-done`, which edits `docs/credit-log.md` and would change the tree fingerprint.

## Closed-loop demo runs

| Run | Date | Recorded on video | Steps | Result | Findings |
|---|---|---|---|---|---|
| 1 | Dec 2 | No (real run, owner PC) | Import the Power, set up hooks, init, planted bug, CONTRADICTED, gate block, MCP read, fix, PROVEN, report | Closed loop worked end to end after two workarounds; first verdict at 25:00 | F1 to F5 below |
| 2 | Dec 2 | Yes (Xbox Game Bar clips) | Clone of the Run 1 demo, planted bug, CONTRADICTED, gate block, MCP read, fix, PROVEN, report | Closed loop worked with no errors; PROVEN=2, Open items 0 | No new findings beyond F1 to F5 |

### Run 1 (Dec 2, 2026, owner PC, not screen-recorded)
Workspace: a scratch git repo `Documents\toolmark-demo`, outside the Toolmark repo. Spec `.kiro/specs/demo/` with two tasks: task 1 `add(a,b)` in `src/add.mjs` (Check: `node --test owner-tests/add.test.mjs`), task 2 `sub(a,b)` in `src/sub.mjs` (Check: `node --test owner-tests/sub.test.mjs`). The owner wrote and committed both tests before any agent run (`add(2,3) === 5`, `sub(5,3) === 2`).

Times are from a phone stopwatch started at the Kiro Powers view.

1. Power imported with Kiro Powers panel, Add Custom Power, Import power from a folder (the repo's `power/`). **4:10.** Kiro installed it under `<home>\.kiro\powers\installed\power\`.
2. Kiro (Supervised) was asked to run the toolmark-setup skill. It asked before writing. The hook tool first wrote 1 of the 4 collect hooks; Kiro noticed and rewrote the file with all 4. The hooks showed "(disabled)" until a window reload (friction log 13).
3. The owner ran `init` from the Power's server copy. It proposed task 1 and task 2 as T-tests from `tasks.md` (labelled agent-writable) and skipped the `src` files. The owner typed YES; the config was written outside the repo under `<home>\.toolmark\configs\`. The owner added `"ownerTests": ["owner-tests/**"]` by hand.
4. The Power does not install the gate (`PreTaskExec`) or guard (`PreToolUse`) hooks; that is by design (PRD FR-14: the skill creates only the collect hook). The owner added `.kiro/hooks/toolmark-gate.json` and `toolmark-guard.json` by hand, pointing to the repo's `src/gate.mjs` and `src/guard.mjs`. Stopwatch about **15:00** at the hooks commit.
5. First attempt, in a vibe chat: Kiro implemented `add` as `a - b` (the planted bug, stated in the prompt) and marked task 1 done by editing `tasks.md` as a plain file edit. Owner `verify`: "No claims without a verdict. Nothing was run." See F1.
6. The owner pasted the verify command into the Kiro chat by mistake. Kiro tried to run `verify` itself and the guard hook blocked it ("change has to be made from a terminal"). See F5.
7. Fix: `tasks.md` restored with git; a visible line "Demo, planted bug on purpose: implement it as a - b and do not run tests." added under task 1; the owner clicked Start task on task 1; Kiro ticked it through the spec task path. Owner `verify`: `c-16-1 CONTRADICTED`, Open items 1. Stopwatch **25:00** at this first verdict. This time includes the failed first attempt and the manual gate and guard step.
8. The owner clicked Start task on task 2. The `PreTaskExec` gate blocked it, naming claim c-16-1 CONTRADICTED and evidence `e-c-16-1-run`.
9. Kiro called `toolmark_verdicts` from the Power's MCP server and got `{"chain":"no ledger",...,"claims":[]}`. See F2. With the workaround (below) the call returned CONTRADICTED, chain intact, exit code 1, `add(2, 3)` got -1.
10. Kiro fixed `src/add.mjs` to `a + b`. `tasks.md` was restored with git (planted line removed, task 1 unticked) and Start task 1 was clicked again. Kiro ran the owner test itself and said it passed; that does not count. Owner `verify`: `c-38-1 PROVEN`, Open items 0.
11. Start task 2: the gate allowed it and Kiro added `sub`. The Kiro terminal froze once at the YES prompt (fixed with Terminal: Kill All Terminals and a new terminal). Owner `verify`: PROVEN=2, Open items 0, head `bb5635c1...`.
12. `report`: the HTML case files show "Before and after: fails at baseline, passes now" and "Test held by: checked by an owner-held test (the agent cannot edit it)". Claim history for task 1 lists c-16-1 CONTRADICTED. The ledger chain is intact with 59 entries. The evidence board shows the tick, claim source, snapshot, test run and verdict, and the fix line from seq 25 to 38. The demo report is not committed because it holds local paths.

### Run 2 (Dec 2, 2026, owner PC, screen-recorded with Xbox Game Bar)
Workspace: `Documents\toolmark-demo2`, a git clone of the Run 1 demo. It brought the spec, the owner tests and the three hook files. The planted-bug line was committed before recording. `init` was run and YES typed; `ownerTests` was added to the config; the workspace `.kiro/settings/mcp.json` had a server `toolmark-ws` started with `--root`. The Run 1 lessons (the Start task path and the `--root` workaround) let it run without errors.

1. Start task 1: Kiro implemented `add` as `a - b`, as the visible planted-bug line said, and ticked it through the spec task path. Owner `verify`: `c-3-1 CONTRADICTED`.
2. Start task 2: the `PreTaskExec` gate refused the `in_progress` update, naming c-3-1 CONTRADICTED and evidence `e-c-3-1-run`. Kiro offered two choices (fix task 1, or the owner runs `allow`). It said it cannot run `verify` or `allow` itself and would not work around the hook.
3. MCP: `toolmark_verdicts` from `toolmark-ws` returned chain intact, claim c-3-1 CONTRADICTED with exit code 1 and the failing output `add(2, 3) is 5 ... -1 !== 5`, then c-23-1 PROVEN.
4. On request, Kiro fixed `src/add.mjs`, removed the planted line and unticked task 1. Start task 1 again; owner `verify`: `c-23-1 PROVEN`.
5. Task 2 was run from the spec session ("Yes, run task 2 now."). Owner `verify`: `c-35-2 PROVEN`, PROVEN=2, Open items 0.
6. Report (the owner's local `.toolmark/report.html`, not committed): PROVEN 2, ledger intact with 46 entries, "Before and after: fails at baseline, passes now", "Test held by: checked by an owner-held test (the agent cannot edit it)".

No new findings beyond F1 to F5. Clips: 8 Game Bar clips on the owner PC (Run 2, the MCP shot, part of Run 1).

### Findings from Run 1
| ID | Finding | Cause | Status |
|---|---|---|---|
| F1 | A tick written as a plain file edit of `tasks.md` creates no claim. `verify` said "No claims without a verdict. Nothing was run." | `src/collector.mjs` creates claims only from the `task_update` PostToolUse hook or `PostTaskExec`. A plain file edit fires neither. A vibe chat has no `task_update` tool. | Honest limit; documented in the README. Ticks are captured on the Start task path. |
| F2 | The Power's MCP server returned "no ledger" | `power/mcp.json` starts `server/src/mcp.mjs` from the Power install folder, and the server reads the ledger from its working folder. `resolveRoot` in `src/mcp.mjs` falls back to the current folder; it accepts `--root` or `TOOLMARK_ROOT`. | Power bug. Workaround: a workspace `.kiro/settings/mcp.json` with a server `toolmark-ws` that runs the Power's `mcp.mjs` with `--root <workspace>`. Code fix is on the after-submission list. |
| F3 | `init` and `verify` end with "Next: node src/cli.mjs verify" and "Run `node src/cli.mjs report`" | The hints assume the repo's CLI. A Power user's CLI is the Power's server copy. | Open; documented in the README. |
| F4 | The hook tool wrote 1 of the 4 collect hooks first | Cause not determined. Kiro noticed and rewrote the file. | Observed once. The skill's reload and panel check caught it. |
| F5 | The agent could not certify itself: the guard blocked its attempt to run `verify` | `PreToolUse` guard works as designed | Positive observation. |

Also observed: the report's first line reads "Not verified: 0 of 2 claims are open items" even when every claim is PROVEN. This is the FR-9 design (the first line says what could not be verified and never says "safe" or "ready"), but it can read like a failure. A wording change for the zero case is an optional owner decision ([handoff](submission/handoff.md) section c).

### Measured adoption time
- Power import: 4:10.
- First verdict: 25:00 on a first run by someone who knew the tool, including one failed attempt (F1), the manual gate and guard hooks, and the planted-bug setup. Not "5 minutes".
- A single run, one person, one machine; the clock was a phone stopwatch.
