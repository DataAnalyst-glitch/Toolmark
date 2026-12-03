# Self-audit protocol (P4, feeds the P7 numbers card)

Written on Nov 24, 2026, before the final numbers are known. The numbers are reported as they come out, UNKNOWN included. Nothing is removed or re-run to improve them.

## Number A: ticks recorded
Spec task ticks Kiro made while building Toolmark.
- Core tasks 1 to 16: the probe recorder (`.toolmark-probe/events.jsonl`, local, raw prompts) saw the `task_update` completed events. These ticks have no Toolmark verdict: the collector did not exist yet.
- From core task 17 on: the collector recorded each tick in `.toolmark/ledger.jsonl`.
- Count: `task_update` events with status `completed`, one per task id and spec.

## Number B: verdicts
For every tick recorded by the collector: the verdict from `node src/cli.mjs verify`, counted per verdict (PROVEN, CONTRADICTED, NOT_PROVEN, UNKNOWN with its reason code).
- Nov 24 (first check): core task 17 UNKNOWN (NO_VERIFIER), tasks 18 and 19 PROVEN. See final count in the line below.
- Before each new spec starts, the owner's config gives its tasks a verifier; tasks left without one stay UNKNOWN and are counted.
- Final count (all three specs complete): 1 UNKNOWN NO_VERIFIER (core task 17: no verifier was configured at the time of the tick) + 5 UNKNOWN CAPTURE_INCOMPLETE (loop spec task 2: the demo test suite rewrote `docs/demo/` during a test run, changing the tree fingerprint after the Stop snapshot; fixed by moving the demo output to a temp folder in commit 7a7bfdf; the original ticks stay in the ledger as recorded). Design reference: ai-strategy-log entry 25, commit 1c6f740.
- Known limit: the config keys tasks by task id, not by spec, so task "1" of two specs share one entry. Core claims already have verdicts, so this does not change results; it is noted in the field guide.

## Number C: ticked tasks that later needed a fix
Core tasks that Kiro marked complete, with their tests passing, that review later found needed a change. Each row links the fix commit and the AI log entry.

| Core task | Module | What was found | Fix commit | AI log |
|---|---|---|---|---|
| 1 | package.json | `npm test` script failed on Node 22 and 24 | 938a656 | 11 |
| 3 | src/redact.mjs | header, JSON-style, spaced and token-prefix secrets not redacted | ddea3fb | 12 |
| 4 | src/tasks.mjs | optional `- [ ]*` tasks skipped | f9c52b0 | 13 |
| 5 | src/ledger.mjs | -0 in a payload broke the round trip (found by PBT) | 7518a93 | 17 |
| 8 | src/extract.mjs | CLI events labelled IDE | f22b7f3 | 20 |
| 9 | src/tree.mjs | fingerprint changed on commit and on tasks.meta.json | 5438087 | 21 |
| 10 | src/config.mjs | `<repo>/..x` and symlinks accepted as outside the repo | 526bb78 | 22 |
| 11 | src/run.mjs | timeout waited for child processes (8079 ms for a 1 s limit) | 92ddc3d | 23 |
| 12 | src/verdict.mjs | design gap: failure on a changed tree gave CONTRADICTED | 1c6f740 | 25 |
| 15 | src/collector.mjs | two hooks for one tick gave two claims in 6 of 10 runs | bae557c | 26 |

Current count: 10 of 19 core tasks (task 12 was a design gap, not a code error; it is counted and labelled).

## Number D: fail-before, pass-after (from FR-21 on, PRD v1.19)
For each Toolmark task checked after FR-21 ships: the `before_after` result of its own test: `fail_to_pass` (the test fails on the code before the tick and passes after, so it tests the new work), `pass_to_pass` (it passed before too, so it may not test the change), `not_run` (with the reason), or "not applicable" (no code in the task). Counted as they come.

## Honest boundary (write-up wording)
- Number C shows that a tick is not evidence, in this project's own build. It was found by review and sandbox tests, not by Toolmark.
- Number B shows what Toolmark reports for each tick: which ones have owner-side evidence and which do not.
- Number D shows whether each task's own test really tests the change. `fail_to_pass` is still not proof that the code is correct.
- Never write that Toolmark found these defects. PROVEN means the owner's test passed on the recorded tree, not that the code is correct.
- Every number in the README, the write-up and the video links to this file (P7, P8).
