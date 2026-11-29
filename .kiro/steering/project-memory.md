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

## Now (Nov 24)
T2 core spec toolmark-core: all 19 tasks done, 176 tests pass, first self-verification (tasks 18 and 19 PROVEN, task 17 UNKNOWN NO_VERIFIER). Probes P1 to P9 done; FR-18 cut (PRD v1.12). PRD at v1.19, locked (FR-22 evidence gate, FR-8 extended with probe P10 first, FR-20 cut, FR-14 kept longer). Next: spec toolmark-report (FR-5, FR-6, FR-9, D1, D5, P9, evidence trail, coverage rows). Then init, guard, custom agent, MCP, Power, Web and Crew probes, demo workspace, README, video, write-up. Locked lines: hook "Every Kiro tick, backed by your own test."; supporting "An agent's 'done' is a claim, not evidence."

## Style
Reply in Telugu with English technical terms; concise; one step at a time; honest critique with sources; ratings are estimates, never guarantees.

## UI/UX decisions (owner, Nov 24)
- Theme: option A+ "forensic noir" (owner, Nov 24, replaces A). "Toolmark" is a forensic term: the mark a tool leaves at a scene. The HTML report is a forensic case file: each claim is a "case file" card with a case number and a verdict stamp (word plus color), headings "Case file", "Examination" and "Cause of verdict" (the word "autopsy" is never used in the product, the report or the write-up), hashes in monospace, charcoal background, restrained amber, green and red; one small inline SVG in the header (fog and moon, no script); one amber evidence-tape strip; theme line "Every tick leaves a mark." in the report header and the video (a theme line, not a fourth slogan). Never themed: verdict words, reasons, numbers, evidence ids. No ghosts, pumpkins, tombstones, spooky fonts, external fonts, animation or scripts. Light theme for print (`@media print`). D5 contrast test covers every color pair. Clarity before look.
- Users are developers and PR reviewers, so the dark look fits; color is never the only signal (NFR-8, D5).
- CLI `verify` ends with one summary line (verdict counts and `Open items before merge: N`, the FR-9 line) and one next-step hint; it respects `NO_COLOR`.
- Setup (Power, init): three steps, each with "you should see"; always tell the user to reload the window and check the Agent Hooks panel.
- Category stays Frankenstein for Toolmark. The owner's other entry is also Frankenstein; the two write-ups must not share text.

## Locked decisions (owner, Nov 24; change only with the owner's explicit unlock)
- PRD v1.19 is LOCKED (v1.19: FR-21 to SHOULD and used on own tasks, FR-15 cut, T6, I5; v1.18: closed loop FR-22 plus FR-13, P6 measured run; v1.17: case-file naming, hook latency under 200 ms). Earlier: PRD v1.16 (v1.16: FR-14 kept longer, measured adoption time in P7, T5 posts tracked). In scope since v1.13: D4 Pages demo report, P6 demo workspace, P7 numbers card, T5 findings to Kiro, S4 public on Nov 29, P8 claims table with value checks, P9 PR template with the generated line, D5 contrast test (AA ratio, 14px body, focus style), T1 format with an "Observed result" and a "Without Kiro" column, FR-16 file notes, FR-22 evidence gate, FR-8 extended (probe P10 first). Cut: FR-18 (P9 evidence), FR-20 (time box moved to FR-22).
- Cut ladder (time only): FR-16, FR-14, FR-21, FR-22 with FR-13, test-change warning, HTML report detail.
- Lines: hook "Every Kiro tick, backed by your own test."; supporting "An agent's 'done' is a claim, not evidence."; identity "Toolmark checks every ticked Kiro task with your own test." Same words in README line 1 to 2, video first 10 s and end card, Devpost tagline.
- Centerpiece (v1.18): the closed loop. Kiro ticks; owner verify gives CONTRADICTED; the FR-22 gate blocks the next task; Kiro reads the evidence through MCP and fixes; owner verify gives PROVEN; the next task starts. The agent never certifies itself.
- Story: Toolmark guards three moments: before a write (FR-8, PreToolUse), at the tick (collector), before the next task (FR-22, PreTaskExec). Supporting story: Toolmark checks its own claims too (self-verification, P8).
- Framing: additive to Kiro, never adversarial; never name or describe other projects anywhere; no uniqueness or compliance claims.
- UI/UX: option A+ forensic noir (see "UI/UX decisions"). Report extras (display only, first to shrink): evidence trail per claim, run durations, claim history, coverage rows for every surface ("Not tested in this project").
- Category: Frankenstein. The owner's other entry is also Frankenstein, with its own calm UI; the write-ups share no text.
- Judge journey (Dec 3 GO/NO-GO): a judge opens one link, sees a CONTRADICTED claim with its reason, runs `npm run demo` and gets the same report in 60 seconds.
- Process: assistant reviews every task with adversarial sandbox tests and says what it could not test; owner commands one per block; `scripts/sync.ps1` for pull and push; credits budget for Toolmark 500 (IDE plus this Web chat), measured from Nov 25; review points at 240 and 120 remaining.
- CI (T4, owner Nov 24): written by Kiro as task 1 of the toolmark-report spec (not in the finished core spec). One workflow `.github/workflows/ci.yml`: on push and pull_request; matrix ubuntu-latest and windows-latest; Node 24; `npm ci` then `npm test`; `permissions: contents: read`; no secrets, no deploy; git user name and email set before tests that create temp repos. Badge in the README (visible to others after the repo goes public on Nov 29). CI runs the fast-check property tests that the assistant sandbox cannot run, so the assistant checks the CI run of each pushed task.
- Real date check (Nov 29): about 5 days left (deadline Dec 5, 3:30 AM IST); planning stops, build starts; target submit Dec 4 by 10 PM IST. Two entries in Frankenstein: Toolmark write-up keeps the ledger as one part and leads with tick, owner test, verdict, gate; no shared wording or layout with the other entry.
- D6 evidence board (owner, Nov 29): red-string board in the HTML report, from ledger entries only, static SVG, text labels and a plain table under it.
- Schedule (owner gives 10 hours a day; real time left about 5 days): Nov 29 night: merge PR 20, close task 19, report spec requirements. Nov 30: report spec (CI, Markdown and HTML case file, D6 board, D5, PR line, npm run demo). Dec 1: P11 and FR-21 (4 h box) first, then P10, FR-8 guard, FR-22 gate, FR-13 MCP, closed-loop run. Dec 2: FR-16 agent, FR-17 init, FR-14 Power and adoption time, privacy review, repo public, Pages, T5 posts. Dec 3: FR-19 docs, T6 Kiro Web row, blog draft, P6 measured run, README, write-up, authorship, self-audit, claims table. Dec 4 (IST): video, blog and social posts, submit by 10 PM IST.
- Self-verification routine for every task from the report spec on: Start task, wait for the turn to end, npm.cmd test, `node src/cli.mjs verify` and YES (always before task-done), task-done, sync. Each task has its own verifier in the owner config (T-test with its own test file, or T-file); from FR-21 on the run also gives before and after.
