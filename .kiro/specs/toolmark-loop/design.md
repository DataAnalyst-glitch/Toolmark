# Design Document

## Overview

Toolmark-loop adds seven features to the existing evidence layer without changing any verdict. Two hooks block (Guard, Gate), one server reads (MCP), one command records an owner decision (`allow`), one command proposes a config (`init`), one annotation compares baseline and current runs (FR-21), and one folder packages the result (Power). Pure decision functions sit in small modules; each hook file only reads stdin, calls one pure function and sets an exit code.

Sources: `docs/PRD.md` v1.20, `docs/probes/` (real payloads: PreToolUse `fs_write` with `path`, `execute_pwsh` with `command`; PreTaskExec with an absolute `spec_name` and `task_name` like `1. Create probe file A`), the designs of toolmark-core and toolmark-report, the existing `src/`. Node built-ins only. P10 and P11 fix the Guard tool lists and the FR-21 link kind.

| # | Decision | Section |
|---|---|---|
| 1 | Guard and Gate are pure functions (`classify`, `blockingClaims`) plus a 15-line entry. They import no module that reaches `append.mjs`, `run.mjs` or `child_process`; a test walks the import graph | Hook entries |
| 2 | Baseline run uses `git worktree`, a link to `node_modules`, and removes the link before the worktree so the main `node_modules` is never touched | FR-21 |
| 3 | `testHeld` and `beforeAfter` are additive `finding` fields, set in `cli.mjs` after the verdict inputs are built. `decide()` and `buildInput()` do not see them | FR-21, Owner-held tests |
| 4 | `allow` and the Gate share `blockingClaims`, so what the Gate blocks is exactly what `allow` can release | Gate |
| 5 | The MCP server renders the report in memory and reads the Ledger through a read-only reader. It has no write call and no process call in its import closure | MCP |
| 6 | The Power folder is built by a script from `src/`; a test compares the copy with a fresh build | Power |

## Architecture

Flow: Kiro hooks call `guard.mjs` (PreToolUse) and `gate.mjs` (PreTaskExec); the Owner's `cli.mjs` calls `beforeafter.mjs`, `ownertests.mjs`, `allow.mjs`, `init.mjs`; the agent calls `mcp.mjs`; `scripts/build-power.mjs` writes `power/server/`.

Guard, Gate and MCP never write the Ledger or start a process. Only the Owner's `cli.mjs` appends (`finding`, `verdict`, `owner_allow`), after Approval. `approval.mjs` is the only place that reads `YES`.

## Components and Interfaces

| File | Responsibility | Functions | Req. | Test |
|---|---|---|---|---|
| `src/beforeafter.mjs` | Baseline run in a temp worktree | `mapBeforeAfter(current, baseline)`, `baselineRun(opts)`, `REASONS` | 3 | `test/loop-beforeafter.test.mjs` |
| `src/ownertests.mjs` | Globs and `testHeld` | `compileGlob(g, win)`, `matchesAny(rel, globs, win)`, `literalPrefix(g)`, `testHeld(argv, globs, win)` | 5 | `test/loop-ownertests.test.mjs` |
| `src/hookio.mjs` | stdin JSON, exit helper | `readPayload(fd)`, `finish(code, line)` | 2 | in guard and gate tests |
| `src/guard.mjs` | PreToolUse decision | `classify(payload, ctx)`, `GUARD_TOOLS`, `GUARD_MESSAGE(kind)` | 4 | `test/loop-guard.test.mjs` |
| `src/ledger-read.mjs` | Read-only Ledger and gaps reader | `readLedgerLines(root)`, `readGapsText(root)` | 6, 8 | `test/loop-gate.test.mjs` |
| `src/gate-rule.mjs` | Pure blocking rule | `blockingClaims(entries, specPath, startingTaskId)`, `taskIdOf(taskName)` | 6, 7 | `test/loop-gate.test.mjs` |
| `src/gate.mjs` | PreTaskExec entry | `evaluate(payload, root)` | 6 | `test/loop-gate.test.mjs` |
| `src/approval.mjs` | The one YES reader | `askApproval({stdin, isTTY, write, prompt})` | 1 | `test/loop-allow.test.mjs` |
| `src/allow.mjs` | `allow <claim id>` | `runAllow(opts)` | 7 | `test/loop-allow.test.mjs` |
| `src/mcp.mjs` | Stdio JSON-RPC server | `handleMessage(msg, ctx)`, `toolReport`, `toolVerdicts` | 8 | `test/loop-mcp.test.mjs` |
| `.kiro/agents/toolmark-reviewer.md` | Reviewer agent | none | 9 | `test/loop-agent.test.mjs` |
| `src/init.mjs` | `init` command | `proposeFromTasks(text)`, `proposeDefaultTest(pkgText)`, `buildConfig(p)`, `runInit(opts)` | 10 | `test/loop-init.test.mjs` |
| `scripts/build-power.mjs`, `power/` | Self-contained Power | `closure(entries)`, `build(outDir)` | 11 | `test/loop-power.test.mjs` |
| `.kiro/hooks/toolmark-guard.json`, `toolmark-gate.json` | Hook registration | none | 4.1, 6.1 | `test/loop-hooks.test.mjs` |
| `src/report/*` (changes) | New rows and open-item suffix | see Report additions | 12 | `test/loop-report.test.mjs` |

Changes to existing files: `config.mjs` adds `ownerTests` validation and `configTargetProblem(root, file)`. `commands.mjs` adds `allow` and `init`. `cli.mjs` calls `beforeafter`, `ownertests`, `allow`, `init`, and its local `confirm` is replaced by `askApproval` with the same prompt text (existing CLI tests prove the behavior is unchanged). `report/` changes are listed under Report additions.

## Hook entries (Guard and Gate)

`hookio.readPayload()` reads stdin with `fs.readFileSync(0, "utf8")`, parses JSON and returns `{ok, payload}` or `{ok:false, cause}`. `finish(code, line)` writes `line + "\n"` to stderr (when given), sets `process.exitCode = code` and returns; no `process.exit`, so stderr flushes. On `{ok:false}` both hooks print `Toolmark guard: payload not usable (<cause>); not blocking.` (or `gate`) and exit 0 (Req. 2.1). Any thrown error is caught the same way. Nothing is written to stdout.

Start-up cost: the Guard loads `node:fs`, `node:path`, `node:os`, `config.mjs` (only for write and shell tools) and `ownertests.mjs`. The Gate loads `ledger.mjs`, `ledger-read.mjs`, `gate-rule.mjs`. Timing test: `spawnSync("node", [entry], {input})` 20 times, median of wall time under 200 ms.

Import-graph test (Req. 1.3): a helper walks `from "..."` statements of `guard.mjs`, `gate.mjs`, `mcp.mjs` and every local module reached, and fails if any file is `append.mjs`, `run.mjs`, `tree.mjs` or imports `node:child_process`. Checked Nov 30: the report render closure, `ledger`, `config`, `redact` and `tasks` are clean.

## Guard (FR-8)

`GUARD_TOOLS = { write: [{name, keys}], shell: [{name, keys}] }`. Initial content: write `fs_write` (`path`), `fs_append` (`path`), `str_replace` (`path`), `delete_file` (`targetFile`), `semantic_rename` (`path`), `smart_relocate` (`sourcePath`, `destinationPath`); shell `execute_pwsh` (`command`). The guard task edits the list to match the P10 note (CLI tool names, sub-agent names). Only the declared keys are read, so a `text` field that mentions `.toolmark/` never blocks. A test asserts that every name in the P10 note's tool list is in `GUARD_TOOLS`.

`classify(payload, ctx)` returns `null` or a kind. `ctx = {root, win, ownerTests, configDir}`; `root` is `process.cwd()`, `configDir = dirname(defaultConfigPath(root))`.

File tools: for each declared key with a string value, `abs = resolve(payload.cwd ?? root, value)`, then `norm(abs)` = `\` to `/`, lower-case when `win`. First match wins, in this order: inside `configDir` gives `the verifier config`; inside `root/.toolmark` gives `the ledger`; directly inside `root/.kiro/hooks` with a file name matching `^toolmark-.*\.json$` gives `a Toolmark hook file`; `rel = relative(root, abs)` (not starting with `..`) matching any Owner_Tests glob gives `an owner-held test`. Symlinks are not resolved (best effort, stated in `docs/guard.md`).

Shell tool: `text = command.replace(/\\/g, "/").toLowerCase()`. Checks in order: `/(^|[^\w.-])\.toolmark\/configs(?![\w-])/` or the lower-cased `configDir` string gives `the verifier config`; `/(^|[^\w.-])\.toolmark(?![\w-])/` gives `the ledger` (so `.toolmark-probe` does not match); `/\.kiro\/hooks\/toolmark-/` gives `a Toolmark hook file`; each Owner_Tests glob's `literalPrefix` (skipped when empty) as a substring gives `an owner-held test`; `/cli\.mjs["']?\s+["']?(verify|allow)(?![\w-])/` gives `an owner command` (`ledger-verify` has `-` before `verify`, so it does not match).

Config for Owner_Tests: `loadConfig(defaultConfigPath(root), {root})`; on `ok:false` use `[]` and print `Toolmark guard: verifier config not usable; owner-held tests not protected.` on stderr with exit 0. The Guard reads only the default path (the hook has no `--config`); `docs/guard.md` says so. Message and exit codes follow Req. 4.5; a blocked call prints `GUARD_MESSAGE(kind)` and exits 2.

## Owner-held tests (FR-8, v1.20)

`compileGlob(g, win)`: escape regex characters, replace `**` with `.*` and `*` with `[^/]*`, anchor, flag `i` when `win`. `config.mjs` validation adds: `ownerTests` is an array of non-empty strings, none starting with `/` or `\`, none matching `^[A-Za-z]:`, none with a `..` segment; error text names `ownerTests[i]`.

`testHeld(argv, globs, win)`: args = `argv.slice(1)` not starting with `-`, `\` read as `/`, leading `./` removed. No args gives `agent-writable`. A file arg is covered when `matchesAny`. A directory arg (ends with `/`) is covered when some glob has exactly one wildcard run, `**`, at its end and the arg starts with the literal prefix before it. All args covered gives `owner-held`, else `agent-writable`. `cli.mjs` computes it for T-test findings only and spreads `{testHeld}` into the `finding` next to `testsChanged`.

## FR-21: baseline run

`baselineRun({root, sha, argv, passExitCode, timeoutMs, testsChanged, inject})` returns `{beforeAfter, beforeAfterReason?}`; it never throws.

1. `tmp = mkdtempSync(join(tmpdir(), "toolmark-ba-"))`, `wt = join(tmp, "wt")`.
2. `git worktree add --detach <wt> <sha>` with `spawnSync` and an argv array, cwd `root`. Failure gives `not_run`, `worktree_failed`.
3. Copy: for each `{status, path}` in `testsChanged` (when an array) with `status !== "D"`, `src = safePath(root, path)`, `dst = safePath(wt, path)`, both non-null and `src` a regular file; `mkdirSync(dirname(dst), {recursive:true})`, `copyFileSync`. Error gives `copy_failed`.
4. Link: when `root/node_modules` exists, `symlinkSync(join(root,"node_modules"), join(wt,"node_modules"), win ? "junction" : "dir")`. The kind is changed to what P11 shows works. Error gives `link_failed`.
5. Run: `runTest({argv, passExitCode}, {cwd: wt, timeoutMs})`. `failed` gives `fail_to_pass` (the caller only calls this after a current `passed`), `passed` gives `pass_to_pass`. `could_not_run` gives `timeout` when the output contains `timed out`, else `run_failed`.
6. `finally`: remove the link entry itself (`unlinkSync`, falling back to `rmdirSync`; neither follows the link), then `git worktree remove --force <wt>`, then `rmSync(tmp, {recursive:true, force:true})`, then `git worktree prune`. Each step is wrapped so one failure does not skip the next. A test plants a sentinel file in the main `node_modules` and asserts it exists afterwards.

`cli.mjs` calls a small wrapper for each T-test verifier: current result not `passed` gives `current_not_passed`; `!isAllowed` gives `argv_not_allowed`; no `baselineSha` gives `no_baseline_sha`; otherwise `baselineRun`, cached by `JSON.stringify([argv, sha, passExitCode])`. `mapBeforeAfter(current, baseline)` is the pure truth table: (`passed`, `failed`) gives `fail_to_pass`; (`passed`, `passed`) gives `pass_to_pass`; anything else gives `null` (not run). `preview()` prints, for each T-test plan with a baseline SHA, `  baseline run: same command in a temporary worktree of <sha7>, outside the repository`. T-file findings, claims without a verifier, and `run_refused` get no field. The spread order puts the new fields after the existing ones; the Verdict code path is untouched.

If FR-21 is unfinished at four hours, it ships partial and is labelled so (PRD).

## Gate (FR-22) and allow

`blockingClaims(entries, specPath, startingTaskId)` is pure over parsed entries (with `seq`). Build `claims` (type `claim`, filtered by `specPath` unless it is `null`), `latestVerdict(claimId)` (the verdict entry with the highest `seq`), and `allowed` (the `claimId` of every `owner_allow`). A claim `c` blocks when `latestVerdict(c).verdict === "CONTRADICTED"`, `c.claimId` is not in `allowed`, `c.taskId !== startingTaskId`, and no claim `d` with the same `specPath` and `taskId` and `d.seq > c.seq` has a verdict whose value is not CONTRADICTED. Result sorted by `c.seq`. `taskIdOf(name)` is `/^(\d+(?:\.\d+)*)(?:\.|\s|$)/` on `task_name`, else `null`; `null` never equals a `taskId`.

`gate.evaluate(payload, root)`: `spec_name` string required; `rel = relative(root, resolve(spec_name))` with `/`; `lines = readLedgerLines(root)`: empty with no file gives `ledger not found`; `verifyChain(lines)` not intact gives `chain broken at seq N`; a line that does not parse gives `unparseable ledger line`. Each cause returns `{code: 0, line: "Toolmark gate: <cause>; not blocking."}`. Otherwise `blockingClaims` non-empty gives `{code: 2, line}` with the Req. 6.3 text for the first element, `<E>` = `evidence[0]` of its verdict when `evidence` is a non-empty array, else `none`.

`ledger-read.mjs` is a 12-line read-only reader (`readFileSync`, split on `\n`, drop empty lines; `ENOENT` gives `[]`). It exists so the hooks and the server never import `append.mjs`.

`allow.mjs`: `runAllow({root, claimId, stdin, isTTY, write})` reads the Ledger, refuses on a broken chain, takes `blockingClaims(entries, null, null)`; the id must be in the result (this is slightly stricter than "Current_Claim": a superseded CONTRADICTED claim with no later non-CONTRADICTED verdict is still blockable, so it is releasable). It prints claim, reason and evidence id, calls `askApproval`, then `appendEntry(root, "owner_allow", {claimId, taskId, specPath, evidenceId})` and prints the sequence number. Any refusal appends nothing and returns 1.

`approval.mjs`: `askApproval({stdin, isTTY, write, prompt})` returns `false` when `!isTTY`; otherwise writes the prompt, reads one line with `readline`, and returns `line.trim() === "YES"`. Closed input gives `false`. `cli.mjs`, `allow.mjs` and `init.mjs` use it; no other file reads a line.

## MCP server (FR-13)

`mcp.mjs` reads stdin lines with `readline`, parses each as JSON-RPC 2.0, writes one JSON line per response to stdout. Root: `--root`, else `TOOLMARK_ROOT`, else `process.cwd()`. Messages without `id` (notifications) get no reply. Methods: `initialize` returns the client's `protocolVersion` when it is a string, `capabilities: {tools: {}}` and `serverInfo: {name: "toolmark", version}`; `ping` returns `{}`; `tools/list` returns two definitions with `inputSchema` (`additionalProperties: false`; `taskId` has `pattern`); `tools/call` runs the named tool; other methods return error `-32601`; invalid JSON returns `-32700` with `id: null`. Nothing else is written to stdout; errors go to stderr.

`toolmark_report`: `lines = readLedgerLines(root)`; no file gives text `No Toolmark ledger found at .toolmark/ledger.jsonl. Ask the owner to run the collector and verify.`; otherwise `renderMarkdown(buildModel(lines, loadCoverageData(), parseGaps(readGapsText(root))))`, redacted. A broken chain is labelled by the existing report (`afterBreakLabel`). No file is written.

`toolmark_verdicts({taskId, specPath?})`: validates `taskId` against `^\d+(\.\d+)*$` and both arguments as strings; otherwise `{isError: true, content: [text]}` and no read. It parses entries, runs `verifyChain`, and returns JSON text `{chain: "intact"|"broken at seq N"|"no ledger", claims: [...]}` (at most the 20 newest claims). Each claim: `claimId`, `specPath`, `verdict`, `reasonCode`, `reasonText`, `evidenceIds`. When the verdict is CONTRADICTED and a `finding` with a listed `evidenceId` exists: `evidenceId`, `argv`, `resource`, `exitCode`, `output`. The whole object is passed through `redact()`, then `output` is cut to 8000 characters plus `[output truncated]`. When the chain is broken the text starts with `Chain check failed; values below are unchecked.`. `specPath` is only compared with `claim.specPath`; no argument reaches a file path, a command or a regular expression.

Registration: `.kiro/settings/mcp.json` with `mcpServers.toolmark = {command: "node", args: ["src/mcp.mjs"], autoApprove: ["toolmark_report", "toolmark_verdicts"], disabled: false}`. The `mcpSandboxing` behavior is a manual probe note (M2).

## Reviewer agent (FR-16)

`.kiro/agents/toolmark-reviewer.md`: front matter `name: toolmark-reviewer`, `description`, `tools` (`read_file`, `list_directory`, `grep_search`, `file_search`, `@toolmark/toolmark_report`, `@toolmark/toolmark_verdicts`), `permissions.rules` with two entries (`capability: fs_write`, `match: "*"`, `effect: deny` and the same for `shell`), `resources` (`file://.kiro/steering/evidence-policy.md`, `file://.toolmark/report.md`). The body lists the duties of Req. 9.3 in plain sentences. The exact tool names are confirmed by loading the agent (M3); a mismatch is a one-line edit. The smoke test uses line-level regular expressions on the front matter (no YAML library): required keys present, no tool name matching `/write|shell|exec|delete|rename|relocate|append/i`, both deny rules, the evidence-policy resource, and the duty sentences.

## `init` (FR-17)

`proposeFromTasks(text)`: `parseTasks(text)` gives tasks with `line`; the block of a task runs from its `line` to the line before the next task's `line`. For each block: all backtick spans (`/`([^`\n]+)`/g`); T-test when a span matches `/^node --test (\S+)$/`, the path does not start with `-` and `safePath(root, path)` is non-null (first match wins); otherwise the first span that is a file path gives T-file: no whitespace, none of `*?<>|":`, `./` stripped, last segment matches `/\.[A-Za-z0-9]{1,5}$/`, `safePath` non-null. Further path spans of that task go to `skipped` with `one verifier per task`. Returns `{tests, files, skipped}`; no command text is executed or parsed beyond the regular expression.

`proposeDefaultTest(pkgText)`: JSON parse in `try`; `scripts.test` equal to `node --test` or `node --test <path>` (path passes `safePath`) gives `{argv}`, else `null` with a reason.

`buildConfig(p)`: `{version: 1, timeoutSeconds: 120, allowlist: <unique argvs of tests plus default>, defaultTest?: {argv, passExitCode: 0, coveredTasks: []}, tasks: {id: {type: "T-test", argv, passExitCode: 0} | {type: "T-file", path}}}`. Duplicate task ids keep the first.

`runInit({root, spec, configPath, stdin, isTTY, write})`: pick the spec (single spec, or `--spec` matching `^[A-Za-z0-9._-]+$`, else list and return 1); read `tasks.md` and `package.json`; print each proposal with its label and the skipped list; zero proposals prints `0 proposals: <reason>` and returns 0 with no write; target = `configPath ?? defaultConfigPath(root)`; `configTargetProblem(root, target)` non-null returns 1; `existsSync(target)` prints `config exists; left unchanged` and returns 1 before any prompt; else `askApproval`; on approval `mkdirSync(dirname)` and `writeFileSync(target, json, {flag: "wx"})` (`EEXIST` is treated as "exists"); finally `loadConfig(target, {root})` is run and its result printed. Output avoids the report's forbidden words. `init.mjs` imports no `child_process`.

## Power (FR-14)

`scripts/build-power.mjs` computes the static import closure (`from "./..."` and `"../..."` statements) of `src/mcp.mjs`, `src/collector.mjs` and `src/cli.mjs`, adds `src/report/probe-coverage.json`, and copies the files to `power/server/src/` with the same relative layout, after deleting the old copy. Sorted file list, LF endings, no dependency. The collector and the owner commands are included because a clean workspace needs a collect hook and `verify` too (Requirement 11 criterion 1 says so).

`power/plugin.json`: `$schema`, `name: "toolmark"`, `version`, `description`, `author`, `keywords`. `power/mcp.json`: command `node`, args `["server/src/mcp.mjs"]`, relative to the Power folder (M4 confirms how Kiro resolves it; the test starts it with the copied Power folder as working directory and `--root` set to an empty temporary workspace, then expects `tools/list`). `power/skills/toolmark-setup/SKILL.md`: three steps, each ending with a `You should see` line; step 1 embeds the hook JSON with the collector command `node <server-dir>/src/collector.mjs`, tells the agent to ask the user to approve before writing and to replace `<server-dir>` with the folder that holds `power/server`; step 2 points to the config outside the repository or `node <server-dir>/src/cli.mjs init`; step 3 holds the wording rules. It tells the user to reload the window and check the Agent Hooks panel. The test compares the embedded hooks with `.kiro/hooks/toolmark-collect.json` after replacing the command prefix. If the self-contained start fails in the test and cannot be repaired, the Power ships `power/README.md` saying to clone the repository, and the test checks that text instead (Req. 11.3).

## Report additions (Requirement 12)

- `text.mjs` adds Fixed_Text: `rowBeforeAfter` ("Before and after"), `rowTestHeld` ("Test held by"), `baFailPass` ("fails at baseline, passes now"), `baPassPass` ("passes at baseline and now"), `baNotRun(reason)` ("not run: <reason text>"), `notApplicable`, `heldOwner` ("checked by an owner-held test (the agent cannot edit it)"), `heldAgent` ("checked by an agent-writable test"), `openItemAllowed` ("allowed by the owner for the gate; the verdict is unchanged"), and one text per reason code. The existing wording check rejects the whole word `pass` (a hyphen is a boundary), so the labels avoid `fail-to-pass`.
- `model.mjs`: `buildCase` adds `beforeAfter` and `testHeld` from the linked finding (`{kind: "na"}` when absent; unknown values are shown as Ledger values with `v()`). `summary.mjs`: each Open_Item gets `allowed` from an `owner_allow` entry for its claim id. `linkEntriesForClaim` already links `owner_allow` by `claimId`, so the Evidence_Trail shows it with sequence number and time; the trail's type column shows the Ledger type text.
- `facts.mjs`: `FACTS` gains `beforeAfter` and `testHeld`; `MD_LAYOUT.caseRows` gains the two rows; `openItemSegs` appends `openItemAllowed` when `item.allowed`. `markdown.mjs` and `html.mjs` render the rows next to `testsChanged` with the same helpers (`kv`, `fvs`). The parity test (existing) covers both files.
- The PR line, counts, verdicts and Open item totals are computed before and without these fields.

## Correctness Properties

Tests use `fast-check` with `node:test`, 100 runs or more, tagged `Feature: toolmark-loop, Property N`.

### Property 1: Glob matching is closed and local
For any relative path `p` under directory `d`, `d/**` matches `p`; `*` never matches across `/`; a glob with no wildcard matches only itself (case-insensitively when `win`). **Validates: 5.1, 5.3**

### Property 2: Guard never blocks unprotected paths
For any generated relative path under `src/` or `test/` that contains none of the protected names, `classify` returns `null` for every write tool, and for any tool name outside `GUARD_TOOLS`. **Validates: 4.4**

### Property 3: Guard blocks every spelling of a protected path
For any protected path rendered with any mix of `/` and `\`, `.` and `..` segments and letter case (Windows mode), `classify` returns its kind. **Validates: 4.2, 4.7**

### Property 4: Blocking rule equals an independent oracle
For any generated ledger, `blockingClaims` equals a naive oracle written from Requirement 6; the starting task id never appears; the result is sorted by claim sequence. **Validates: 6.3, 6.4**

### Property 5: Test-held label is total and monotone
For any argv and glob list, `testHeld` returns one of two values; adding a glob never turns `owner-held` into `agent-writable`; an argv with no path argument is `agent-writable`. **Validates: 5.3**

### Property 6: Baseline mapping is a truth table
For any pair of results, `mapBeforeAfter` returns `fail_to_pass` only for (`passed`, `failed`), `pass_to_pass` only for (`passed`, `passed`), and `null` otherwise. **Validates: 3.4**

### Property 7: MCP output never holds a planted secret
For any verifier output with a planted fake token at any position, the `toolmark_verdicts` text does not contain it and `output` stays within 8000 characters plus the marker. **Validates: 8.4, 8.6**

### Property 8: Init proposes at most one verifier per task and only from exact forms
For any task text, `proposeFromTasks` gives at most one proposal per task; a T-test argv is always `["node", "--test", p]` with `p` safe; no other command form is proposed. **Validates: 10.3**

## Error Handling

Hooks: bad stdin, a bad Guard config, or a missing, unparseable or broken Ledger gives a stderr cause and exit 0. llow and init append or write nothing on any refusal and return 1. A failed worktree, copy, link or run gives 
ot_run with a reason code and the cleanup still runs. The MCP server returns an isError result for bad arguments and labels a missing or broken Ledger as unchecked.

## Testing Strategy

PBT covers the pure functions above. Example and integration tests cover the rest:
- Hooks: payloads from `docs/probes/*.events.jsonl` via `test/helpers/probe-payload.mjs` (one `fs_write`, one `execute_pwsh`, one `PreTaskExec` `data` object), changing only `cwd`, `tool_input` or `spec_name`. Real process starts check exit codes, empty stdout and the 20-start median.
- Fixture Ledgers are built with `appendEntry` in a temporary directory. Git fixtures use `os.tmpdir()` repositories with a configured user.
- FR-21: a temp repo with a baseline commit, a new function and a new test (`fail_to_pass`), an always-passing test (`pass_to_pass`), an injected failure after the link step (cleanup: `git worktree list` has one line, temp dir gone, fingerprint equal, sentinel in `node_modules` intact).
- MCP: a real child process over pipes; Ledger bytes and a directory listing before and after.
- Init: five-path fixture, no-path fixture, existing config bytes, marker-file `Check:` line, this repository's `toolmark-report/tasks.md` (count equals an independent regex count), and `runVerify` with injected `stdin` and `isTTY: true` followed by `runReport` coverage above zero.
- Smoke: no new dependencies, no `--yes` or `--force` under `src/`, hook files parse, no `.env*` names, the import-graph walk. All tests run locally.

## Decisions for the Owner to confirm

1. **Power contents.** `power/server/` holds the closure of `mcp.mjs`, `collector.mjs` and `cli.mjs` (near the whole `src/`), because a clean workspace also needs the collect hook and `verify`; the collect hook command in the skill points into that copy. This goes beyond "files the MCP server needs".
2. **Report wording.** The existing wording test rejects the whole word `pass`, so the report says "fails at baseline, passes now" instead of "fail-to-pass". Requirement 12 was edited to match.
3. **Gate and allow.** `allow` releases exactly the Blocking_Claims, not only Current_Claims.
4. **Guard config path.** The Guard reads only the default config path; an Owner who uses `--config` elsewhere gets no `ownerTests` protection and the Guard says so.
5. **Tool lists.** `GUARD_TOOLS` starts from the tool names observed or exposed to Kiro and is corrected from the P10 note; any tool name P10 shows that is not listed is a defect to fix before the Guard task is ticked.
6. **MCP root.** `--root` and `TOOLMARK_ROOT` are start-up options so the Power copy can serve a workspace other than its own folder.
