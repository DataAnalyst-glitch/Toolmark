# Requirements Document

## Introduction

Toolmark-loop adds the owner-side features that close the loop: fail-before/pass-after (FR-21), the hook guard with owner-held tests (FR-8), the evidence gate (FR-22), the read-only MCP server (FR-13), the reviewer agent (FR-16), `init` (FR-17) and the Power (FR-14). The loop: Kiro ticks, the owner's `verify` gives CONTRADICTED, the gate blocks the next task, Kiro reads the evidence through MCP and fixes, the owner's `verify` gives PROVEN. The agent never certifies itself.

Sources: `docs/PRD.md` v1.20, `docs/probes/`, the designs of `toolmark-core` and `toolmark-report`, `.kiro/steering/*.md`. Out of scope: anything not listed, FR-15, FR-20, new dependencies. Existing modules keep their behavior except `src/config.mjs` (Req. 5), `src/commands.mjs` (7, 10), `src/cli.mjs` (3, 5, 7, 10) and `src/report/` (12). Existing tests pass unchanged, except tests that list `COMMANDS` or the fact set, which grow by the entries named here.

## Glossary

- **Approval**: the Owner types `YES` (capital letters) at a prompt on a terminal. Piped or closed stdin is never Approval. No flag gives Approval.
- **Hook_Payload**: the JSON on a hook's stdin. Tests build it from a `data` object in `docs/probes/*.events.jsonl` (PreToolUse: `cwd`, `tool_name`, `tool_input`; PreTaskExec: `cwd`, `spec_name` (absolute path of `tasks.md`), `task_name`) and change only `cwd`, `tool_input` or `spec_name`.
- **Protected_Path**: a path under `.toolmark/`, a path in the folder of `defaultConfigPath(root)`, a path matching `.kiro/hooks/toolmark-*.json`, or a path matching an Owner_Tests glob.
- **Owner_Tests**: the optional `ownerTests` array of the Verifier_Config: repo-relative globs. `*` matches any characters except `/`, `**` any characters including `/`, the rest is literal; case-insensitive on Windows.
- **Blocking_Claim**: a Claim whose latest verdict is CONTRADICTED, with no `owner_allow` entry, and with no later Claim of the same `specPath` and `taskId` that has a verdict other than CONTRADICTED.
- **Guard** (`src/guard.mjs`), **Gate** (`src/gate.mjs`), **MCP_Server** (`src/mcp.mjs`). Other terms (Claim, Verdict, Ledger, Verifier_Config, Current_Claim, Evidence_Trail, Open item, Fixed_Text) are as in toolmark-core and toolmark-report.

## Assumptions from owner probes

The Owner runs P10 and P11 before design (scratch workspace, notes in `docs/probes/`). Each feature assumes only the lines below. If a probe shows otherwise, design records the change and the Owner decides.

- **A1 (P10: Guard)**: on the tested surface a `PreToolUse` hook that exits 2 stops an `fs_write` and a shell call, and its stderr reaches the agent. P10 covers IDE and CLI, the main agent and a spec sub-agent, and lists every tool name that writes a file or runs a shell with the `tool_input` key for the path or command. The Guard's tool lists are exactly those names. Seen so far: `fs_write` (`path`) and `execute_pwsh` (`command`).
- **A2 (cell 6: Gate)**: a `PreTaskExec` exit 2 stops the task before the sub-agent starts; the task stays `[~]`.
- **A3 (P11: FR-21)**: on the Owner's Windows PC, `git worktree add --detach <dir> <sha>` outside the repository works, a link to `node_modules` needs no administrator rights, `node --test` runs there, and the worktree can be removed.
- **A4 (FR-13)**: the server runs as a stdio child of Kiro. Its behavior under `mcpSandboxing` is recorded, not assumed.

## Requirements

### Requirement 1: Approval and no self-certification

**User Story:** As the Owner, I want every decision that changes what Toolmark trusts to need my typed approval, so that no agent certifies its own work.

#### Acceptance Criteria

1. THE `verify`, `allow` and `init` commands SHALL accept only Approval. WHEN stdin is not a terminal, THE command SHALL refuse, even if the input is `YES`.
2. THE files under `src/` SHALL contain no `--yes` or `--force` option and no environment variable that skips Approval.
3. THE Guard, Gate and MCP_Server SHALL not import `src/run.mjs`, `src/append.mjs` or `node:child_process`, directly or through any local module they import. THE MCP_Server, the reviewer agent and the Power skill SHALL not start `verify`, `allow` or `init`.

### Requirement 2: Hook process rules (Guard and Gate)

**User Story:** As the Owner, I want the blocking hooks to be predictable and fast, so that they stop only what they must.

#### Acceptance Criteria

1. WHEN stdin is empty, is not JSON or lacks a needed field, THE hook SHALL exit 0 and write one stderr line that names the cause.
2. WHEN a hook exits 0 it SHALL write nothing to stdout. WHEN it exits 2 its stderr line SHALL be addressed to the Owner, give no instruction to the agent and hold no secret value.
3. A hook SHALL write no file and run no process.
4. THE median wall time of 20 real process starts of each hook (`node src/guard.mjs`, `node src/gate.mjs`), each with a real Hook_Payload, SHALL be under 200 ms.

### Requirement 3: Fail-before/pass-after (FR-21)

**User Story:** As the Owner, I want to see whether a passing test failed before the change, so that a test that always passes is visible.

#### Acceptance Criteria

1. WHEN Approval is given and a T-test claim's owner-side run is `passed`, THE `verify` command SHALL also run the same allowlisted argv, with the same timeout and `shell: false`, in a temporary git worktree of the Claim's baseline SHA under `os.tmpdir()`.
2. THE Dry_Run_Preview SHALL list that baseline run, so one Approval covers both runs.
3. THE worktree SHALL hold the current version of every non-deleted file in the claim's `testsChanged` list, and a link to the main tree's `node_modules` when it exists.
4. THE `finding` entry SHALL carry `beforeAfter`: `fail_to_pass` (baseline `failed`, current `passed`), `pass_to_pass` (both `passed`) or `not_run`. WHEN `not_run`, it SHALL also carry `beforeAfterReason`, a fixed string naming the cause (worktree, link, copy, timeout, argv not allowed, current run did not pass, no baseline SHA).
5. THE field SHALL be absent for T-file claims and claims without a verifier.
6. THE Verdict of every Claim SHALL be identical with and without the baseline run. `decide()` and `buildInput()` SHALL not receive the field.
7. WHEN the baseline run ends, fails, times out or throws, THE `verify` command SHALL remove the worktree and run `git worktree prune`. AFTER `verify`, `git worktree list` SHALL show only the main tree, the temporary directory SHALL not exist, and the tree fingerprint SHALL equal its value before the run.
8. Fixture tests SHALL show `fail_to_pass` (new function, new test), `pass_to_pass` (test that always passes), and `not_run` with a reason for a forced worktree failure that leaves no worktree.

### Requirement 4: Hook guard (FR-8)

**User Story:** As the Owner, I want agent writes to the evidence blocked, so that the Ledger and the Verifier_Config stay in my hands.

#### Acceptance Criteria

1. THE file `.kiro/hooks/toolmark-guard.json` SHALL register one `PreToolUse` command hook, `node src/guard.mjs`, with no matcher. It is created in the hook-registration task (Requirement 6 criterion 1), after all code tasks.
2. WHEN `tool_name` is a file-write tool from P10 and the path in `tool_input`, resolved against `cwd` and normalized (separators, `.` and `..`, Windows case), is a Protected_Path, THE Guard SHALL exit 2.
3. WHEN `tool_name` is a shell tool from P10 and the command text (with `\` read as `/`, case ignored) names a Protected_Path (for a glob, its literal prefix) or has `cli.mjs` followed by whitespace and `verify` or `allow`, THE Guard SHALL exit 2.
4. THE Guard SHALL exit 0 for writes to `src/` and `test/` outside Protected_Paths, for read tools and for every other tool, and SHALL exit 2 for no other reason.
5. THE exit-2 stderr line SHALL be `Toolmark guard: a write to <kind> was blocked. The Owner holds this path; make this change in a terminal.` with `<kind>` one of `the ledger`, `the verifier config`, `a Toolmark hook file`, `an owner-held test`, `an owner command`.
6. WHEN the Verifier_Config is missing or invalid, THE Guard SHALL use an empty Owner_Tests list, protect the other paths, and say so on stderr with exit 0.
7. Tests SHALL show a blocked file write per Protected_Path kind, a blocked shell command per criterion 3 form, allowed writes to `src/` and `test/`, and a path with `..`, mixed separators and different case.
8. THE Guard documentation SHALL state that the shell match is text-only and best effort and a determined command can pass it, which is why the Ledger is hash-chained.

### Requirement 5: Owner-held tests (FR-8, v1.20)

**User Story:** As the Owner, I want tests the agent cannot edit, so that PROVEN can rest on a test the agent did not write.

#### Acceptance Criteria

1. THE `loadConfig` function SHALL accept an optional `ownerTests` array of non-empty repo-relative strings (no leading `/` or `\`, no drive, no `..` segment) and SHALL return an error that names the field for any other value. A config without it behaves as before.
2. THE Guard SHALL treat each glob as a Protected_Path of kind `an owner-held test`.
3. THE T-test `finding` SHALL carry `testHeld`: `owner-held` WHEN argv has at least one path argument (an element after the program not starting with `-`) and every one is covered by a glob (a directory ending in `/` is covered only by a glob such as `dir/**`), else `agent-writable`. THE field SHALL be absent for T-file claims and claims without a verifier.
4. THE Verdict SHALL be identical for any `testHeld` value. `decide()` and `buildInput()` SHALL not receive it.
5. Tests SHALL cover no `ownerTests`, one covered file, a mix, a directory argument, and an invalid value.

### Requirement 6: Evidence gate (FR-22)

**User Story:** As the Owner, I want the next task blocked while a claim is contradicted, so that Kiro does not build on work my test rejected.

#### Acceptance Criteria

1. THE hook-registration task, after all code tasks and before the checkpoint, SHALL create `.kiro/hooks/toolmark-guard.json` and `.kiro/hooks/toolmark-gate.json` together. The gate file SHALL register one `PreTaskExec` command hook, `node src/gate.mjs`.
2. THE Gate SHALL read the Ledger, check it with `verifyChain`, and consider only Claims whose `specPath` equals `spec_name` made relative to the repository root. THE starting task id SHALL be the leading `^\d+(\.\d+)*` of `task_name` (`1.2 text` or `1.2. text`); WHEN `task_name` has none, no task is exempt.
3. WHEN a Blocking_Claim exists, THE Gate SHALL exit 2 and write one stderr line for the one with the lowest sequence number: `Toolmark: task <N> claim <C> is CONTRADICTED (evidence <E>). Owner: fix it and run verify, or run allow. The blocked task stays [~] (in progress).`, plus ` (<K> more)` when K others exist. `<E>` is the first evidence id, or `none`.
4. THE Gate SHALL ignore a Blocking_Claim whose `taskId` equals the starting task id, so that task can start again to be fixed and ticked again; every other task start stays blocked. THE Gate SHALL not exit 2 for UNKNOWN, NOT_PROVEN, a Claim without a verdict, a Claim in another spec, or a Claim with a later non-CONTRADICTED verdict or an `owner_allow`.
5. WHEN the Ledger is missing, has an unparseable line or a broken chain, THE Gate SHALL exit 0 and write one stderr line that names the cause and says it is not blocking.
6. Tests SHALL use fixture Ledgers for each case above, including a later claim with no verdict (still blocks), the same task id starting (passes), a different task id (blocks) and an unparseable `task_name` (blocks).

### Requirement 7: Allow command (FR-22)

**User Story:** As the Owner, I want to release one blocked claim by hand, so that I stay in charge.

#### Acceptance Criteria

1. THE command `allow <claim id>` SHALL be in `COMMANDS`.
2. WHEN the id names a Current_Claim whose latest verdict is CONTRADICTED, THE command SHALL print the claim, reason and evidence id and ask for Approval. WHEN Approval is given, it SHALL append one `owner_allow` entry `{claimId, taskId, specPath, evidenceId}`.
3. WHEN Approval is missing, the id is unknown, or the latest verdict is not CONTRADICTED, THE command SHALL append nothing, exit 1 and say why.
4. THE entry SHALL not change any Verdict. Tests: piped `YES` refused; injected terminal `YES` appends one entry; unknown id appends nothing; the chain stays intact.

### Requirement 8: Read-only MCP server (FR-13)

**User Story:** As the Agent, I want to read why a claim is contradicted so that I can fix it; as the Owner, I want the server unable to change anything.

#### Acceptance Criteria

1. THE MCP_Server SHALL speak newline-delimited JSON-RPC 2.0 over stdio with no dependency and answer `initialize`, `ping`, `tools/list`, `tools/call`. Its repository root is `--root <dir>`, else `TOOLMARK_ROOT`, else the working directory; this is startup configuration, not a tool argument.
2. `tools/list` SHALL return exactly `toolmark_report` (no arguments) and `toolmark_verdicts` (required string `taskId`, optional string `specPath`).
3. `toolmark_report` SHALL return the Markdown report rendered in memory from the current Ledger and write no file.
4. `toolmark_verdicts` SHALL return per matching Claim: claim id, spec path, verdict, reason code, reason text, evidence ids. For CONTRADICTED it SHALL also return command, exit code, evidence id and the verifier output, cut to 8000 characters with the marker `[output truncated]`.
5. WHEN `taskId` does not match `^\d+(\.\d+)*$` or an argument is not a string, THE tool SHALL return an error result and read nothing. No argument SHALL be used as a path or command.
6. EVERY returned string SHALL pass through `redact()`. A fake token in verifier output SHALL come back as `[REDACTED]`.
7. AFTER any calls, valid or not, THE Ledger bytes and the repository file list SHALL be unchanged.
8. WHEN the Ledger is missing or its chain is broken, THE result SHALL say so and label what it returns as unchecked.
9. THE file `.kiro/settings/mcp.json` SHALL register `toolmark` as `node src/mcp.mjs`, with `autoApprove` for these two tools only.
10. Tests SHALL include a round trip with a real child process and a closed-loop fixture (CONTRADICTED, then PROVEN after a new verdict).

### Requirement 9: Reviewer agent (FR-16)

**User Story:** As the Owner, I want a read-only agent that explains the report, so that a reviewer gets the Open items without running anything.

#### Acceptance Criteria

1. THE file `.kiro/agents/toolmark-reviewer.md` SHALL be Markdown with front matter `name`, `description`, `tools`, `permissions.rules` (capability, match, effect) and `resources`, as in the Kiro docs "Creating custom agents" (read Nov 24, 2026).
2. THE `tools` SHALL be read tools plus the two MCP tools, with no tool name containing `write`, `shell`, `exec`, `delete`, `rename`, `relocate` or `append`. THE rules SHALL deny `fs_write` and `shell`. THE resources SHALL list `.kiro/steering/evidence-policy.md`.
3. THE agent text SHALL tell it to list Open items, explain each verdict and reason, say what could not be verified, never call a claim safe or ready, and tell the Owner to run `verify` instead of running it.
4. A smoke test SHALL check criteria 1 to 3 on the file text.

### Requirement 10: `init` (FR-17)

**User Story:** As the Owner, I want a proposed config from my `tasks.md`, so that I can start checking ticks in minutes.

#### Acceptance Criteria

1. THE command `init [--spec <name>] [--config <path>]` SHALL be in `COMMANDS`. WHEN several `.kiro/specs/*/tasks.md` exist and `--spec` is absent, it SHALL list them, write nothing and exit 1.
2. THE task text SHALL be the task line plus the indented lines below it up to the next task line.
3. FOR each task, a backticked command of the exact form `node --test <path>` (path passes `safePath`) SHALL give a T-test proposal. FOR a task without one, the first backticked file path (no whitespace or wildcard, last segment with an extension of 1 to 5 letters or digits, passes `safePath`) SHALL give a T-file proposal; the other paths are listed as skipped with `one verifier per task`.
4. WHEN `package.json` has `scripts.test` equal to `node --test` or `node --test <path>`, THE command SHALL propose it as `defaultTest` with empty `coveredTasks` and say it covers no task until the Owner lists ids.
5. EVERY proposal SHALL be labelled `from tasks.md (agent-writable)` or `from package.json (agent-writable)`. THE command SHALL run nothing and import no `child_process`. WHEN there are no proposals it SHALL say zero and why, and write nothing.
6. AFTER Approval, and only when the target does not exist, THE command SHALL create the file exclusively at `defaultConfigPath(root)` (or `--config`) outside the repository: `version` 1, `timeoutSeconds` 120, an allowlist of exactly the proposed argvs, the proposed tasks. THE file SHALL pass `loadConfig`.
7. WHEN the target exists THE command SHALL leave it unchanged, ask nothing and exit 1. WHEN the target is inside the repository it SHALL refuse.
8. Tests SHALL cover: five tasks with one path each give five T-file proposals; none gives zero and a reason; an existing config stays byte-identical; no Approval writes nothing; a `Check:` command that would create a marker file creates none; the `toolmark-report` `tasks.md` of this repository gives one T-test proposal per task with an exact-form `Check:` command; after init and `runVerify` with injected Approval on a fixture project, the report shows a coverage above zero.

### Requirement 11: Power (FR-14)

**User Story:** As a Kiro user, I want to import Toolmark in one step, so that I reach a first verdict in about five minutes.

#### Acceptance Criteria

1. THE repository SHALL hold a Power folder `power/` with `plugin.json`, `mcp.json`, `skills/toolmark-setup/SKILL.md` and `server/`, in the format of the Kiro docs "Create powers" (read Nov 24, 2026). THE script `scripts/build-power.mjs` (no dependency) SHALL copy into `power/server/` the `src/` files that the MCP_Server, the collector and the owner commands need (a clean workspace needs all three), and `mcp.json` SHALL start that copy.
2. THE `plugin.json` SHALL have non-empty `$schema`, `name`, `version`, `description`, `author` and a `keywords` array of strings.
3. A test SHALL check that `power/server/` equals a fresh build output, and SHALL start the server exactly as `mcp.json` says, in a clean temporary workspace holding only the Power folder contents, and read a `tools/list` answer with the two tools. IF a self-contained server proves impossible, the Power README SHALL say to clone the repository and criterion 3 is replaced by a test of that README text.
4. THE skill SHALL have three steps, each with a line starting `You should see`: (a) create `.kiro/hooks/toolmark-collect.json` only after the user approves, content equal to the hooks of the committed file, except that the collector command points to the copy in `power/server/`; (b) create the Verifier_Config outside the repository or run `init`; (c) the wording rules (no safe state, UNKNOWN is not safe, tamper-evident not tamper-proof, no uniqueness claim). It SHALL tell the user to reload the window and check the Agent Hooks panel.
5. A smoke test SHALL check criteria 1, 2 and 4 on file text.

### Requirement 12: Report additions

**User Story:** As a reviewer, I want the new facts in the report, so that I do not read the Ledger.

#### Acceptance Criteria

1. THE Markdown and HTML reports SHALL show per Current_Claim with a T-test finding: `fails at baseline, passes now`, `passes at baseline and now` or `not run` (with its reason), and `checked by an owner-held test (the agent cannot edit it)` or `checked by an agent-writable test`; for other claims `not applicable`. All are Fixed_Text.
2. THE Evidence_Trail SHALL list an `owner_allow` entry with sequence number and time, and that claim's Open item SHALL add `allowed by the owner for the gate; the verdict is unchanged`.
3. THE new facts SHALL join the fact set so the existing parity test passes; the wording, no-script and no-URL tests pass; no Verdict, count, Open item total or pull-request line changes.

### Requirement 13: Scope and regression

1. THE `package.json` SHALL gain no `dependencies` and no `devDependencies`.
2. EACH task in `tasks.md` SHALL name one test file in a `Check:` line.
3. THE hook, agent, Power and fixture files SHALL have no `.env*` name and no secret value.

## Manual evidence (Owner, not automated)

M1 P10 and P11 notes in `docs/probes/`. M2 One closed-loop run (Gate block with `[~]`, MCP read, fix, `verify` PROVEN, next task) in `docs/kiro-journal.md`, plus the `mcpSandboxing` result. M3 Reviewer agent run on a sample report and one denied write, screenshots. M4 Power imported in a clean workspace: steps, screenshot, stopwatch time (P7). M5 `plugin.json` checked once against the schema URL.
