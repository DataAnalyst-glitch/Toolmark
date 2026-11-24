# Write-up notes (collected while building; the write-up is assembled from these in T4)

Wording follows `.kiro/steering/evidence-policy.md` (Framing section).

## One-line pitch (J11: one-sentence identity)
Use these two lines with the same words everywhere: the first 10 seconds of the video, the first line of the README, the Devpost tagline.
- Hook (the problem): An agent's "done" is a claim, not evidence.
- Identity (the product): Toolmark checks every ticked Kiro task with your own test.

Longer form for the write-up: Toolmark checks each ticked Kiro spec task with the owner's own test and says PROVEN, CONTRADICTED, NOT_PROVEN or UNKNOWN, with the reason and the evidence.

J11 test: after seeing the project, can a judge tell another judge what it is in one sentence? The hook makes it memorable; the identity line says what it does.

## Kiro framing
- Kiro's site says its agents "plan, build, review, and verify" (https://kiro.dev/, read Nov 24, 2026). Toolmark adds owner-side evidence to that verify step.
- The check is possible because Kiro hooks expose the tick (`task_update`), `PostTaskExec`, prompts and `Stop` (docs/probes/README.md).
- `task_success` means the task run finished. It is not a statement that the work was tested (cell 6).

## Difference from related ideas
Other tools check what an agent read. Toolmark checks whether the ticked work holds up under the owner's own test, run outside the agent, approved by the owner typing YES.

## Category: Frankenstein
Parts stitched into one tool: Kiro hooks, git, the local command sandbox, a hash-chained ledger, property-based tests, a read-only MCP server and a Kiro Power. Another Frankenstein entry, Stitched Ledger (https://devpost.com/software/stitched-ledger, seen Nov 24, 2026), also uses the words "evidence-linking" for a different domain (table retrieval); our write-up names our parts plainly to avoid confusion.

## Who it is for
Teams and solo developers who ship code written by an AI agent from Kiro specs, and the reviewers who merge it (PR line "Open items before merge: N"). Projects with no tests get UNKNOWN for every claim; the README says so.

## Facts to quote (each linked to a file; final numbers in the P7 numbers card)
- First self-verification: tasks 18 and 19 PROVEN, task 17 UNKNOWN (NO_VERIFIER) (docs/kiro-journal.md).
- PBT found a real defect (-0 in a payload) that example tests missed (docs/friction-log.md 10).
- Review findings and fixes: docs/ai-strategy-log.md.
- Probe findings: docs/probes/README.md, docs/friction-log.md.

## Open questions
- "RefCov": named in an outside critique as a similar public entry; not found on Devpost on Nov 24, 2026. Owner to send the link if it exists.
