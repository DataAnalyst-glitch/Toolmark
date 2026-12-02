# Closed-loop demo run (for the video and the journal)

A tiny scratch project outside the toolmark repository, so the self-audit ledger stays clean.

Owner steps (planning assistant gives them one at a time in chat):
1. Create `Documents\toolmark-demo` with a two-task spec (task 1: add `add(a,b)` in `src/add.mjs`; task 2: add `sub(a,b)`), an owner-held test `owner-tests/add.test.mjs` that expects `add(2,3) === 5`, and Toolmark's hooks and server copied from `power/`.
2. Owner config: task 1 verifier is the owner-held test; `ownerTests: ["owner-tests/**"]`.
3. Seed the bug: ask Kiro to implement task 1 so that it returns `a - b` (stated on screen as a planted bug).
4. Owner `verify`: CONTRADICTED (recorded).
5. Start task 2 in Kiro: the gate blocks it (recorded).
6. Ask Kiro to read `toolmark_verdicts` for task 1 and fix; restart task 1 (allowed by the gate).
7. Owner `verify`: PROVEN; start task 2: it runs.
8. `report` and screenshot the case file with the claim history.

Every run, including failed attempts, goes into the runs table in `docs/kiro-journal.md`.
