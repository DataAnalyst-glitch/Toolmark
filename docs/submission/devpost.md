# Devpost submission text (draft; the owner pastes it into the form)

Fields marked OWNER are answered by the owner personally and are not drafted here.

**Project name:** Toolmark

**Tagline:** Every Kiro tick, backed by your own test.

**Category:** Frankenstein (OWNER confirms)

**Links:** GitHub https://github.com/DataAnalyst-glitch/Toolmark · Demo report https://dataanalyst-glitch.github.io/Toolmark/demo/report.html · Video https://youtu.be/GIMPoXVlsr8

**Built with:** kiro, kiro-hooks, kiro-specs, mcp, node.js, fast-check, github-actions

---

## Inspiration
Toolmark verified its own 44-task Kiro build: 65 PROVEN · 0 CONTRADICTED · 6 UNKNOWN · 128 hook events in 8 probe runs · 464 tests · 29 AI review findings. These are not goals — they are what happened.

Kiro specs ship whole task lists quickly and that speed moves the bottleneck to review. Kiro is transparent: in our first probe, the agent told us it had not run tests. We wanted that observation to be automatic and owner-controlled for every tick. Toolmark turns each Kiro tick into evidence.

## What it does
Toolmark checks every ticked Kiro task with your own test.
- **Record.** Kiro hooks capture the tick (`task_update`, `PostTaskExec`), the turn end (`Stop`) and a tree fingerprint, into a hash-chained ledger.
- **Verify.** The owner runs `verify` and types YES. The owner's test runs outside the agent. Piped input is never approval; there is no `--yes` flag.
- **Report.** A Markdown and an HTML case file per claim: PROVEN, CONTRADICTED, NOT_PROVEN or UNKNOWN, with the cause, the command, the exit code, the evidence trail, the tests that changed, and a pull request line `Open items before merge: N`.
- **Guard and gate.** A `PreToolUse` guard keeps the agent from writing the evidence, the owner's config, Toolmark's hooks or owner-held tests. A `PreTaskExec` gate keeps Kiro from starting the next task while a claim is CONTRADICTED; the same task can restart to fix it.
- **Closed loop.** The blocked agent reads why through a read-only MCP tool, fixes the work, and only the owner's verify can turn the claim PROVEN. The agent never certifies itself. In the recorded run (Run 2, owner PC), Kiro implemented `add` as `a - b` and ticked task 1; the owner's verify said c-3-1 CONTRADICTED. The `PreTaskExec` gate then refused to start task 2 and named c-3-1 and its evidence. Kiro said it could not run `verify` or `allow` itself and would not work around the hook. After the fix, the owner's verify said c-23-1 PROVEN, task 2 ran, and the final count was PROVEN=2 with Open items 0. The ledger showed 46 entries, chain intact.
- **Fail-before, pass-after.** For a passing test, Toolmark also runs it on the code before the tick, so a test that passed before the change is flagged as not testing it.
- **Adopt.** `init` turns the `Check:` lines Kiro already writes in `tasks.md` into owner verifiers. Kiro writes the check; Toolmark holds Kiro to it.

## How we built it with Kiro
- **Specs:** three specs (core: 19 tasks, report: 16, loop: 9), each task with its own test file. Requirements and design were reviewed before tasks; the review findings are in `docs/ai-strategy-log.md`.
- **Hooks:** six hook triggers. Before building on them we probed them: 9 cells on IDE and CLI, sandbox on and off, plus P10 (does `PreToolUse` exit 2 block, for sub-agents too) and P11 (Windows git worktree). Results and failed attempts are in `docs/probes/`.
- **Steering:** always-on project memory and evidence policy, a manual preflight, and a `fileMatch` file with the report wording rules.
- **MCP:** a read-only server (`toolmark_report`, `toolmark_verdicts`) returning redacted evidence.
- **Custom agent:** `toolmark-reviewer`, read tools only, write and shell denied.
- **Power:** `power/` with `plugin.json`, `mcp.json`, a setup skill and a self-contained server copy.
- **Property-based tests:** fast-check properties in all three specs. They found real defects: a `-0` in a ledger payload, and a CR leaking into the HTML report.
- **CLI:** the probes ran on Kiro CLI V3 as well; tool names and keys match the IDE.
- **Kiro Web:** a planning assistant session reviewed every task with its own sandbox tests and sent documentation pull requests. It wrote no product code (`docs/authorship.md`).

**Toolmark verified its own build tick by tick:** 71 Kiro spec ticks, 65 PROVEN by each task's own test, 6 UNKNOWN with the reason, 0 CONTRADICTED. In the first spec, 10 of 19 ticked tasks still needed a fix found in review. That is the problem Toolmark exists for: PROVEN means the owner's test passed, and the case file shows exactly which test that was.

## Kiro surprised us
- Ticks are written by `task_update`; no file-save event fires for `tasks.md`.
- Under the local sandbox, a blocked network call printed an error and still exited 0.
- A hook file written outside the IDE stays "(disabled)" until the window is reloaded.
- `PreToolUse` stdout at exit 0 showed no effect on the agent; exit 2 blocks on IDE and CLI, for spec sub-agents too, and the agent stopped and asked every time.
- A probe hook that matched its own text blocked Kiro from fixing it.
- We read state from git and the ledger, as with any tool, rather than from a summary.
- In a vibe chat, Kiro marked a task done by editing `tasks.md` as a plain file. No hook fires for that, so Toolmark recorded no claim and `verify` said "No claims without a verdict." Ticks are captured when a task runs through Start task.
- Started from the Power install folder, the Power's MCP server could not find our ledger and answered "no ledger". It needs `--root <workspace>` in a workspace `mcp.json`.

## Challenges
- Two collector hooks for one tick produced duplicate claims in 6 of 10 runs until one lock covered read, diff and append.
- A verifier timeout waited for grandchild processes (8 s for a 1 s limit) until the whole process tree was killed.
- A nested `node --test` exits 0 when `NODE_TEST_CONTEXT` is set, which would have turned a failing test into PROVEN; the verifier now drops that variable.
- Running the test suite rewrote the committed demo report, which made our own verify say UNKNOWN for one task; we kept that verdict and moved the demo test to a temp folder.

## Adoption, measured
One run on the owner's PC, phone stopwatch: Power import took 4:10. First verdict in a clean run: about 12 minutes (Run 2). First-ever run with one failed attempt and manual hook setup: 25:00 (Run 1). That time includes one failed attempt (the plain-file tick above) and adding the gate and guard hooks by hand, because the Power installs only the collect hook. The closed loop then worked end to end: CONTRADICTED, the gate blocked the next task, the agent read why through MCP, fixed the code, and the owner's verify turned the claim PROVEN. Steps and findings: `docs/kiro-journal.md` (Run 1).

## What we learned
Specs gave every task a test to be held to; vibe sessions were faster for small fixes but needed their own review. Evidence has to be captured at the moment of the claim, and an honest UNKNOWN is better than a guessed PROVEN.

## What's next
Pass the workspace root to the Power's MCP server and print next-step paths that match how the CLI was started (both seen in the closed-loop runs, `docs/kiro-journal.md` F2 and F3), mutation scores for task tests, requirement coverage per spec, a flaky-test label, head-hash anchoring outside the workspace, audit mode for repositories without Toolmark, Kiro Web and Crew capture when they expose task events.

## Honest notes
The owner made every decision, ran every verify, and wrote the verifier config. Kiro wrote the product code and tests. The Kiro Web planning assistant drafted the PRD and documentation as pull requests. Claude (Anthropic) helped the owner edit the video from real screen recordings (Run 2 on the owner's PC): crops, highlights, speed-ups labelled on screen, and captions. The report scroll is an automated capture of the real Run 2 report.html, made by Claude; the page was not modified. Narration is text-to-speech (Gemini). Every edit is listed in the video description. Pre-existing work: none; the owner's other Kiroween entry shares no code.

---
OWNER fields: country, age of majority, eligibility, submitter type, employment questions, 2025 participation, bonus prize fields (Blog, Social Blitz), video URL.
