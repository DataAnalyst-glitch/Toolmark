# Toolmark: Product Requirements Document

| Field | Value |
|---|---|
| Version | 1.21 |
| Status | LOCKED, final scope (v1.11, Nov 24, 2026; v1.12 cut FR-18 on probe evidence; v1.13 added score items D4, P6, P7, T5, moved the public date and changed the cut order; v1.14 added process items P8, P9, D5, the T1 format and the FR-16 file notes; v1.15 unlocked by the owner to add FR-22 (evidence gate), extend FR-8 and cut FR-20; LOCKED again at v1.15 on Nov 24; v1.16 owner-approved changes to the cut order, P7 and T5; v1.17 renamed the report look to "case file" and added a hook latency check; v1.18 added the closed loop (FR-13 evidence detail, out of the cut ladder), the P6 measured run and the D6 evidence board; v1.19 moved FR-21 to SHOULD and applied it to Toolmark's own tasks, and cut FR-15; v1.20 added owner-held tests to FR-8; v1.21 added D1b, a report polish inside the case-file look (evidence board labels and width, header mark, folder tabs, corkboard); locked). From here only fixes, the low-cost score items in section 10.1, and cuts for time. Any new feature needs the owner to unlock the PRD explicitly and a time check at the next stage gate |
| Owner | Pathuri Venkateswara Rao |
| Event | Kiroween 2026. Submit by Dec 3, 2026. Hard deadline Dec 4, 2026, 2:00 PM PT |
| Build environment | Owner's Windows PC, Kiro IDE and Kiro CLI, Kiro-native |
| Budget | Start balance 780 Kiro credits on Nov 22 (owner-reported). The owner buys more credits if the balance is not enough; no feature is cut because of credits. Review points at 240 and 120 remaining: the owner decides whether to buy. See `docs/credit-plan.md` |
| Rule | Only what is written in this PRD is built |

Provenance: this PRD was drafted in a chat with an external assistant (Kiro Web), then adopted and revised by the owner. Specs, hooks, agents, and code are generated and reviewed in Kiro on the PC. State this in the write-up.

---

## 1. Summary

Toolmark is an evidence layer for Kiro agent sessions. An agent's "done" is a claim. Toolmark checks each claim against evidence the agent cannot write, and reports what it could and could not verify.

Headline: **"An agent's 'done' is a claim, not evidence."**
Principle: **Unknown is not Safe.** Toolmark never says "safe".

## 2. Problem

Kiro agents mark spec tasks complete (`[x]` in `tasks.md`) and report success. Several public reports and the owner's own build show that this marker is not proof.

| # | Observation | Source | Verification status |
|---|---|---|---|
| E1 | Spec sub-agent killed at the 300-iteration limit, reported as succeeded, task ticked `[x]`, last test run failing (issue #11786) | GitHub issue, search snippet | Page not readable (403). Snippet only |
| E2 | Tasks marked `[x]` even when the file modification failed (issue #3901) | GitHub issue, search snippet | Snippet only |
| E3 | "Kiro says files are updated but they really aren't" (issue #5731) | GitHub issue, search snippet | Snippet only |
| E4 | Checkpoints do not track changes from bash or MCP tools | Kiro docs | Read and verified |
| E5 | Hooks skipped in CLI `--tui` mode, run in `--legacy-ui` (issue #7828) | GitHub issue, search snippet | Snippet only. Probe P8 decides |
| E6 | Hook triggers and spec state are listed as "isolated per sub-agent" (steering, MCP, workspace access, permissions are shared) | Kiro docs, sub-agents page (read Nov 19; table read by column order). Owner-quoted sentence "hooks will not trigger in subagents" not found verbatim | Isolation CONFIRMED (owner pasted the page markdown, Nov 19: Spec state and Hook triggers are in the "Isolated per sub-agent" column). Whether hooks fire inside sub-agents: probe P1 decides |
| E7 | Silent 300-iteration ceiling (issue #10848) | Named in a gist only | Not read |
| E8 | Owner's build: 28 tasks ticked while the sandboxed agent shell could not run tests. A real run then showed 40 unit and 11 e2e failures | Owner first-hand, CI run PR #61 | Owner evidence. Causes are documented design plus the owner's opt-in sandbox. None is a proven Kiro defect |

Honest framing: "A completion claim is not evidence." Do not say "Kiro is broken". Do not say "nobody does this".

## 3. Existing work and positioning

| Existing | What it does | Overlap | Toolmark difference |
|---|---|---|---|
| Kiro built-in **validation sub-agent** (docs read Nov 19, page updated Nov 13, 2026) | After the default agent finishes a substantial change (3+ files, new module, or several requirements), it checks up to 5 claims from your request using focused evidence. Pass or fail with a one-line reason. One correction pass, then stops | Same goal: request vs evidence | Docs say: Plan, Spec, Quick Spec and Bug Fix agents do NOT use it. It inherits the session policy (cannot do more than the agent). It reuses the agent's test results and avoids the full suite. It may use its own judgment for qualitative claims. IDE and CLI V3 only, gradual rollout, not Web or CLI 2.x. A pass "means the checks it chose found no gap, not that the change is correct". No persistent ledger, no coverage map, not per `tasks.md` tick |
| Kiro Crew Task Runner reviewer | LLM reads the git diff. Review exceptions are non-fatal and count as passed | Status of work | Deterministic, owner-side verifier. An unverifiable claim is UNKNOWN, never passed |
| `kiro-verify-completion` skill (listing page, unread) | Instructs the agent to show fresh evidence | Same goal | It runs inside the agent's own session, so it relies on the agent. Toolmark verifies outside it (D1) |
| `ckpt` (GitHub, unread) | Git-based checkpoints for AI sessions, works with Kiro | Side-effect undo | Journal (optional) is not core. Reuse ideas, do not rebuild |
| session-inspector-for-kiro, Kiro Credit Tracker | Credit and usage tracking | Credits | Not built here |
| Spec Doctor (Kiroween entry) | Spec linting and drift | Spec quality | Not built here |
| AgentMon Live (Codenotary) | Live monitoring of agents including Kiro (news snippet) | Monitoring | Monitoring shows activity. Toolmark issues per-claim verdicts and coverage |
| Karate Labs pages | Vendor pages on trust and governance, Kiro | Possible overlap | Unread (403). Do not claim novelty |

Novelty claim allowed in the write-up: "claim-by-claim verdicts from an owner-side verifier, plus an explicit coverage map of what Toolmark could not see." No claim of being first.

## 4. Goals and non-goals

### Goals
- G-1. For every checked task claim, produce exactly one verdict with a reason and evidence reference.
- G-2. Show how much of a session Toolmark could actually observe (Capture Coverage), per Kiro surface.
- G-3. Keep the ledger and verifier out of the agent's reach.
- G-4. Demonstrate the above in a 3-minute video using recorded or synthetic data.
- G-5. Track every credit and review at the thresholds. The owner buys more credits if the balance is not enough; no feature is cut because of credits.

### Non-goals (not built, even if good ideas)
Dashboard. Cross-platform support beyond Kiro. Kiro Crew app. Credit tracking. Full spec linting or drift detection. Automatic fixing of failing work. LLM-based judging. Network services or accounts. Ticket-system integration such as Jira (the Open items list is plain text to copy). Support for other coding agents.

## 5. Users

| Persona | Need |
|---|---|
| P-A: Solo developer using Kiro specs (the owner) | Know which ticked tasks are real before merging |
| P-B: Reviewer or judge | See in one page what was proven and what was not |

## 6. Scope

### 6.1 In scope (P0, must ship)

**FR-1 Claim extraction.** Read `tasks.md` and detect tasks changed to `[x]`. Each becomes a claim with: claim id, task id and text, time, baseline git SHA, claimed-by surface (IDE, CLI, sub-agent if known).
- Acceptance: given a fixture where 5 tasks are ticked, 5 claims are written. A diff or hash of `tasks.md` is the fallback when no task hook fires (D3).

**FR-2 Verifier (owner-side).** Run only when the owner starts it. Runs outside the agent sandbox (D1). Uses an allowlist of commands in a config the agent cannot edit (D7). Before running, shows diffs of test and config files changed since the baseline SHA, and waits for owner confirmation.
- Acceptance: verifier never runs from a hook. A task without a configured verifier gets UNKNOWN with reason NO_VERIFIER (D2).
- Test-change warning: for each claim, the report lists the test and config files changed since the Baseline_SHA (the same path filter as the Dry_Run_Preview, untracked files included) as `tests_changed_since_baseline`. It is a warning field next to the verdict. It never changes the verdict, and `decide()` does not receive it. Reason: an agent can make a test pass by editing the test.

**FR-3 Claim types.** Two evidence types ship:
- T-test: a mapped test command passes or fails.
- T-file: the claimed file change exists in the git diff since the baseline SHA (covers E2 and E3). Untracked files count.
- Acceptance: a fixture where the task says "create X" but X is absent yields CONTRADICTED.

**FR-4 Verdicts.** Exactly four:

| Verdict | Rule |
|---|---|
| PROVEN | Verifier ran owner-side, passed, and the baseline SHA matches the current tree |
| CONTRADICTED | Verifier ran and failed, or T-file evidence is absent, or an OWNER_DECISION task was ticked without a matching user prompt (D6) |
| NOT_PROVEN | Capture was complete for the claim and no evidence was found |
| UNKNOWN | Anything else. Reason codes: NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED |

There is no "safe" or "pass" state.

**FR-5 Termination status.** Each session or sub-agent run is labelled COMPLETED, FAILED, TERMINATED, PARTIAL, or UNKNOWN when the data allows. Otherwise UNKNOWN.

**FR-6 Capture Coverage.** For each source (task hook, tool hook, git, sub-agent hooks), classify: Captured, Not supported on surface, Not configured, Not observed, Unknown. Output the demo metric "verification coverage N of M tasks".
- Acceptance: the probe matrix (D8) results feed the coverage table. NOT_PROVEN is only allowed where coverage is Captured.

**FR-7 Ledger.** Append-only JSONL under `.toolmark/` (D4). Each entry carries the previous entry's hash (tamper evidence, SHOULD). Agent writes to `.toolmark/` are denied by permissions and a PreToolUse guard. Includes untracked files in any snapshots (D5).
- Acceptance: an attempted agent write to `.toolmark/` is blocked and itself recorded when possible.

**FR-8 Minimal hook guard.** A PreToolUse hook on supported surfaces: block writes to `.toolmark/` and to the verifier config (explicit `exit 2`).
- v1.15 extension (same hook, same rule "protect the evidence, never the work"): (a) file tools (`fs_write` and other write tools seen in probes) writing to `.toolmark/`, the verifier config folder, or `.kiro/hooks/toolmark-*.json` are blocked; (b) shell commands (`execute_pwsh` and the CLI shell tool) whose text names one of those paths, or starts Toolmark's owner commands (`verify`, `allow`), are blocked; this is a text match, best effort, and the docs say a determined shell command can still get past it, which is why the ledger stays hash-chained; (c) the stderr message is neutral and addressed to the owner (probe P4). The guard never blocks writes to source or test files, and never exits 2 for any other reason.
- v1.20 owner-held tests: the Verifier_Config may list `ownerTests` (repo-relative globs, for example `owner-tests/**`). The guard blocks agent writes to those paths, by file tools and by best-effort shell match, like the other protected paths. The report labels each run "checked by an owner-held test (the agent cannot edit it)" when every test file in the verifier argv is under `ownerTests`, and "checked by an agent-writable test" otherwise. The label never changes a verdict. The P6 demo uses one owner-held test written before the agent run, and says so on screen.
- Probe P10 comes first, in the scratch workspace: on the IDE and the CLI, does `PreToolUse` exit 2 stop an `fs_write` and a shell call, for the main agent and for a spec sub-agent, and what does the agent do next. FR-8 is built only on what P10 shows.
- Acceptance: P10 is recorded in `docs/probes/`; tests show a blocked write for each protected path and an allowed write for `src/` and `test/`; the hook exits 0 for every other tool call; the guard runs on every tool call, so a test starts the real hook process 20 times and its median time is under 200 ms (v1.17).

**FR-9 One-page report.** A Markdown report and one self-contained HTML file (inline CSS, no scripts, no network, opens offline) with: verdict table, coverage table, termination statuses, baseline SHA, the list of UNKNOWN reasons, the test-change warning per claim, and an **Open items** list. Open items has one line per claim that is not PROVEN (verdict, reason, the evidence id or "no evidence exists", and a suggested next step such as "fix the failure" or "add a verifier"), written as plain text the owner can copy into an issue tracker. The report also has a one-line summary for a pull request description: `Open items before merge: N`, with the counts per verdict and the ledger head hash. The wording never says ready, safe or clear. The HTML shows each verdict as a chip that carries the verdict word and not only a color (NFR-8), a coverage bar that reads "N of M tasks", and a first line that says what could not be verified. `npm run demo` writes both files from bundled fixtures, so a judge can see the report without running Kiro.
- Acceptance: both files carry the same facts from the same data; the HTML has no script tag and no external URL; `npm run demo` works on a clean clone with no install step.
- Acceptance: with no Verifier_Config the report still renders and says "coverage 0 of N: no verifier configured" instead of failing.

**FR-10 Probe matrix.** Run a 2x2 matrix: sandbox off/on x IDE/CLI. In CLI, test `--tui` and `--legacy-ui`. Record P1 to P7 plus P8 (TUI hooks). Probes write to workspace-relative paths. Results are stored in `docs/probes/` with proof (command output, screenshots).

**FR-11 Kiro-native process.** Steering, specs, hooks, custom agent, sub-agent probe, IDE vs CLI comparison, and the Kiro journal and friction log are produced in Kiro with proofs (screenshots, outputs, Est. Credits Used). Guided by `docs/TODO.md`.

**FR-12 Property-based tests (PBT).** Property tests (Kiro IDE PBT, which is IDE-only per docs) on the pure verdict function, the ledger hash chain, and report redaction. Properties include: no input yields a "safe" state; NOT_PROVEN never appears when coverage is not Captured; any tamper with a ledger entry breaks verification; same input gives same verdict (NFR-6).
- Acceptance: PBT runs locally at no credit cost; at least 3 properties pass; one failing example found by PBT (if any) is recorded in the friction log with proof.

**FR-13 MCP server (read-only).** A small local stdio MCP server exposing read-only tools: `toolmark_report` (returns the latest report) and `toolmark_verdicts` (returns verdicts for a task id). It MUST NOT run the verifier, write the ledger, or accept shell input (D1, D7). Registered in the workspace MCP config.
- v1.18 closed loop: for a CONTRADICTED claim, `toolmark_verdicts` also returns the reason, the evidence id, the command, the exit code and the redacted verifier output (the same text the report shows). A blocked agent (FR-22) reads why and fixes the work; only the owner's `verify` can turn the claim PROVEN. The agent never certifies itself.
- Acceptance: the agent can call the tool and read verdicts; a test shows the server has no write path; a test shows the returned output is redacted (a fake token in the verifier output comes back as [REDACTED]); one recorded closed-loop run (FR-22 block, MCP read, fix, owner verify PROVEN, next task starts) goes into `docs/kiro-journal.md` and the video. Behavior under sandbox `mcpSandboxing` is recorded in the probe results.

**FR-14 Kiro Power.** Package Toolmark as a Kiro Power in the Agent Plugins format that the Kiro docs describe ("Create powers", read Nov 24, 2026): `plugin.json` (required: `$schema`, `name`, `version`, `description`, `author`, `keywords`), `mcp.json` (the read-only MCP server of FR-13) and `skills/toolmark-setup/SKILL.md`. The docs list no place for hooks or steering in this format, so the setup skill (a) creates `.kiro/hooks/toolmark-collect.json` in the user workspace, which Kiro asks the user to approve because writes to `.kiro/hooks` always ask, (b) tells the user to create the Verifier_Config outside the repository or run `toolmark init` (FR-17), and (c) carries the evidence wording rules that the steering file holds in this repo. Install path: Kiro Powers panel, Add Custom Power, Import power from GitHub (needs the public repository) or Import power from a folder.
- Acceptance: `plugin.json` validates against the schema URL; importing the Power from a folder in a clean workspace loads the MCP tools and the skill; running the skill creates the hook file only after the user approves; the steps and a screenshot are recorded in `docs/kiro-journal.md`. Cut first if time runs short (see cut ladder).

**FR-15 Surface probes: Web and Crew (CUT in v1.19 for time; replaced by honest notes, see the v1.19 bullet).** v1.19: the coverage table lists Web and Crew as "Not tested in this project"; the Kiro usage page (T1) describes how Kiro Web was used in this project (the planning assistant that reviewed each task and sent docs pull requests), states that its hooks were not probed, and gives the reason Crew was not tried (no time; the Crew hooks docs say task and file events do not fire there). Original text, kept for the record: Add one Kiro Web session and one Kiro Crew chat to the probe matrix, only to record which hooks and task events each surface exposes. The results feed the coverage table (FR-6) and the Kiro write-up.
- Web: only if the account can use Kiro Web (the docs say a paid tier is required) and the repository is public on GitHub with no secrets. One short session with the probe hook committed in the repo; record which hook triggers fire. The hooks docs list five triggers for Web (Prompt Submit, Agent Stop, Session Start, Pre Tool Use, Post Tool Use) and no task or file triggers.
- Crew: one chat, no bots, no workers, no schedules, no 24/7 mode, no sub-agents. Install it per the Crew docs, register the probe recorder as a Crew hook, run one prompt, record the events. The Crew hooks docs say task and file events are stored but do not fire; confirm or correct that by observation.
- Limits: each run stops at 10 credits used or 10 minutes. If Web is not available on the account, or Crew is not installed within 30 minutes, record "not tried" with the reason and spend nothing more. Cut order: Crew first, then Web.
- Acceptance: `docs/probes/` holds one note per surface with proof (output or screenshot) or an honest "not tried" note, and the coverage table gets one row per surface.

**FR-16 Custom agent (read-only).** One custom agent, `toolmark-reviewer`, in `.kiro/agents/`. It can read the report and the ledger and explain them in plain language, list the Open items, and never say a claim is safe or ready. Its tools are read-only; shell and write tools are not listed. File format (Kiro docs "Creating custom agents", read Nov 24, 2026): a Markdown file in `.kiro/agents/` with front matter `name`, `description`, `tools`, `permissions.rules` (capability, match, effect) and `resources` (for example `file://.kiro/steering/**/*.md`). v1.14 notes: `tools` lists read tools only; `permissions.rules` deny `fs_write` and `shell` explicitly; `resources` lists `.kiro/steering/evidence-policy.md` so the wording and framing rules apply to this agent too (whether a custom agent loads workspace steering without this is not confirmed, so it is listed explicitly).
- Acceptance: the agent file exists and loads in the IDE or CLI (or a "not tried" note says why); it is invoked once on a sample report; the result and a screenshot go into `docs/kiro-journal.md`; a write attempt by this agent is denied by its permissions.

**FR-17 `toolmark init` (suggest verifiers).** A command the owner starts by hand (never a hook). It reads `tasks.md` and `package.json` and prints a proposed Verifier_Config: (a) a T-file verifier for each file path written in backticks in a task's text; (b) a default test command taken from the `test` script; (c) a T-test verifier only for commands of the exact form `node --test <relative path inside the repo>` found in task text. Task text is writable by the agent, so every proposal is labelled "from tasks.md (agent-writable)" and nothing is run. The config is written to the default path outside the repository only after the owner types YES (no `--yes` flag; non-TTY input counts as not approved). An existing config is never overwritten.
- Acceptance: a fixture `tasks.md` with five backticked paths gives five T-file proposals; a fixture with none gives zero and says why; an existing config stays unchanged; without YES nothing is written; no command is executed; the first report after init on the fixture project shows a coverage above zero.

**FR-18 Advisory tick nudge (CUT in v1.12, not built).** Cut on Nov 24 by the owner after probe P9: on both the IDE and the CLI no sign was seen that `PreToolUse` stdout at exit 0 reaches the agent (`docs/probes/README.md`, cells 7 to 9), so the nudge would have no observed effect. The probe result goes into the write-up as a finding. Original text, kept for the record: A `PreToolUse` command hook with matcher `task_update` that, when a task is about to be marked completed, prints one line to stdout for the agent. Without a verifier: `Toolmark: task N has no verifier, so a tick will be UNKNOWN; tell the owner instead of claiming it is done.` With a verifier: `Toolmark: task N will be checked by the owner's verifier; do not claim it passes.` It reads the Verifier_Config read-only, always exits 0 and never blocks (never exit 2). Probe P9 comes first: record the `task_update` input fields (the completion status field) and whether the stdout reaches the agent in the IDE and in the CLI. The report states whether the nudge was active, because it can change agent behavior; the case study keeps runs with and without it apart.
- Acceptance: P9 is recorded in `docs/probes/`; the hook never exits non-zero; it writes nothing and runs no verifier; the message contains no secret values.

**FR-19 Hook recorder for the community.** Package the probe recorder (`scripts/probe-record.mjs` and a sample hook file) as a documented tool in the README and in `docs/field-guide.md`: how to install it in any workspace, which events it records, how to read the output, how to remove it. Privacy: it records full hook payloads, including prompts and tool inputs, so the docs say to delete `.toolmark-probe/` after use and never commit it; the folder is in `.gitignore`.
- Acceptance: the README section exists with the privacy warning; the recorder is copied into a clean temporary workspace and records one event; `.toolmark-probe/` is ignored by git.

**FR-20 Audit mode (stretch; CUT in v1.15, its one-day time box goes to FR-22).** `toolmark audit` reads the git history of `tasks.md` in a repository that never had Toolmark hooks. For each commit where a task changed to `[x]` it records a historical claim (tick source `git_history`, baseline = the parent commit). Evidence is read-only: whether each file path written in backticks in the task text exists in that commit's tree. A missing path gives CONTRADICTED. A present path, or no path, gives UNKNOWN (CAPTURE_INCOMPLETE, because nothing was captured at the time, or NO_VERIFIER); audit never gives PROVEN. No test runs unless the owner approves it through the same preview and YES gate. The summary counts ticks per verdict and per reason, so a repository can see how many of its ticks were checkable.
- Acceptance: on a fixture git repository with six ticks in three commits, two of them naming a file that is missing in that commit, audit reports two CONTRADICTED and four UNKNOWN with reasons; it writes only under `.toolmark/`; no network; no command runs without YES.
- Time box: one day. If it is not finished, ship what works and label it partial.

**FR-22 Evidence gate (v1.15).** A `PreTaskExec` command hook. Before Kiro starts a spec task, it reads the ledger; if a claim in the same spec has the verdict CONTRADICTED and no later claim for that task has a verdict other than CONTRADICTED, and the owner has not allowed it, the hook exits 2 so the task does not start. It prints one neutral line on stderr for the owner: `Toolmark: task N claim C is CONTRADICTED (evidence E). Owner: fix it and run verify, or run allow.` UNKNOWN, NOT_PROVEN and claims without a verdict never block. `node src/cli.mjs allow <claim id>` records an `owner_allow` entry only after the owner types YES in a terminal (no flag, non-TTY is not approval, the same rule as verify). Reads only; it runs no verifier and writes nothing.
- Basis: probe P5 (cell 6) showed a `PreTaskExec` exit 2 stops the task before the sub-agent starts; probe P4 showed hook stderr reaches the agent. Known limit from P5: the blocked task stays `[~]` (in progress); the message and the docs say so.
- Story: Toolmark guards three moments: before a write (FR-8, `PreToolUse`), at the tick (collector), and before the next task (FR-22, `PreTaskExec`).
- Acceptance: tests with fixture ledgers: CONTRADICTED blocks (exit 2), a later PROVEN claim for the same task unblocks, an `owner_allow` unblocks, UNKNOWN does not block, a broken or missing ledger does not block and says so on stderr (fail open, because a gate that blocks on its own failure would stop all work); one recorded run in the scratch workspace with the message and the `[~]` state; the hook never writes; its median time over 20 real process starts is under 200 ms (v1.17).

**FR-21 Fail-before/pass-after (SHOULD from v1.19).** For a T-test claim, after the normal preview and YES, also run the same allowlisted command in a temporary git worktree of the Baseline_SHA, outside the repository, with the current versions of the test files from the preview copied in and dependency folders linked from the main tree. The result `before_after` is `fail_to_pass` (fails at the baseline, passes now), `pass_to_pass` (passes at both: the test may not exercise the change) or `not_run` (worktree, linking or run failed). It is an annotation shown next to the verdict, like the test-change warning. It never changes the verdict, and `decide()` does not receive it.
- Acceptance: on a fixture, a new function with a new test gives `fail_to_pass`, and a test that always passes gives `pass_to_pass`; the worktree is removed even when the run fails; the allowlist, timeout and YES gate apply; nothing outside the temporary directory is written.
- Time box: one day. If it is not finished, ship what works and label it partial.
- v1.19: built right after the toolmark-report spec, so every later Toolmark task (guard, gate, MCP, Power, init, custom agent) is checked with it. Each such task gets its own verifier in the owner config: a T-test with the task's own test file (the "Check:" line of `tasks.md`) or a T-file for a file the task creates; a task with no code (docs, CI, steering) shows `before_after` as "not applicable". A missing task test file makes the run fail, so a tick without its own test is CONTRADICTED. Probe P11 comes first: on the owner's Windows PC, a git worktree of an earlier commit with the test files copied in and `node_modules` linked runs `node --test` and is removed afterwards. Time box: 4 hours including P11. The before and after results feed self-audit Number D (`docs/self-audit.md`).

### 6.2 Optional (P1). Build only if credits used are under 500 and Check B has passed
- Side-effect Journal: snapshots before and after shell and MCP calls, targeted undo with human approval. Evidence: checkpoints do not cover bash or MCP (E4), destructive deletes reported (issue #4347, snippet only).
- Spec Gate: deterministic verifiability lint, rules justified by real failures, gated by Check A and under 35% of credits.
- Dependency delta (lockfile diff per session).

### 6.3 Out of scope
Everything in section 4 non-goals. Ideas I-01 to I-31 in `docs/TODO.md` stay parked.

### 6.4 Priorities inside P0 (no new scope; decides what is cut first)
| Priority | Items | Why |
|---|---|---|
| MUST (the spine of the demo) | FR-1, FR-2, FR-3, FR-4, FR-7, FR-9 (Markdown), FR-10 (probes, scripted), FR-11 (journal and proofs) | Without these there is no product and no honest write-up |
| SHOULD | FR-5, FR-6, FR-8, FR-22 (evidence gate), FR-12, FR-9 (HTML report, Open items, test-change warning), FR-21 (fail-before/pass-after, v1.19), FR-16 (custom agent), FR-17 (init), FR-19 (hook recorder docs); FR-15 cut in v1.19 | Coverage and PBT carry the "Unknown is not Safe" story and the Kiro-features score; the report, Open items, init and surface breadth serve Potential Impact, Design, Presentation and Technological Implementation |
| STRETCH (starts after the T2 demo is ready; time-boxed; ships partial with an honest label) | none left: FR-20 cut in v1.15, FR-21 moved to SHOULD in v1.19 | The strongest ideas for Innovation and Impact. Both are read-only or annotations, so they cannot change the core verdicts |
| COULD (cut first) | FR-13, FR-14 | Kiro-feature breadth; cut in this order: FR-14, FR-13 |

Open design question for `design.md` (not scope): how a task maps to a verifier. Candidate: an owner-edited config outside `.kiro/` with a default test command plus per-task entries; T-file paths from the task text or the same config. Decide with fixtures in T1.

## 7. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 Security | Never auto-run agent-written code outside the sandbox. Verifier commands come only from an allowlist the agent cannot edit. Quote and escape every value placed in a shell command. No secrets in the ledger. Demos use fake packages and fake credentials |
| NFR-2 Honesty | No claim without a stated source. No "safe" state. Every unread source is marked unread |
| NFR-3 Performance | Claim extraction under 2 seconds for a 200-task file. Verification time is bounded by the owner's test command, with a configurable timeout |
| NFR-4 Portability | Windows first (PowerShell). Linux and macOS best effort |
| NFR-5 Footprint | Smallest dependency set. Stack proposed by Kiro in `design.md` within the owner's installed Node version. No network access at runtime |
| NFR-6 Determinism | Same inputs produce the same verdicts. No LLM in the verdict path |
| NFR-7 Maintainability | Verdict logic is a pure function with fixtures covering every verdict and reason code |
| NFR-8 Accessibility of report | Readable without color, plain headings, no scripts required |
| NFR-9 Cost | Always-loaded steering stays short. One task at a time. No "Run all tasks". Sub-agents only with approval |

## 8. Design constraints (carried from discussion)

D1 verifier owner-side, outside the sandbox. D2 no verifier means UNKNOWN (NO_VERIFIER). D3 do not rely on PostTaskExec alone. D4 ledger in `.toolmark/`, agent writes denied. D5 snapshots include untracked files. D6 OWNER_DECISION ticks need a matching user prompt. D7 never auto-run agent code outside the sandbox. D8 probes as a 2x2 matrix.

## 9. Threat model (summary)

| Threat | Mitigation |
|---|---|
| Agent edits the ledger or verifier config | Deny rules, PreToolUse guard, hash chain, config outside agent write scope |
| Agent edits tests so they pass | Show test and config diffs since baseline before the owner confirms |
| Agent-written code runs at verification | Allowlist only. Owner starts the run. Diff shown first |
| Hook not running on a surface | Reported as coverage gap, never silently treated as clean |
| Wrong inference from a sandbox failure | The report separates "could not run" (UNKNOWN) from "ran and failed" (CONTRADICTED) |

## 10. Demo and success metrics

Demo script (under 3 minutes): (0) opening line: "A sandbox limits the agent. But when a limited agent says 'all tests pass', who checks?"; (1) an agent says all tasks are done; (2) the Toolmark report shows verdicts and the Open items list; (3) a CONTRADICTED task from a real recorded fixture (from the owner's earlier incident); (4) the coverage table shows what Toolmark could not see; (5) the same report on this project's own later tasks, captured by Toolmark itself, numbers as they are; (6) one-line closing: "A completion claim is not evidence."

| Metric | Target |
|---|---|
| Verdict fixtures passing | All 4 verdicts and all 3 UNKNOWN reasons covered |
| Probe matrix | 4 cells recorded with proof, P1 to P8 |
| Kiro surface (for the write-up) | Evidence for custom agent, hooks, specs, steering, MCP, PBT, Power, IDE vs CLI. Bonus: blog post and social post |
| Own-build evidence | From the second spec on, ticks in this repo are captured by Toolmark itself; the report on those tasks is shown with its numbers as they are, UNKNOWN included |
| Case study | 2 to 3 real spec runs: number of claims and the count per verdict, with limits stated; one example set, not a statistic |
| Field guide | `docs/field-guide.md`: observed hook behavior on the tested surfaces (ticks come from task_update, exit code 0 can hide a block, hooks fire for sub-agent tool calls, parallel calls), each with a proof file; plus one public blog post (Bonus Blog Prize) |
| Spec vs vibe example | One small function built from a spec task and one built from a single plain prompt in a temp folder outside the repo; compare credits, first-try test result and number of fixes; labelled as one example |
| AI development log | `docs/ai-strategy-log.md`: issues found in Kiro-generated requirements, design and tasks during human review, each with the fix and the evidence, and what Kiro did well (at least 5 entries) |
| Demo | Under 3 minutes, uses recorded or synthetic data. No re-run of long agent sessions |
| Credits | Start 780, tracked per task. Review points at 240 and 120 remaining: the owner decides whether to buy more. Nothing is cut for credits |
| Submission | Public repo, OSI license (MIT unless the Rules say otherwise), Kiro write-up, video |

Ratings are estimates and not guarantees. Assistant estimate: about 7/10 (range 6.5 to 7.5).

### 10.1 Low-cost score plan (locked in v1.11)
Basis: the five equally weighted criteria (Devpost email, `docs/rules-summary.md`), what three named judges said they look for, and Devpost guidance that judges may score from the video, the text description and the repository alone (Devpost update for another hackathon, search snippet; the article page was not readable). A developer tool can win; it still has to look finished. Almost every item below is documentation, video work or a few lines of code.

| ID | Criterion | Item | Cost | When |
|---|---|---|---|---|
| S1 | Stage One (pass/fail) | `docs/submission-checklist.md` from the Rules: public GitHub repo, license visible in About, `/.kiro` committed and not ignored, video under 3 minutes public on YouTube, category and bonus fields, write-up, pre-existing work disclosed, English. The smoke test also checks that `.gitignore` does not ignore `.kiro` and that `LICENSE` exists | Small | T2 smoke task, T4 |
| S2 | Stage One, privacy | Before the repo goes public: review `docs/probes/*.events.jsonl` for personal data (prompts, `C:\Users\...` paths); redact or trim, keep the proof | Small | Nov 28 (moved in v1.13, so the repo can go public on Nov 29) |
| S3 | All | Category: Frankenstein (hooks, git, local sandbox, hash chain, MCP and a Power stitched into one tool). The owner confirms at submission | None | Locked |
| P1 | Presentation | Video script in `docs/video-script.md`: the problem in the first 15 seconds, the working tool end to end, under 3 minutes (judges need not watch past 3), English captions | Small | Dec 1-2 |
| P2 | Presentation, Innovation | Split screen: Kiro chat says the task is complete; the Toolmark report shows CONTRADICTED with its reason | Video only | Dec 2 |
| P3 | Impact, Presentation | The real probe moment from cell 6: the agent said it had not checked the file and ran no tests, and `task_success` was still true | Video only | Dec 2 |
| P4 | Innovation, Impact | Self-audit: Toolmark's verdicts on this project's own ticked tasks, numbers as they are (UNKNOWN included), captured by the probe recorder for the core tasks and by the collector from task 17 on. Protocol and numbers A to D in `docs/self-audit.md`; v1.19 adds Number D: for tasks checked with FR-21, how many were `fail_to_pass`, `pass_to_pass` and `not_run` | Small | Dec 1 |
| P5 | Impact | The pull-request summary line (FR-9) shown on a real PR of this repo | Small | T3 |
| D1 | Design, Presentation | Case-file look for the HTML report (FR-9, renamed in v1.17): dark theme, each claim styled as a forensic case file ("Case file", "Examination", "Cause of verdict"), CSS only, no scripts, readable without color (NFR-8). Verdict names and wording rules do not change | Small | T3 report spec |
| D2 | Design | README top: one report screenshot, three lines (what, why, how), a 60-second quick start with `npm run demo`, and the Power import path | Small | T4 |
| D3 | Design | Every error message says what happened and what to do next (config missing, git missing, lock busy, no verifier) | Small | T3 |
| T1 | Technological Implementation | `docs/kiro-usage.md`: one row per feature the Rules ask about (IDE, CLI, Web, Crew, custom agents, hooks, specs vs vibe, steering, MCP, PBT, powers) with the file path and the proof; the write-up is built from it. Format (v1.14): columns Feature, Role in Toolmark, Status (Done, Planned, Not yet measured), Observed result; Observed result is filled only with a link to evidence. Steering shows three inclusion modes: always, manual and one `fileMatch` file with the report wording rules that loads only for report source files | Small | T4 |
| T2 | Technological Implementation | "Kiro surprised us" section from the field guide: ticks come from `task_update`, hooks fired for sub-agent tool calls, exit code 0 under the sandbox | Small | T4 |
| T3 | Technological Implementation | AI development log (`docs/ai-strategy-log.md`) kept current; the write-up quotes 3 to 5 entries | None | Ongoing |
| T4 | Technological Implementation, Design | GitHub Actions workflow that runs `npm ci` and `npm test` on push, with a status badge in the README (no secrets, no deploy) | Small | T3 |
| I1 | Impact | `docs/problems-solved.md` leads the write-up: the five strongly supported problems first | None | Done, keep current |
| I2 | Impact | "Who it is for" and "adopt in 5 minutes" (Power import, `toolmark init`) in the README | Small | T4 |
| I3 | Impact | Bonus prizes: public blog post saying it was written for Kiroween 2026 (Bonus Blog Prize); one social post that starts with #KiroweenHackathon26 (Social Blitz) | Small | Dec 2-3 |
| S4 | Stage One, all | Repository public on Nov 29 after the S2 review, so the Pages link (D4), the Power import from GitHub (FR-14) and the Web probe (FR-15) can be tried early | None | Nov 29 |
| P6 | Presentation, Innovation | Demo workspace `examples/demo/`: a tiny project with a three-task spec, owner verifiers (one T-file, two T-test) and its own config. One real Kiro run is recorded for the video and the verdicts are shown as they come, UNKNOWN included. Anything prepared before the run (for example a test the owner wrote first) is said on screen. v1.18 measured run: the same three-task spec run twice from the same start, once with the FR-22 gate off and once on; recorded per run: tasks started on top of an open CONTRADICTED claim, final verdicts, credits. Two runs are a small sample and the write-up says so | Small to medium | Dec 1 |
| P7 | Impact, Technological Implementation | Numbers card in the write-up and the video, every number read from a repo file and linked: tests and properties, review findings and fixes (`docs/ai-strategy-log.md`), friction findings, probe cells, credits (`docs/credit-log.md`), self-audit verdict counts (P4), and the measured adoption time (v1.16): in a clean workspace the owner times, with a stopwatch, Power import to the first verdict, recorded in `docs/kiro-journal.md` with the steps; the README "adopt in 5 minutes" line links to that number and is reworded to the real time if it is longer. No number without a file | Small | Dec 2 |
| D4 | Design, Presentation | The `npm run demo` HTML report published as one static file on GitHub Pages, linked at the top of the README and the write-up, so a judge sees the report in one click without installing anything. Same file as the demo output: no scripts, no network, not a web server | Small | Nov 29, after S4 |
| T5 | Impact, Technological Implementation | Send two or three confirmed findings to Kiro through its public feedback or issue channel, each with the probe file as proof (for example: a hook file written outside the IDE is listed "(disabled)" until the window is reloaded; `PreToolUse` stdout at exit 0 showed no effect on the agent). The owner reviews and posts; the write-up links them. v1.16: each post gets a row in `docs/kiro-journal.md` (date, link, finding, probe file, any reply); a reply or fix from Kiro is quoted only with its link, and no reply is stated as no reply | Small | Nov 29, after S4 |
| P8 | Presentation, honesty | `docs/claims.md`: every factual sentence in the README, the write-up and the video script has a row (claim id, status Built and tested, In review or Planned, evidence file). Each row also carries the value as stated (for example a test count), the commit SHA it was observed at, and a check: a text pattern that must appear in the evidence file, or "manual" with the reason. A smoke test checks that each evidence path exists, that each pattern is found, and that each claim id in `docs/write-up-notes.md` is in the table. A file that exists is not enough. Toolmark's own claims are checked the way it checks ticks | Small | Dec 2 |
| P9 | Impact | `.github/pull_request_template.md` with a completion-evidence section (commands run with exit codes, commands not run with the reason) and a slot for the Toolmark line `Open items before merge: N` with the ledger head hash, so P5 shows on every PR. The line is printed by the report command and pasted as is, never typed by hand | Small | T3 report spec |
| D5 | Design | A contrast test for the HTML report: every text and verdict-chip color pair in the inline CSS meets the WCAG AA contrast ratio (4.5:1 for normal text), body text is at least 14px, and if the report has links they keep a visible focus style. A small Node function, no dependency. The write-up says "contrast checked to the AA ratio", not "WCAG compliant" | Small | T3 report spec |
| D6 | Design, Presentation | Evidence board in the HTML report (v1.18): one screen where each claim is a pinned case-file card and labelled red-string lines join, in ledger seq order, tick, test run, verdict, gate block, fix and PROVEN. Built from ledger entries only (no mockup), static inline SVG, no script, no animation, no network; every line has a text label and the same data appears below as a plain table; colors are in the D5 contrast test. Used for the README image, the Devpost cover and one video shot. Shrinks first under "HTML report detail" (cards stay) | Small to medium (about 2 h) | Report spec |
| D1b | Design, Presentation | Report polish inside the D1 case-file look (v1.21). Fix: evidence-board line labels are never clipped or covered by cards, and the board fits the page width without sideways scroll at 1280 px (wrap rows or scale the SVG). Polish: an inline SVG header mark (evidence tag with a fingerprint) replaces the current header shape; case-file cards get a folder-tab heading; the evidence board gets a CSS corkboard texture and keeps its red-string lines. CSS and inline SVG only, no scripts, no image files, no network (same as D1, D4, D6). Verdict names, verdict wording and numbers are never themed; the word autopsy is not used; readable without color (NFR-8); all new color pairs are in the D5 contrast test. A full Halloween look (pumpkins, ghosts) was considered and not adopted: it weakens the trust message and is Costume Contest scope. After the change, `docs/demo/report.html` and `docs/demo/report.png` are regenerated from `npm run demo`, and the video is recorded only after that. First to cut if time runs short | Small (about 1.5 to 2 h) | Dec 2, before the video |
| T6 | Technological Implementation | Kiro Web row in `docs/kiro-usage.md` (v1.19): what Kiro Web did in this project (task reviews with sandbox tests, docs pull requests, probe kit), what it did not do (no product code after v1.19; hooks not probed), linked to `docs/authorship.md` | Small | Dec 3 |
| I5 | Impact | Bonus prizes on a fixed slot (v1.19): blog post draft Dec 3, blog and the #KiroweenHackathon26 social post published Dec 4 before the submission, both linked in the form | Small | Dec 3 to 4 |
| I4 | Impact (optional, owner choice) | Two outside Kiro users try it once and give one quoted line each, with permission | None | If time |

Not done, on purpose: auditing other entrants' repositories, a dashboard or web server (D4 is one static file), support for other coding agents, invented numbers.

## 11. Milestones (revised Nov 22, 2026 from the owner PC clock)

| Tier | Window | Content | Exit |
|---|---|---|---|
| T1 Foundation and probes | Nov 23-25 | Finish S1, bring in docs, probes P1 to P8 (scripts), fixtures, specs for FR-1 to FR-4 | Check A, Nov 26 |
| T2 Claim Check core | Nov 24-28 | FR-1 to FR-4, FR-7, FR-12 (the toolmark-core spec); we are ahead of schedule, so it starts now | Demo-ready Nov 28 |
| T3 Coverage, report, guard, MCP | Nov 28-Dec 1 | FR-5, FR-6, FR-9 (Markdown, HTML, Open items, test-change warning), FR-8 (guard), FR-17 (init), FR-13, FR-15, FR-16, FR-19 | Check C |
| T3b Stretch | Nov 30-Dec 2 | FR-20 (audit mode, one-day box), FR-21 (fail-before/pass-after, one-day box); each ships partial with an honest label if its box runs out | Owner decides at the Dec 1 check |
| T4 Submission | Dec 1-3 | FR-14 (Power), field guide, case study, AI development log, video, README, write-up, blog and social post, license, final GO/NO-GO | Submit Dec 3 |

v1.19: the windows above are history. The live schedule (Nov 29 to Dec 4, 10 hours a day) is in `.kiro/steering/project-memory.md`.
Credit plan from 780: allocations, not predictions. The 120 reserve is a review point, not a freeze. If the balance is not enough, the owner buys more. Measure the first five tasks and re-plan.
Non-code work starts early to avoid a last-day crunch: Kiro journal and friction log entries after every task; write-up skeleton by Nov 28; blog draft by Dec 1.
Cut rule (TIME only, never credits; the owner decides at the Nov 26, Nov 28 and Dec 1 checks): if a deadline cannot be met, simplify the report and keep the Markdown report; FR-8 stays. Cut ladder, first cut first (order changed in v1.13, v1.15, v1.16, v1.18 and v1.19): FR-16, FR-14, FR-21, FR-22 with FR-13 (the closed loop, cut together), the test-change warning, the HTML report detail. FR-12 (PBT) stays because it is local and free. Stretch items that run out of their time box ship partial with an honest label, never silently. FR-18 was cut in v1.12 on probe evidence (P9), not for time. FR-20 was cut in v1.15 to give its time box to FR-22. v1.16 keeps FR-14 (Power) longer because it is the five-minute adoption path for Kiro users; if FR-13 is cut, the Power ships the setup skill without `mcp.json` and says so. v1.18 moves FR-13 next to FR-22: the two form the closed loop.

## 12. Risks

| Risk | Likelihood | Impact | Response |
|---|---|---|---|
| Probes show sub-agent hooks do not fire | Medium | Coverage gaps larger | Report them as coverage findings. Fall back to diffing `tasks.md` (D3) |
| Time, 11 days left on Nov 22 | High | Cut scope | Priorities (6.4) and cut rule |
| Scope growth after v1.7 and v1.8 | Medium | Time and credits | Cut ladder in section 11; nothing new without a PRD version |
| Too much to finish in the days left | High | Unfinished or weak items lower the score | Order of work and time boxes (section 11); stretch items ship partial with an honest label; the owner decides at the Nov 26, Nov 28 and Dec 1 checks |
| Credits run out | Medium | Work pauses | The owner buys more credits; review points at 240 and 120; one task at a time |
| Overlap with existing tools | High | Weaker novelty | Positioning in section 3, no "first" claims |
| Rules unverified (403) | Medium | Compliance | Gates in section 13 |
| Developer-tool demo is less visual | Medium | Presentation score | Strong one-page report, clear 3-minute story |
| Planning overran (Nov 24 to Nov 29 without build work) | Happened | About 5 days left on Nov 29 | v1.19: planning stops; live schedule in `.kiro/steering/project-memory.md`; submit target Dec 4, 10 PM IST |
| Kiro sponsor sensitivity | Low | Tone | Neutral citations, "complements Kiro" |

## 13. Compliance gates (before public push or spending credits on specs)
1. Rules read (see `docs/rules-summary.md`, owner paste Nov 19). RESOLVED: multiple submissions allowed if substantially different; categories are Resurrection, Frankenstein, Skeleton Crew, Costume Contest; Crew bonus needs a separate new Crew app + public repo. STILL OPEN: Judging Criteria and Prizes sections (the paste stopped before them); judging weights stay unverified.
1b. Submission checklist from the Rules: public GitHub repo with detectable OSI license in About; `/.kiro` at root and NOT in `.gitignore`; video under 3 minutes on YouTube; Kiro write-up covering IDE/CLI/Web/Crew, custom agents, hooks, specs vs vibe, steering, MCP, PBT, powers; disclose any pre-existing code or work.
1c. Credits: the owner received the 4,000-credit allotment; the balance on Nov 22 was 780. The owner will buy more credits if needed. Record the real balance in `docs/credit-log.md` at each review point.
1d. Ghost of Kiroween Past bonus: not eligible (owner did not register in 2025).
1e. Judging criteria (Devpost email, Nov 23, owner paste): five equally weighted criteria: Potential Impact, Technological Implementation, Design, Innovation/Idea, Presentation. Still unread: what Stage One checks and the full criteria text in the Rules. See `docs/rules-summary.md`.
2. Real credit balance and overage setting confirmed.
3. Name search for "Toolmark" done.
4. New work only: repo started on or after Oct 30, 2026. No code copied from the owner's other Kiroween entry. Disclose its existence if the Rules require.

## 14. Open questions
Stack choice (Kiro proposes in `design.md`). Category. Exact hook payload fields (probe). Whether the hooks run inside the sandbox (docs silent, probe).

## 15. Change control
Any change to sections 6 to 8 needs the owner's explicit "lock ok" and a new PRD version entry here.

| Version | Date | Change |
|---|---|---|
| 1.21 | Dec 2, 2026 | Owner approval ("lock ok"): D1b report polish inside the case-file look (board label clipping and width fix, header mark, folder tabs, corkboard); full Halloween look considered and not adopted; D1b is first to cut. No new FR. LOCKED |
| 1.20 | Nov 30, 2026 | Owner approval: owner-held tests (config `ownerTests`, guarded by FR-8, labelled in the report); mutation testing considered and not adopted (time, overlap with FR-21), listed under What's next. LOCKED |
| 1.19 | Nov 29, 2026 | Owner approval: FR-21 moved from stretch to SHOULD, built right after the report spec and used on Toolmark's own later tasks with per-task verifiers (probe P11 first, 4-hour box); self-audit Number D; FR-15 cut for time, replaced by honest Web and Crew notes; T6 Kiro Web row; I5 fixed slot for the bonus posts; cut ladder FR-16, FR-14, FR-21, FR-22 with FR-13; planning-overrun risk recorded. LOCKED |
| 1.18 | Nov 29, 2026 | Owner approval: closed loop (FR-22 gate blocks, FR-13 `toolmark_verdicts` returns the redacted evidence for a CONTRADICTED claim, the agent fixes, the owner's verify decides); FR-13 leaves the front of the cut ladder and is cut only together with FR-22; P6 adds a measured run with the gate off and on; D6 evidence board. Owner time: 10 hours a day. LOCKED |
| 1.17 | Nov 24, 2026 | Owner approval: D1 renamed from an "autopsy" look to a "case file" look (visible headings Case file, Examination, Cause of verdict; the word autopsy is not used in the product); FR-8 and FR-22 acceptance add a median hook time under 200 ms over 20 real process starts. LOCKED |
| 1.16 | Nov 24, 2026 | Owner approval: cut ladder moves FR-14 (Power) after FR-16 to keep the adoption path for Kiro users; P7 adds the measured adoption time (stopwatch, clean workspace, Power import to first verdict); T5 posts are tracked in the Kiro journal with any reply. Not adopted: use on a second project, outside users as a goal. No new FR. LOCKED |
| 1.15 | Nov 24, 2026 | Owner unlocked the PRD: FR-22 evidence gate (`PreTaskExec` exit 2 on an open CONTRADICTED claim, owner `allow` with YES) added to SHOULD; FR-8 extended (hook file protection, best-effort shell match, blocks agent runs of verify and allow) with probe P10 first; FR-20 cut, its time box goes to FR-22; cut ladder updated |
| 1.14 | Nov 24, 2026 | Owner approval: process items P8 (claims table with a smoke test), P9 (PR template with the Toolmark line), D5 (contrast test for the HTML report), T1 format (Observed result needs evidence; a `fileMatch` steering file), FR-16 file notes from the Kiro docs. No new FR |
| 1.13 | Nov 24, 2026 | Owner request ("add what raises the score"): section 10.1 items S4 (public on Nov 29), P6 (demo workspace with one real Kiro run), P7 (numbers card from repo files), D4 (demo report on GitHub Pages), T5 (confirmed findings sent to Kiro); S2 moved to Nov 28; cut ladder now cuts FR-14 and FR-13 before FR-21. No new FR |
| 1.12 | Nov 24, 2026 | Owner decision after probe P9 (option A): FR-18 cut, because no sign was seen on the IDE or the CLI that `PreToolUse` stdout reaches the agent; the result is a write-up finding. Removed from the SHOULD tier, T3 and the cut ladder |
| 1.11 | Nov 24, 2026 | Owner request ("add all low-cost items that raise the score, then lock"): section 10.1 score plan (S1-S3, P1-P5, D1-D3, T1-T4, I1-I4), category Frankenstein, CI workflow, evidence-autopsy HTML look; PRD marked final scope |
| 1.10 | Nov 24, 2026 | Owner "Ok for V1.10": FR-14 now follows the Agent Plugins power format from the Kiro docs (plugin.json, mcp.json, skills). Hooks and steering are not part of that format, so a setup skill creates the hook file with user approval and carries the wording rules. No other scope change |
| 1.9 | Nov 24, 2026 | Owner request: added FR-17 (init suggests verifiers), FR-18 (advisory tick nudge, after probe P9), FR-19 (hook recorder as a community tool), FR-20 (audit mode, stretch), FR-21 (fail-before/pass-after, stretch), the AI development log, stage gates and time boxes; credits are not a reason to cut (the owner buys more if needed), time is; the cut ladder now applies to time only |
| 1.8 | Nov 24, 2026 | Owner request ("add what we discussed that raises Potential Impact and Innovation"): headline changed to match the product (claim vs evidence; supply-chain wording removed); test-change warning (FR-2, FR-9); Open items list, pull-request summary line and zero-config report (FR-9); FR-16 read-only custom agent; own-build, case-study, field-guide and spec-vs-vibe items in section 10; cut ladder and risks updated; ticket-system integration and other-agent support added to non-goals. Credits ceiling unchanged |
| 1.7 | Nov 24, 2026 | Owner request after the Devpost judging email: HTML report moved from COULD to SHOULD (FR-9) and npm run demo added; FR-15 added (one small Web run and one small Crew run, capped) |
| 1.6 | Nov 22, 2026 | No new features. Schedule moved to the owner PC clock (Nov 22); budget made consistent (780 start, thresholds by remaining); priorities MUST/SHOULD/COULD added (6.4); verifier-mapping question recorded |
| 1.5 | Nov 19, 2026 | Owner request ("MCP, PBT, Power: add to PRD"): added FR-12 PBT, FR-13 read-only MCP, FR-14 Power; tiers and cut ladder updated. Purpose: Rules require the write-up to show these Kiro features. Credits ceiling stays 800 |
| 1.4 | Nov 19, 2026 | Section 13 compliance gates updated from the official Rules paste. No scope change |
| 1.3 | Nov 19, 2026 | Positioning table only: added the validation sub-agent row (verified from Kiro docs). No scope change |
| 1.2 | Nov 19, 2026 | Credit ceiling lowered from 1000 to 800 (owner request). Thresholds 560 / 680 / reserve 120. Optional P1 only under 500 used. No feature change |
| 1.1 | Nov 19, 2026 | Demo opening line added (owner "Ok"). No scope change |
| 1.0 | Nov 19, 2026 | Locked v3-lite. Added at owner request: FR-3 T-file type (issues #3901, #5731), probe P8 for CLI TUI (issue #7828), positioning table |
