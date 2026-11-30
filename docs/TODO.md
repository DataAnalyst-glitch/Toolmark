# TODO (build plan)

Scope comes only from `docs/PRD.md`. Updated Nov 22, 2026.

## Done
- [x] S1 Setup: folder, git init, Trust, Supervised mode, versions (git 2.55, node 24.15, kiro-cli 3.3.0), user `.kiro` read, sandbox confirmed off
- [x] S2 Steering (project-memory, evidence-policy, credits-guard) visible in the Kiro panel; PRD v1.6 in `docs/`

## T1 Foundation and probes (Nov 23-25). Exit: Check A on Nov 26
- [ ] S2-j lean docs: credit-log, credit-plan, TODO
- [ ] S2-k preflight.md and rules-summary.md; first commit (the owner pushes by hand)
- [ ] `docs/kiro-journal.md` and `docs/friction-log.md` created; proof (screenshot or output) for every Kiro feature used
- [ ] Probe scripts written, then P1 to P8 run in the matrix: sandbox off/on x IDE/CLI (CLI: also --tui and --legacy-ui)
- [ ] Fixtures: synthetic `tasks.md` with 5 ticked tasks covering every verdict; one real recorded case from earlier work (data only, no code)
- [ ] Kiro spec for FR-1 to FR-4; `design.md` decides how a task maps to a verifier
- Check A passes when: probe results are recorded with proof, fixtures exist, the spec is approved, credits used are 100 or less.

## Probes
P1 do PreToolUse/PostToolUse hooks fire for sub-agent tool calls. P2 does PostToolUse carry the tool result or exit code. P3 which fields do PreTaskExec/PostTaskExec carry. P4 does a non-zero Stop or PostTaskExec hook make the agent act again. P5 does PreTaskExec block a task. P6 do hooks run inside or outside the sandbox, and can they write to the workspace. P7 does a read result show truncation. P8 do hooks run in CLI --tui as well as --legacy-ui. Also note: does a sub-agent run leave files under `~/.kiro/sessions` or `~/.kiro/tasks` (names only; contents are private). Probes write to workspace-relative paths.

## T2 Claim Check core (Nov 26-28). Demo-ready Nov 28
FR-1 to FR-4, FR-7, start FR-12. Cut rule: if not ready by Nov 28, simplify FR-9 and keep FR-8.

## T3 Coverage, report, guard, MCP (Nov 29-Dec 1). Check C
FR-5, FR-6, FR-8, FR-9, FR-12, FR-13.

## T4 Submission (Dec 1-3)
FR-14 (Power), video under 3 minutes, README, Kiro write-up, blog post and social post (#KiroweenHackathon26 first), license, final GO/NO-GO. Submit Dec 3.

## Parked ideas (not in the PRD; need "lock ok")
- I-32 Coverage row for the validation sub-agent ("not applicable" for Spec agents).
- I-33 Read on-disk session and task records as a capture source if sub-agent hooks do not fire.
- Case-file style HTML report as a Kiroween theme (now D1).
## Added Nov 23 (from the judging email and Kiro videos)
- [x] PRD v1.8 applied (includes v1.7): headline, HTML report, Open items, test-change warning, FR-15 Web and Crew probes, FR-16 custom agent
- [x] Judging criteria saved in docs/rules-summary.md
- [ ] Next build step: Task 2 (src/canon.mjs) in the toolmark-core spec, then one task at a time
- [ ] Dogfooding: register .kiro/hooks/toolmark-collect.json as soon as Task 17 is done; from the second spec on, every tick in this repo is captured by Toolmark itself; ticks before that are tasks_md_diff and will show as UNKNOWN
- [ ] T3: toolmark-report spec: FR-5, FR-6, FR-9 (Markdown, HTML, Open items, PR summary line, test-change warning, zero-config run); npm run demo
- [ ] T3: FR-16 custom agent toolmark-reviewer (read-only); check the agent file format in the Kiro docs first
- [ ] T3: spec vs vibe example: one function from a spec task, one from a plain prompt in a temp folder outside the repo; credits, first-try result, number of fixes; one example, not a statistic
- [ ] T3: Web probe and Crew probe (FR-15), capped at 10 credits or 10 minutes each; "not tried" notes are fine
- [ ] T4: docs/field-guide.md (observed hook behavior with proof files), one public blog post (Bonus Blog Prize), social post starting with #KiroweenHackathon26, case study of 2 to 3 real spec runs
- [ ] Nov 29 decision: pay for a plan only if the Web probe needs it; read the price and cancel rules on the pricing page first; credits alone do not need it
- [ ] Write-up: specs, steering and hooks used, and one real surprise (ticks come from task_update, not file-save hooks; sub-agent tool calls fired the workspace hooks)
- [ ] Demo: clean HTML report, the problem in the first 15 seconds, the project working end to end, own-build report shown with its real numbers
- [ ] Open: name search for "Toolmark"; Kiro IDE version; real credit balance on the usage page; Stage One text in the Rules
- [ ] Parked (not in the PRD): fail-before/pass-after runs; ticket-system integration; other coding agents
- [ ] Do not quote third-party company numbers from videos as our evidence; mention them only as someone else's claim, if at all

## Added Nov 24 (PRD v1.9)
- [x] PRD v1.9 applied (FR-17 init, FR-18 tick nudge, FR-19 hook recorder docs, FR-20 audit mode, FR-21 fail-before/pass-after, AI development log, credit policy, time boxes)
- [ ] Credits: nothing is cut for credits; the owner buys more if needed; record the real balance at 240 and 120 remaining
- [ ] Time is the real limit: checks on Nov 26 (Check A), Nov 28 (T2 demo, Check B) and Dec 1 (Check C); the owner decides what ships partial; stretch items (FR-20, FR-21) get one day each and ship partial with an honest label
- [x] Probe P9 before building FR-18: the task_update input fields (completion status field) and whether PreToolUse stdout reaches the agent in the IDE and the CLI
- [ ] FR-17 init: proposals only, owner types YES; T-test proposals only for the exact form `node --test <relative path>`; label the source as agent-writable
- [ ] FR-19: README section for the hook recorder with the privacy warning; .toolmark-probe/ stays git-ignored
- [ ] AI development log: docs/ai-strategy-log.md is seeded; add an entry every time review catches a Kiro error or Kiro does something well
- [ ] Optional (not chosen yet): ask two outside Kiro users to try the tool and give one quoted line each, with permission
- [ ] Order of work: toolmark-core tasks 2 to 19, then the report spec, guard and nudge, init, MCP, custom agent, probes (Web, Crew), then stretch (audit, before/after), then Power, field guide, case study, video, write-up, blog

## Added Nov 24 (PRD v1.10 and review notes)
- [x] PRD v1.10: FR-14 in the Agent Plugins power format (plugin.json, mcp.json, setup skill that creates the hook file with user approval)
- [x] Before core task 15: one probe session for P4 (does a non-zero PostTaskExec or Stop hook make the agent act again), P7 (read truncation) and P9 (task_update input fields; does PreToolUse stdout reach the agent), IDE and CLI
- [ ] Dogfooding now: the probe recorder hook (.kiro/hooks/probe-record.json) is still on and writes every task_update and PostTaskExec of the core tasks to .toolmark-probe/events.jsonl on the owner PC. Do not delete that folder (git-ignored, contains prompts). Use it later as own-build evidence for the core tasks
- [ ] Credit log: add the parser fix (0.83); confirm task 5 (commit says 2.56, owner said 2.86)
- [ ] Write-up: lead with the five strongly supported problems in docs/problems-solved.md

## Added Nov 24 (PRD v1.11, final scope)
- [ ] PRD is final scope: only fixes, section 10.1 items and time cuts
- [ ] T2 smoke task (core task 18): also check that .gitignore does not ignore .kiro and that LICENSE exists (S1)
- [ ] T3: report spec includes the case-file HTML look (D1), helpful error messages (D3), PR summary line on a real PR (P5)
- [ ] T3: GitHub Actions workflow npm ci + npm test, README badge (T4)
- [ ] Nov 28: privacy review of docs/probes/*.events.jsonl before going public (S2)
- [ ] Dec 1: self-audit numbers (P4)
- [ ] Nov 29: repo public (S4), then GitHub Pages demo report (D4) and Kiro feedback posts (T5, owner reviews and posts)
- [ ] Dec 1: demo workspace examples/demo/ with one real Kiro run for the video (P6)
- [ ] Dec 2: numbers card, every number linked to a repo file (P7)
- [ ] Report spec: include D5 contrast test and P9 PR template; add a `fileMatch` steering file with the report wording rules
- [ ] Dec 2: docs/claims.md with smoke test (P8)
- [ ] Report spec (FR-6): the coverage table lists every Kiro surface (IDE, CLI, sub-agent, Web, Crew); surfaces not probed show "Not tested in this project", and the report says a listed row is not a claim of support
- [ ] Dec 1, P6 prep: probe whether unticking and re-ticking a task in Kiro gives a new claim, so the demo can show CONTRADICTED, owner fix, re-verify, PROVEN. If it does not work, the video does not show a retest; a retest option in verify would be a new feature and needs the owner's decision
- [ ] Dec 3: run the judge journey test in docs/write-up-notes.md (GO/NO-GO)
- [ ] J11 one-sentence identity: the hook and identity lines in docs/write-up-notes.md appear with the same words in the video (first 10 s), README line 1 and the Devpost tagline
- [ ] T4: docs/submission-checklist.md (S1), docs/video-script.md (P1), docs/kiro-usage.md (T1), README top and adopt-in-5-minutes (D2, I2), Kiro-surprised-us section (T2)
- [ ] Dec 2-3: video with split screen (P2) and the cell 6 moment (P3), English captions; blog post and social post (I3)
- [ ] Category: Frankenstein (owner confirms at submission)
- [ ] D2 detail: the README top uses a short GIF of the report (a claim turning CONTRADICTED), not only a still screenshot (lesson from the Kiroween 2025 grand prize README)
- [ ] Credit log: confirm task 5 (2.56 or 2.86) and the ledger fix figure

## Presentation plan (review notes, Nov 24; no new features, uses the locked hook line)
- [ ] Report spec (FR-9, D1): section order: summary line (what could not be verified, coverage N of M), one row per claim (verdict chip with the word, reason, evidence id and location, command and exit code, baseline SHA and tree fingerprint), Open items, then a short "What this report does not show" section (PROVEN is not correctness; UNKNOWN is not safe). Charcoal background, restrained amber, green and red; color is never the only signal; no animation
- [ ] Demo report includes a tamper step from fixtures: change one ledger line in a copy, `ledger-verify` prints the first broken seq (shows FR-7 in seconds)
- [ ] P1 video script, 2:00 target: 0:00-0:15 a real Kiro tick and what the evidence shows (cell 6 or P6 run, recorded data only); 0:15-0:35 the hook records the tick; 0:35-0:55 owner types YES; 0:55-1:15 test runs, verdict; 1:15-1:35 HTML report; 1:35-1:50 UNKNOWN and limits; 1:50-2:00 end card with the locked hook line and the name. Cut typing, loading and scrolling in the edit; no mockups
- [ ] README first screen: locked hook line, identity line, real report screenshot, links to the 2-minute video and the Pages report, `npm run demo`; architecture and details below
- [ ] Engineering proof section (README or write-up): test counts by category (unit, property, integration, smoke), the -0 example in three lines, three review fixes with before/after facts (collector race 6/10 to 40/40, timeout 8079 ms to 1005 ms, false CONTRADICTED after a tree change), CI badge, supported environments, limits. Quality of evidence over test counts
- [ ] Report spec (FR-9 detail): per-claim evidence trail in seq order from the ledger (tick, PostTaskExec, Stop snapshot, run approved, test run, verdict), each step with its seq and UTC time; and the verifier run duration (finding `durationMs`) next to each result. Data already recorded; display only. First to shrink under the cut ladder item "HTML report detail"

## Kiro proof plan (review notes, Nov 24; docs only)
- [ ] T1 kiro-usage.md: add a "Without Kiro" column per feature (for hooks: without them the tick can only be seen later from a tasks.md diff, and the tick-time evidence is lost)
- [ ] T1: one traced chain, for example Requirement 8.4 -> Property 12 -> src/verdict.mjs -> CI run link
- [ ] README: a "Judges, 60 seconds" line at the top (Pages report link and `npm run demo`)
- [ ] README: three real output blocks copied from files as they are: the first self-verification (docs/kiro-journal.md), the tamper demo (`Ledger chain broken at seq N`), the probe with `net blocked` and Exit Code 0 (docs/probes/)
- [ ] Footage from now on: after each key moment save a screenshot or a short screen recording (Win+Shift+R) and add one line to docs/footage/README.md (date, what it shows, file name). First item: the verify output with tasks 18 and 19 PROVEN
- [ ] docs/threat-model.md (one page): what an agent could do (edit the verifier config, edit the ledger, edit a test, write a fake prompt event, pipe YES), Toolmark's defence for each, and the known limits that remain (drop-last entries, stale-lock race, shell-written ledger lines)
- [ ] Footage: after FR-8, record the guard blocking an agent write to `.toolmark/` (exit 2 and the message) for the video
- [ ] T1: spec-mode proof line: specs written in Kiro spec mode and tasks run with "Start task" (`.kiro/specs/toolmark-core/tasks.meta.json`, probe cell 6 events)
- [ ] Report spec (UI/UX, option A+ forensic noir; inline SVG header, evidence-tape strip, theme line "Every tick leaves a mark."): case-file cards with case number and verdict stamp, "Cause of verdict" heading, monospace hashes, `@media print` light theme, no animation or scripts (see project-memory "UI/UX decisions")
- [ ] Report spec (FR-9): `verify` ends with the summary line (counts and `Open items before merge: N`) and one next-step hint; respect `NO_COLOR`
- [ ] Before submit: read the Devpost Prizes section (two entries by one owner in Frankenstein: any limit?)
- [ ] Report spec (FR-9 detail): claim history per task from the ledger: when a task has earlier claims, its card shows them (claim id, verdict, date) and "claim N for task X". Display only; fits the P6 arc (CONTRADICTED, fix, PROVEN). Shrinks first with "HTML report detail"

## PRD v1.15 (Nov 24)
- [ ] Probe P10 (scratch workspace, IDE and CLI): does PreToolUse exit 2 stop fs_write and execute_pwsh, for the main agent and a spec sub-agent; what the agent does next. Before building FR-8
- [ ] FR-8 guard (extended): protect .toolmark/, the verifier config folder, .kiro/hooks/toolmark-*.json; best-effort shell match; block agent runs of verify and allow; never block src/ or test/
- [ ] FR-22 evidence gate: PreTaskExec exit 2 on an open CONTRADICTED claim; `allow <claim id>` with YES; fail open on a broken ledger; one recorded run for the video (Nov 28)

## PRD v1.16 (Nov 24)
- [ ] After FR-14: in a clean workspace, time Power import to the first verdict with a stopwatch; write the steps and the time in docs/kiro-journal.md; README "adopt in 5 minutes" uses the real time (P7)
- [ ] T5: for each feedback post to Kiro, add a journal row (date, link, finding, probe file, any reply)

## Theme A+ forensic noir (Nov 24)
- [ ] Video: crime-scene narration in the opening ("the agent left a claim; Toolmark examines the evidence"), the name explained once ("a toolmark is the mark a tool leaves"), end card with the locked hook line
- [ ] Devpost cover image and README screenshot in the same style (real report capture, not a mockup)
- [ ] D5 contrast test includes the amber tape strip and the SVG colors that sit behind text

## CI (T4, Nov 24)
- [ ] toolmark-report spec task 1: Kiro writes .github/workflows/ci.yml (ubuntu and windows, Node 24, npm ci, npm test, contents: read, no secrets); first run green; badge in README
- [ ] After each pushed task: the assistant checks the CI run (gh run list) in addition to the sandbox review

## Review notes (Nov 24, PRD v1.17)
- [ ] README "Judges, 60 seconds" line carries one real number from repo files (P6 run or self-audit counts), linked
- [ ] README credits claim, honest form: "No credits in normal operation (command hooks only, no model calls, no network); a capture failure gives the agent one extra reply (probe P4)"
- [ ] P10 and the FR-22 run: record the agent's reply after the block word for word, for the README
- [ ] README "Tested on": Kiro IDE version (still not recorded: Help > About), Kiro CLI version, Windows 11, Node 24, CI ubuntu and windows
- [ ] P7: where two numbers count different things (credit log vs Kiro usage page), a small table says what each counts; small samples are called small
- [ ] FR-8 and FR-22: latency test, median of 20 real hook starts under 200 ms

- [ ] Self-audit: keep docs/self-audit.md current (numbers A, B, C); before the report spec starts, give its tasks a verifier in the owner config

## Parked (not in the PRD; decide at the Dec 1 check only if every MUST and SHOULD item is done)
- [ ] Idea: read-only Toolmark Crew app (agent and skill that read a project's report and ledger and explain verdicts; no verify, no writes), published to the Crew App Store registry. Only if probe FR-15 Crew shows what Crew exposes; Toolmark capture does not run in Crew (task and file events do not fire there, per the Crew hooks docs). Registry review time is unknown, so a listing before Dec 4 is not assumed. Needs the owner's "lock ok" and a PRD change
- [ ] FR-14 day (Nov 30): check the Kiro docs for a community submission path to kiro.dev/powers; submit if one exists; "Import power from GitHub" stays the documented path either way

## Review notes (Nov 29)
- [ ] docs/authorship.md: table of files written outside Kiro IDE/CLI (by the Kiro Web planning assistant: PRD and docs PRs, scripts/sync.ps1, scripts/dogfood-config.mjs, scripts/p479/*, scripts/task-done.ps1 check), with whether Kiro reviewed them; write-up gets an "Honest notes" section
- [ ] FR-8 and FR-22 tests use real hook payloads from docs/probes/*.events.jsonl, not hand-made JSON (task 8 surface bug came from hand-made env)
- [ ] "Kiro surprised us" story from a real run, word for word: what Kiro did, what the hook did, what Kiro did next (P4 Stop reply now; FR-22 gate run later)
- [ ] T1: specs vs vibe paragraph with data: 10 of 19 spec tasks needed a fix after the tick (docs/self-audit.md); vibe-built items (probe kit, scripts) and how they were checked

## PRD v1.18 closed loop (Nov 29)
- [ ] FR-13: `toolmark_verdicts` returns reason, evidence id, command, exit code and redacted output for a CONTRADICTED claim; redaction test
- [ ] Record one closed-loop run (gate block, MCP read, fix, owner verify PROVEN, next task starts) for the journal and the video
- [ ] P6 measured run: same 3-task spec twice, gate off and on; count tasks started on an open CONTRADICTED claim, verdicts, credits
- [ ] D6 evidence board (report spec): red strings in ledger seq order, static SVG, labels and plain table; README image, Devpost cover, one video shot

## PRD v1.19 (Nov 29)
- [ ] After tasks.md of toolmark-report exists: owner config gets one verifier per task (own test file or T-file); assistant gives the table
- [ ] P11 probe on the owner PC: worktree of an earlier commit, test files copied in, node_modules linked, node --test, worktree removed
- [ ] FR-21 spec right after toolmark-report (4 h box including P11); then every later task is checked with before and after (self-audit Number D)
- [ ] FR-15 replaced: coverage rows Web and Crew "Not tested in this project"; T6 Kiro Web row in docs/kiro-usage.md
- [ ] I5: blog draft Dec 3; blog and #KiroweenHackathon26 post published Dec 4 before submission
- [ ] FR-17 acceptance uses this repo's own `.kiro/specs/toolmark-report/tasks.md` as the fixture: `init` proposes one verifier per task from its "Check:" lines, the owner types YES, and FR-21 runs with that config (video shot: init, the verifiers, YES)

## PRD v1.20 (Nov 30)
- [ ] toolmark-loop spec: owner-held tests (`ownerTests` in config, FR-8 guard, report label); P6 demo uses one owner-held test written before the run
- [ ] Write-up What's next: mutation testing of task tests
- [ ] Write-up: include the "What's next" roadmap from docs/write-up-notes.md (9 items, each marked not built)
- [ ] If time (decide Dec 3 evening, only after the closed loop, README, write-up and video script are done): roadmap #2 requirement coverage (report maps each `_Requirements:_` id to its claims; about 1.5 to 2 h); roadmap #4 head-hash anchoring is already partly true through the PR line (P9 carries the head hash): say so in the write-up, and optionally write the head to a git note on verify (about 30 min). Other roadmap items stay roadmap
- [ ] Runs table in docs/kiro-journal.md "Runs, including failed ones": every P6, P10, P11 and closed-loop run with its result, not only the successful one
- [ ] Video edit list in the video description and the write-up: what was cut, sped up or cropped, and that all screens are real footage (no mockups)
- [ ] P7 numbers card: each number carries its scope, for example "43 PROVEN in this project's own build; one project, not a benchmark"
