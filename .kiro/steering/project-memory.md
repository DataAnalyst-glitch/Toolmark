---
inclusion: always
---

# Project memory: Toolmark (short on purpose: loaded every turn, costs credits)

Source of truth: `docs/PRD.md` (v1.11, final scope; low-cost score plan in section 10.1). Build ONLY what the PRD says; changes need the owner's "lock ok" plus a PRD version row. Plan and steps: `docs/TODO.md`. Rules facts: `docs/rules-summary.md`. Kiro facts: `/kiro-facts` (manual). Run `/preflight` before every task.

## What
Toolmark = evidence layer for Kiro agent sessions. An agent's "done" (`[x]` in tasks.md) is a claim. Toolmark checks each claim with an owner-side, deterministic verifier and reports coverage (what it could not see). Verdicts: PROVEN, NOT_PROVEN (only when capture is complete), CONTRADICTED, UNKNOWN (NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED). No "safe" state. Never say "Kiro is broken" or "nobody does this".

## Hard facts
- Event: Kiroween 2026. Submit by Dec 3, 2026 (hard deadline Dec 4, 2:00 PM PT = Dec 5, 3:30 AM IST). New work only. Public GitHub repo, license visible, `/.kiro` committed and never in `.gitignore`. Video under 3 min on YouTube. Write-up must cover IDE/CLI/Web/Crew, custom agents, hooks, specs, steering, MCP, PBT, powers. Disclose any pre-existing work.
- Credits: start 780 on Nov 22. The owner buys more if needed; nothing is cut for credits. At 240 left: pause and ask the owner. At 120 left: no new feature work until credits are bought, or stay on fixes, tests, video and write-up. One task at a time, Supervised mode, never "Run all tasks". Log every task in `docs/credit-log.md`.
- Env: Windows, PowerShell, git 2.55, node v24.15, kiro-cli 3.3.0. Sandbox OFF for building; ON only for probes (DEFAULT_BLOCKED). User deny rules exist (no push to main, no `.env*`): never name fixtures `.env*`.
- Judging (Devpost email): five equal criteria: Potential Impact, Technological Implementation, Design, Innovation, Presentation. Open list and next steps: docs/TODO.md.
- Design: D1 verifier owner-side; D2 no verifier = UNKNOWN; D3 do not rely on PostTaskExec alone; D4 ledger in `.toolmark/`, agent writes denied; D5 snapshots include untracked files; D6 OWNER_DECISION ticks need a user prompt; D7 never auto-run agent code outside the sandbox; D8 probes as a sandbox on/off x IDE/CLI matrix.

## Now
T1 is done except the name search and the IDE version. T2 in progress: spec toolmark-core (requirements, design, tasks approved); tasks run one at a time (Task 1 done, next Task 2 canon.mjs). Later: report spec (FR-5, 6, 9), guard (FR-8; FR-18 cut in PRD v1.12 after probe P9), init (FR-17), MCP (FR-13), custom agent (FR-16), Web and Crew probes (FR-15), hook recorder docs (FR-19), stretch FR-20 and FR-21, Power (FR-14). Resume: git pull, open tasks.md, Start task, run node --test test/<module>.test.mjs, then scripts/task-done.ps1 -Task n -Credits x. Dates and priorities are in PRD section 11. GitHub: DataAnalyst-glitch/Toolmark (private); changes from the Kiro Web assistant come as pull requests.

## Style
Reply in Telugu with English technical terms; concise; one step at a time; honest critique with sources; ratings are estimates, never guarantees.

## UI/UX decisions (owner, Nov 24)
- Theme: option A, subtle Kiroween. HTML report styled as an evidence autopsy: each claim is a "case file" card with a case number and a verdict stamp (word plus color), headings such as "Case file" and "Cause of verdict", hashes in monospace, charcoal background, restrained amber, green and red. No ghosts, tombstones, spooky fonts, animation or scripts. Light theme for print (`@media print`). Clarity before look.
- Users are developers and PR reviewers, so the dark look fits; color is never the only signal (NFR-8, D5).
- CLI `verify` ends with one summary line (verdict counts and `Open items before merge: N`, the FR-9 line) and one next-step hint; it respects `NO_COLOR`.
- Setup (Power, init): three steps, each with "you should see"; always tell the user to reload the window and check the Agent Hooks panel.
- Category stays Frankenstein for Toolmark. The owner's other entry is also Frankenstein; the two write-ups must not share text.
