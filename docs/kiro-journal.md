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
| later | PBT, MCP, Power, custom agent | | pending | |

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

