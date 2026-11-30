# Implementation Plan: toolmark-loop

## Overview

Node.js ES modules, no new dependencies, one file per module of the `design.md` Components table. Order: FR-21, guard with owner-held tests, gate and allow, MCP, reviewer agent, init, Power, hook registration, checkpoint. Tests use `node:test` and `fast-check` (already a dev dependency).

How to run: Supervised mode, one parent task at a time ("Start task" on the parent runs its sub-tasks in one turn), never "Run all tasks". Tests and `verify` run in the Owner's terminal.

Check convention (as in `toolmark-report`): every leaf task has one line `- Check: \`node --test test/<name>.test.mjs\``. A parent task with sub-tasks has no Check line of its own; its sub-tasks do. Property sub-tasks use the same test file as the sub-task they follow and are required (no `*`). The report changes of Requirement 12 are split across tasks 1, 2 and 3; each one is tested in that task's own file. Existing tests must keep passing after every task (`npm test`, Owner terminal).

PRECONDITIONS (Owner actions, not tasks): probe P10 is recorded in `docs/probes/` before task 2; probe P11 is recorded in `docs/probes/` before task 1. The hook files for the Guard and Gate are created only in task 8, so the Guard never blocks the tasks that build it.

## Tasks

- [x] 1. FR-21: fail-before/pass-after annotation
  - PRECONDITION: probe P11 (Windows git worktree of an earlier commit with test files copied in and `node_modules` linked, `node --test` run, worktree removed) must be recorded in `docs/probes/` first. The link kind in step 1.1 is the one P11 shows works. Stop and ask the Owner if the note is missing.
  - From docs/probes/p11-worktree.md: remove the node_modules junction itself first (fs.unlinkSync on the link, falling back to fs.rmdirSync, never a recursive delete through it), then remove the worktree; build every path with path.join. A test checks the real node_modules is unchanged after a passing run and after a failed run.
  - Time box: four hours including P11. If unfinished, ship what works and label it partial.

  - [x] 1.1 Implement `src/beforeafter.mjs`
    - `mapBeforeAfter(current, baseline)`, `REASONS` (fixed codes: `worktree_failed`, `link_failed`, `copy_failed`, `timeout`, `argv_not_allowed`, `current_not_passed`, `no_baseline_sha`, `run_failed`) and `baselineRun(opts)` as in design "FR-21: baseline run": temp dir under `os.tmpdir()`, `git worktree add --detach`, copy of non-deleted `testsChanged` files with `safePath` on both sides, link to `node_modules`, `runTest` with `shell: false` in the worktree, cleanup in `finally` in this order: remove the link entry itself, `git worktree remove --force`, `rmSync` of the temp dir, `git worktree prune`; each step guarded so one failure does not skip the next; never throws; `opts.inject` lets tests force a failure after a named step
    - Example tests in `test/loop-beforeafter.test.mjs` (temp git repo with a configured user): new function plus new test gives `fail_to_pass`; an always-passing test gives `pass_to_pass`; forced failure after the link step gives `not_run` and afterwards `git worktree list` has one line, the temp dir is gone, the tree fingerprint equals its earlier value and a sentinel file in the main `node_modules` still exists; a timeout gives `timeout`
    - Reuses unchanged: `src/run.mjs` (`runTest`, `safePath`), `src/tree.mjs`
    - Check: `node --test test/loop-beforeafter.test.mjs`
    - _Requirements: 3.1, 3.3, 3.4, 3.7, 3.8_

  - [x] 1.2 Write property test for the mapping
    - **Property 6: Baseline mapping is a truth table**
    - **Validates: Requirements 3.4**
    - Check: `node --test test/loop-beforeafter.test.mjs`

  - [x] 1.3 Wire the baseline run into `verify`
    - In `src/cli.mjs`: for each T-test verifier, a wrapper returns `current_not_passed`, `argv_not_allowed` or `no_baseline_sha` as `not_run` with the reason, else calls `baselineRun` (cache key `JSON.stringify([argv, sha, passExitCode])`, reuse the existing `testsChanged` list); spread `{beforeAfter, beforeAfterReason?}` into the `finding` after `testsChanged`; no field for T-file, `run_refused` or no verifier; `preview()` prints `  baseline run: same command in a temporary worktree of <sha7>, outside the repository` for each T-test plan with a baseline SHA
    - `decide()` and `buildInput()` are not touched. Existing `test/cli.test.mjs` passes unchanged
    - Tests in `test/loop-verify-beforeafter.test.mjs`: finding carries the field for T-test and not for T-file; the Verdict for the same claim is identical with the baseline step stubbed to `not_run`; piped `YES` runs nothing (no worktree appears); the preview line is printed before the prompt
    - Check: `node --test test/loop-verify-beforeafter.test.mjs`
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6, 3.7, 1.1_

  - [x] 1.4 Show the annotation in both reports
    - `text.mjs`: Fixed_Text `rowBeforeAfter`, `baFailPass` ("fails at baseline, passes now"), `baPassPass` ("passes at baseline and now"), `baNotRun(reason)`, `notApplicable`, one text per reason code. `model.mjs`: `beforeAfter` from the linked finding (`{kind: "na"}` when absent, unknown values shown with `v()`). `facts.mjs`: `FACTS` gains `beforeAfter`; `MD_LAYOUT.caseRows` gains the row. `markdown.mjs` and `html.mjs` render the row next to `testsChanged`
    - Tests in `test/loop-report-beforeafter.test.mjs`: each value renders in both files with the same fact; T-file and no-verifier claims show `not applicable`; Verdicts, counts, Open item total and the PR line are identical to a ledger without the field; no forbidden word in the new Fixed_Text; existing report tests pass
    - Check: `node --test test/loop-report-beforeafter.test.mjs`
    - _Requirements: 12.1, 12.3_

- [ ] 2. FR-8: hook guard with owner-held tests
  - PRECONDITION: probe P10 (PreToolUse exit 2 blocks `fs_write` and a shell call, IDE and CLI, main agent and a spec sub-agent, and what the agent does next) must be recorded in `docs/probes/` first, with every tool name that writes a file or runs a shell and its `tool_input` keys. `GUARD_TOOLS` in 2.2 is corrected from that note. Stop and ask the Owner if the note is missing.
  - The hook file is not created here (task 8).

  - [ ] 2.1 Add `src/ownertests.mjs` and `ownerTests` validation
    - `compileGlob`, `matchesAny`, `literalPrefix`, `testHeld` as in design "Owner-held tests". `src/config.mjs` accepts an optional `ownerTests` (non-empty repo-relative strings; no leading `/` or `\`, no drive, no `..` segment) with an error that names `ownerTests[i]`, and exports `configTargetProblem(root, file)` (reuses the inside-root and under-`.kiro` checks). A config without `ownerTests` behaves as before; existing `test/config.test.mjs` passes unchanged
    - Tests in `test/loop-ownertests.test.mjs`: glob examples (`**`, `*`, literal, case on Windows mode), `testHeld` for no `ownerTests`, one covered file, a mix, a directory argument, no path argument; invalid `ownerTests` rejected; `configTargetProblem` for inside, under `.kiro`, and a valid outside path
    - Check: `node --test test/loop-ownertests.test.mjs`
    - _Requirements: 5.1, 5.3, 5.5_

  - [ ] 2.2 Implement `src/hookio.mjs` and `src/guard.mjs`
    - `readPayload`, `finish`; `classify(payload, ctx)`, `GUARD_TOOLS` (from the P10 note), `GUARD_MESSAGE(kind)` and the entry, as in design "Guard". Order of kinds: verifier config, ledger, Toolmark hook file, owner-held test, owner command. Only declared keys are read. Bad stdin, missing fields and an invalid config exit 0 with one stderr line. Nothing on stdout
    - Write `docs/guard.md`: what is protected, that the shell match is text-only and best effort, that a determined command can pass it (so the Ledger is hash-chained), that only the default config path is read, and that symlinks are not resolved
    - Tests in `test/loop-guard.test.mjs` using `test/helpers/probe-payload.mjs` (real `data` objects from `docs/probes/*.events.jsonl`): a blocked file write for each Protected_Path kind; each shell form (`.toolmark`, config folder, `toolmark-*.json`, an `ownerTests` prefix, `cli.mjs verify`, `cli.mjs allow`); allowed: `src/`, `test/`, `.toolmark-probe/`, `ledger-verify`, `report`, read tools; paths with `..`, mixed separators and different case; every tool name in the P10 note is in `GUARD_TOOLS`; garbage and empty stdin exit 0; stdout empty on exit 0; the 20 real process starts have a median under 200 ms
    - Reuses unchanged: `src/config.mjs` (`loadConfig`, `defaultConfigPath`)
    - Check: `node --test test/loop-guard.test.mjs`
    - _Requirements: 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 2.1, 2.2, 2.3, 2.4, 5.2_

  - [ ] 2.3 Write property tests for glob and guard
    - **Property 1: Glob matching is closed and local**
    - **Property 2: Guard never blocks unprotected paths**
    - **Property 3: Guard blocks every spelling of a protected path**
    - **Property 5: Test-held label is total and monotone**
    - **Validates: Requirements 4.2, 4.4, 4.7, 5.1, 5.3**
    - Check: `node --test test/loop-guard.test.mjs`

  - [ ] 2.4 Record `testHeld` in `verify` and show it in both reports
    - `cli.mjs`: read `ownerTests` from the loaded config and spread `{testHeld}` into T-test findings only (T-file and no-verifier get none); `decide()` and `buildInput()` untouched. Report: `rowTestHeld`, `heldOwner` ("checked by an owner-held test (the agent cannot edit it)"), `heldAgent` ("checked by an agent-writable test"); `model.mjs`, `facts.mjs` (`FACTS` gains `testHeld`), `markdown.mjs`, `html.mjs` as in task 1.4
    - Tests in `test/loop-testheld.test.mjs`: finding value for owner-held, agent-writable and absent cases; the Verdict is identical for every `testHeld` value; both reports carry the same fact; counts and PR line unchanged; existing report tests pass
    - Check: `node --test test/loop-testheld.test.mjs`
    - _Requirements: 5.3, 5.4, 12.1, 12.3, 12.4_

- [ ] 3. FR-22: evidence gate and allow
  - The hook file is not created here (task 8).

  - [ ] 3.1 Implement the gate
    - `src/ledger-read.mjs` (`readLedgerLines`, `readGapsText`; read-only, `ENOENT` gives empty), `src/gate-rule.mjs` (`blockingClaims`, `taskIdOf`), `src/gate.mjs` (`evaluate` and the entry using `hookio`) as in design "Gate". Message exactly as Requirement 6 criterion 3. Missing ledger, unparseable line and broken chain exit 0 with a stderr cause and the words `not blocking`. The gate writes nothing and runs nothing
    - Tests in `test/loop-gate.test.mjs` with fixture Ledgers built by `appendEntry` and a real `PreTaskExec` payload from `docs/probes/cell6-ide-spec-tasks.events.jsonl` (change only `spec_name`, `cwd`, `task_name`): CONTRADICTED blocks with the exact line; a later PROVEN claim unblocks; a later claim with no verdict still blocks; an `owner_allow` unblocks; UNKNOWN and NOT_PROVEN do not block; another spec does not block; the same task id starting passes while another id blocks; unparseable `task_name` blocks; `(1 more)` suffix; missing and tampered Ledger do not block and say so; the gate does not change the ledger bytes; the 20 real process starts have a median under 200 ms
    - Reuses unchanged: `src/ledger.mjs` (`verifyChain`, `parseEntry`)
    - Check: `node --test test/loop-gate.test.mjs`
    - _Requirements: 6.2, 6.3, 6.4, 6.5, 6.6, 2.1, 2.2, 2.3, 2.4_

  - [ ] 3.2 Write property test for the blocking rule
    - **Property 4: Blocking rule equals an independent oracle**
    - **Validates: Requirements 6.3, 6.4**
    - Check: `node --test test/loop-gate.test.mjs`

  - [ ] 3.3 Implement `approval.mjs` and `allow`
    - `src/approval.mjs` `askApproval({stdin, isTTY, write, prompt})`; `cli.mjs` replaces its local `confirm` with it using the same prompt text (existing CLI tests pass unchanged). `src/allow.mjs` `runAllow` as in design (refuses on a broken chain; the id must be in `blockingClaims(entries, null, null)`; prints claim, reason and evidence id; appends one `owner_allow` entry `{claimId, taskId, specPath, evidenceId}` only after Approval). `commands.mjs` gains `allow`; `cli.mjs` routes it. Update any existing test that lists `COMMANDS`
    - Tests in `test/loop-allow.test.mjs`: piped `YES` is refused and nothing is appended; injected terminal `YES` appends one entry and the chain stays intact; unknown id and non-blocking id append nothing and exit 1; the Gate then no longer blocks that claim and the verdict in the report is still CONTRADICTED; `src/` has no `--yes` or `--force`
    - Check: `node --test test/loop-allow.test.mjs`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 1.1, 1.2_

  - [ ] 3.4 Show the allow in both reports
    - `summary.mjs`: each Open_Item gets `allowed` from an `owner_allow` entry for its claim id; `facts.mjs` `openItemSegs` appends Fixed_Text `openItemAllowed` ("allowed by the owner for the gate; the verdict is unchanged"); the Evidence_Trail already links the entry by `claimId`
    - Tests in `test/loop-report-allow.test.mjs`: the trail lists the `owner_allow` entry with sequence number and time; the Open item carries the suffix in both files with the same fact; verdict, counts, Open item total and PR line are unchanged; existing report tests pass
    - Check: `node --test test/loop-report-allow.test.mjs`
    - _Requirements: 12.2, 12.3, 12.4, 7.4_

- [ ] 4. FR-13: read-only MCP server
  - [ ] 4.1 Implement `src/mcp.mjs` and register it
    - Newline-delimited JSON-RPC 2.0 over stdio as in design "MCP server": `initialize`, `ping`, `tools/list` (exactly `toolmark_report` and `toolmark_verdicts`, `additionalProperties: false`), `tools/call`; root from `--root`, `TOOLMARK_ROOT` or the working directory; the report is rendered in memory from `buildModel`, `renderMarkdown`, `loadCoverageData`, `parseGaps` and `ledger-read.mjs`; `toolmark_verdicts` validates `taskId` against `^\d+(\.\d+)*$`, returns the Req. 8.4 fields, redacts everything then cuts `output` to 8000 characters plus `[output truncated]`; broken chain or missing Ledger is stated and labelled unchecked. No argument is used as a path, command or regular expression
    - Create `.kiro/settings/mcp.json` with `mcpServers.toolmark` = `node src/mcp.mjs`, `autoApprove` for the two tools only
    - Tests in `test/loop-mcp.test.mjs`: a real child process over pipes (`initialize`, `tools/list`, both tools, a bad `taskId`, a non-string argument, invalid JSON, an unknown method); a fake token planted in verifier output comes back as `[REDACTED]`; truncation marker; a closed-loop fixture (CONTRADICTED then, after a new verdict, PROVEN); Ledger bytes and the repository file list unchanged after all calls; the registration file content
    - Reuses unchanged: `src/report/*` render functions, `src/redact.mjs`, `src/ledger.mjs`
    - Check: `node --test test/loop-mcp.test.mjs`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 1.3_

  - [ ] 4.2 Write property test for redaction and truncation
    - **Property 7: MCP output never holds a planted secret**
    - **Validates: Requirements 8.4, 8.6**
    - Check: `node --test test/loop-mcp.test.mjs`

- [ ] 5. FR-16: reviewer agent
  - Create `.kiro/agents/toolmark-reviewer.md` as in design "Reviewer agent": front matter `name`, `description`, `tools` (read tools plus `@toolmark/toolmark_report` and `@toolmark/toolmark_verdicts`), `permissions.rules` denying `fs_write` and `shell`, `resources` with `file://.kiro/steering/evidence-policy.md` and `file://.toolmark/report.md`; body in plain sentences: list Open items, explain each verdict and reason, say what could not be verified, never call a claim safe or ready, tell the Owner to run `verify` instead of running it
  - Smoke test in `test/loop-agent.test.mjs` with line-level regular expressions (no YAML library): required keys, no tool name matching `/write|shell|exec|delete|rename|relocate|append/i`, both deny rules, the evidence-policy resource, the duty sentences, no `.env*` name
  - Manual (Owner, after the task): load the agent in the IDE or CLI, run it once on a sample report, try one write, screenshots into `docs/kiro-journal.md` (M3)
  - Check: `node --test test/loop-agent.test.mjs`
  - _Requirements: 9.1, 9.2, 9.3, 9.4_

- [ ] 6. FR-17: `init`
  - [ ] 6.1 Implement `src/init.mjs` and the `init` command
    - `proposeFromTasks`, `proposeDefaultTest`, `buildConfig`, `runInit` as in design "`init`": task block = task line plus lines up to the next task line; T-test only for the exact form `node --test <safe path>`; else T-file for the first backticked file path; other paths listed as skipped with `one verifier per task`; `defaultTest` with empty `coveredTasks` and a printed note; labels `from tasks.md (agent-writable)` and `from package.json (agent-writable)`; `--spec` required when several specs exist; `configTargetProblem` refuses a target inside the repository; an existing target is left unchanged with no prompt; `askApproval`; exclusive create (`wx`); `loadConfig` on the written file. No `child_process`, nothing executed. `commands.mjs` gains `init`; `cli.mjs` routes it
    - Tests in `test/loop-init.test.mjs`: five tasks with one path each give five T-file proposals; none gives zero and a reason; an existing config stays byte-identical; no Approval writes nothing; piped `YES` writes nothing; a `Check:` command that would create a marker file creates none; this repository's `.kiro/specs/toolmark-report/tasks.md` as a fixture gives one T-test proposal per task whose text holds an exact-form `Check:` command (count equals an independent regex count); the written file passes `loadConfig`; after init and `runVerify` with injected Approval on a fixture project, `runReport` states a coverage above zero
    - Check: `node --test test/loop-init.test.mjs`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 1.1_

  - [ ] 6.2 Write property test for proposals
    - **Property 8: Init proposes at most one verifier per task and only from exact forms**
    - **Validates: Requirements 10.3**
    - Check: `node --test test/loop-init.test.mjs`

- [ ] 7. FR-14: Power
  - [ ] 7.1 Implement `scripts/build-power.mjs`
    - Static import closure (`from "./..."`, `from "../..."`) of `src/mcp.mjs`, `src/collector.mjs` and `src/cli.mjs`, plus `src/report/probe-coverage.json`, copied to `power/server/src/` with the same layout after deleting the old copy; sorted list, LF endings, no dependency; exports `closure(entries)` and `build(outDir)`; add `"build-power": "node scripts/build-power.mjs"` to `package.json` scripts and run it once
    - Tests in `test/loop-power.test.mjs`: `closure` lists every local import and the JSON file; `power/server/` equals a fresh build into a temp folder (byte for byte); the copy imports nothing outside `power/server/`
    - Check: `node --test test/loop-power.test.mjs`
    - _Requirements: 11.1, 11.3_

  - [ ] 7.2 Add `power/plugin.json`, `power/mcp.json` and the setup skill
    - `plugin.json` with `$schema`, `name`, `version`, `description`, `author`, `keywords`; `mcp.json` starts `server/src/mcp.mjs` relative to the Power folder; `skills/toolmark-setup/SKILL.md` with three steps each ending in a `You should see` line, as in design "Power": the collect hook JSON with the collector command pointing into `power/server` (written only after the user approves), the config outside the repository or `init`, the wording rules; the reload-window and Agent Hooks panel sentence. If a self-contained start cannot work, write `power/README.md` that says to clone the repository and test that text instead
    - Tests in `test/loop-power.test.mjs`: required `plugin.json` keys non-empty and `keywords` an array; the server starts as `mcp.json` says in a clean temp workspace holding only the Power folder copy (`--root` an empty temp workspace) and answers `tools/list` with the two tools; the skill has three steps, three `You should see` lines, the reload sentence and the wording rules; the embedded hooks equal `.kiro/hooks/toolmark-collect.json` after replacing the command prefix; no `.env*` name
    - Manual (Owner, after the task): import the Power from the folder in a clean workspace, time it with a stopwatch, screenshot into `docs/kiro-journal.md`, check `plugin.json` once against the schema URL (M4, M5)
    - Check: `node --test test/loop-power.test.mjs`
    - _Requirements: 11.1, 11.2, 11.3, 11.4, 11.5_

- [ ] 8. Create the Guard and Gate hook files together
  - Create `.kiro/hooks/toolmark-guard.json` (one `PreToolUse` command hook, `node src/guard.mjs`, no matcher) and `.kiro/hooks/toolmark-gate.json` (one `PreTaskExec` command hook, `node src/gate.mjs`) in this one task, after all code tasks. Existing `toolmark-collect.json` and `probe-record.json` are not touched
  - Add a short note to `docs/guard.md`: reload the window and check the Agent Hooks panel after these files exist; from then on the Guard blocks agent writes to `.kiro/hooks/toolmark-*.json`
  - Tests in `test/loop-hooks.test.mjs`: both files parse; trigger, absence of a matcher on the guard, command text; each hook command starts a real process with a probe payload from `docs/probes/*.events.jsonl` and exits as expected (guard 0 on a `src/` write, gate 0 on an empty ledger); no `.env*` name
  - Check: `node --test test/loop-hooks.test.mjs`
  - _Requirements: 4.1, 6.1_

- [ ] 9. Checkpoint
  - Smoke test in `test/loop-smoke.test.mjs`: `package.json` has no `dependencies` and the same `devDependencies` as before this spec; no `--yes` or `--force` and no environment variable that skips Approval under `src/`; the import-graph walk from `src/guard.mjs`, `src/gate.mjs` and `src/mcp.mjs` reaches no `append.mjs`, `run.mjs`, `tree.mjs` or `node:child_process`; `src/mcp.mjs`, `src/guard.mjs`, `src/gate.mjs` write no file (no `writeFile`, `appendFile`, `mkdir`, `rm`, `rename` calls); every leaf task in this `tasks.md` names a test file that exists; hook, agent, Power and fixture files have no `.env*` name
  - Owner runs `npm test` in the terminal (all tests green), then `node src/cli.mjs verify` and `report`
  - Manual evidence still open (Owner): M1 P10 and P11 notes, M2 one recorded closed-loop run (Gate block with `[~]`, MCP read, fix, `verify` PROVEN, next task starts) in `docs/kiro-journal.md` plus the `mcpSandboxing` result, M3 reviewer agent run, M4 Power import and adoption time, M5 schema check
  - Check: `node --test test/loop-smoke.test.mjs`
  - _Requirements: 1.2, 1.3, 13.1, 13.2, 13.3_
