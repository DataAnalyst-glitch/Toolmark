# Write-up notes (collected while building; the write-up is assembled from these in T4)

Wording follows `.kiro/steering/evidence-policy.md` (Framing section).

## One-line pitch (J11: one-sentence identity)
Use these two lines with the same words everywhere: the first 10 seconds of the video, the first line of the README, the Devpost tagline.
- Hook (LOCKED by the owner, Nov 24): "Every Kiro tick, backed by your own test."
- Supporting line (LOCKED): "An agent's 'done' is a claim, not evidence."
- Tone rule: additive, never adversarial. Toolmark backs a Kiro tick with evidence; it does not override or distrust Kiro. Rejected for tone: "Kiro ticked the box. Your test decides."
- Identity (the product, for the README second line and the Devpost description): Toolmark checks every ticked Kiro task with your own test.

Longer form for the write-up: Toolmark checks each ticked Kiro spec task with the owner's own test and says PROVEN, CONTRADICTED, NOT_PROVEN or UNKNOWN, with the reason and the evidence.

J11 test: after seeing the project, can a judge tell another judge what it is in one sentence? The hook makes it memorable; the identity line says what it does.

## Kiro framing
- Kiro's site says its agents "plan, build, review, and verify" (https://kiro.dev/, read Nov 24, 2026). Toolmark adds owner-side evidence to that verify step.
- The check is possible because Kiro hooks expose the tick (`task_update`), `PostTaskExec`, prompts and `Stop` (docs/probes/README.md).
- `task_success` means the task run finished. It is not a statement that the work was tested (cell 6).

## Judge journey (definition of done; the Dec 3 GO/NO-GO test)
A judge opens one link, sees a report where a ticked Kiro task is CONTRADICTED with its reason, then runs `npm run demo` and gets the same report in 60 seconds.
GO only if a person who has not seen the project can do this from the README alone.

## Theme (A+ forensic noir)
A toolmark is the mark a tool leaves at a scene. Report vocabulary: case file, examination, cause of verdict; never "autopsy". Every Kiro tick leaves one too: Toolmark examines it with the owner's own test. Theme line for the report header and the video: "Every tick leaves a mark." Verdict words, reasons and numbers are never themed.

## Kiro value story: "Kiro writes the check. Toolmark holds Kiro to it."
In spec mode Kiro writes a "Check:" test line for every task. `toolmark init` (FR-17) turns those lines into owner verifiers after the owner types YES; FR-21 checks that each test fails before the change and passes after; the FR-22 gate keeps the next task from starting while a check is CONTRADICTED. The spec becomes a verification contract that Kiro writes and Toolmark enforces with the owner. Additive: it works with Kiro, never against it.

## Story line (supporting, not a third slogan)
Toolmark checks its own claims too: its own spec ticks were verified by Toolmark (tasks 18 and 19 PROVEN, task 17 UNKNOWN), and every number in the README and write-up has a row in `docs/claims.md` with a check (P8).

## What makes Toolmark specific
- Body text only, not a slogan: "Logs show what an agent did. Toolmark shows whether its 'done' holds up."
- Evidence is captured live, at the moment of the tick, by Kiro hooks (`task_update`, `PostTaskExec`, `Stop`), into a hash-chained ledger.
- The claim is the spec task tick itself, not free text.
- The check is the owner's own test, run outside the agent, approved by the owner typing YES; piped input never counts as approval.
- CONTRADICTED is given only when the tree still matches the tick; otherwise UNKNOWN.

## Category: Frankenstein
Parts stitched into one tool: Kiro hooks, git, the local command sandbox, a hash-chained ledger, property-based tests, a read-only MCP server and a Kiro Power. Name the parts plainly.

## Who it is for
Teams and solo developers who ship code written by an AI agent from Kiro specs, and the reviewers who merge it (PR line "Open items before merge: N"). Projects with no tests get UNKNOWN for every claim; the README says so.

## Facts to quote (each linked to a file; final numbers in the P7 numbers card)
- First self-verification: tasks 18 and 19 PROVEN, task 17 UNKNOWN (NO_VERIFIER) (docs/kiro-journal.md).
- PBT found a real defect (-0 in a payload) that example tests missed (docs/friction-log.md 10).
- Review findings and fixes: docs/ai-strategy-log.md.
- Probe findings: docs/probes/README.md, docs/friction-log.md.

## Open questions

## README rules (judge-first)
- Line 1: the hook line. Line 2: the identity line. Same words as the video and the Devpost tagline.
- Line 3: "Judges, 60 seconds:" with the Pages report link and `npm run demo`.
- Show, do not tell: real output blocks copied from repo files (self-verification, tamper demo, Exit Code 0 probe), never retyped.
- Then one report screenshot and the one-click demo report link (D4).
- "Try it in 60 seconds": `npm run demo`, no install step, no Kiro needed.
- "How it works" in three steps (record, verify, report) with one small diagram.
- The four verdicts in one table, one line each.
- "Use it on your Kiro project in 5 minutes" (Power import or `toolmark init`, reload the window, check the Agent Hooks panel).
- "What it does not do" in four bullets.
- Links to the Kiro usage page, the probe results and the AI development log.
- No version history, milestone lists or long logs in the README; those live in `docs/`. Target: readable in under two minutes.


## What's next (roadmap; none of these is built)
Each item comes from a limit we measured or a probe finding; none is claimed as working.
1. Mutation testing of task tests: small code changes per task, the task test must fail on each; reported as a mutation score next to the verdict.
2. Requirement coverage: link each claim to the `_Requirements:_` ids of its task, so the report shows which requirements have a PROVEN claim and which have none.
3. Flaky-test label: run a verifier more than once on request and label a result that changes between runs, instead of treating one pass as stable.
4. Head-hash anchoring: write the ledger head hash to a place outside the workspace on each verify (for example a git note or the pull request description), so dropped trailing entries become detectable.
5. Audit mode (cut as FR-20): read the git history of `tasks.md` in a repository that never had Toolmark and report what each historical tick can still be checked against.
6. Kiro Web and Crew capture, once those surfaces expose task events to hooks (probe results: not tested in this project; the Crew hooks docs say task events do not fire there).
7. Reviewer sign-off: a second owner records an approval entry for a claim, shown on its case file.
8. A pull request check that runs `report` (read-only, no verifier) and shows the Open items line on the pull request.
9. Publishing the Power in the Kiro Powers catalog, if a community submission path exists.
