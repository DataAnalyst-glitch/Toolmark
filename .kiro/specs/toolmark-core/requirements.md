# Requirements Document

## Introduction

Toolmark is an evidence layer for Kiro agent sessions. An agent's "done" (`[x]` in `tasks.md`) is a claim, not evidence. This spec covers the core of the Claim Check: claim extraction (PRD FR-1), the owner-side verifier (FR-2), the two claim types T-test and T-file (FR-3), the four verdicts (FR-4), and the append-only hash-chained ledger (FR-7).

Source of truth: `docs/PRD.md` v1.6 and `docs/probes/README.md` (probe results of Nov 23, 2026). Out of scope for this spec: termination status (FR-5), coverage report (FR-6), report generation (FR-9), hook guard (FR-8), PBT, MCP, Power. Those are separate specs.

Facts taken from the probes (observed on the tested surfaces: IDE and kiro-cli 3.3.0 default TUI, sandbox on and off):
- A task tick is written by the `task_update` tool, and `PostFileSave` did not fire for `tasks.md`. Tick evidence comes from `PostToolUse` for `task_update` and from `PostTaskExec` (field `task_success`).
- Parallel tool calls interleave, so timestamps do not give execution order.
- Shell output can show a blocked action with `Exit Code: 0`, so an exit code of 0 is not proof.
- In cell 6, `task_success` was true while the agent reported it had not checked the file and ran no tests.

## Glossary

- **Toolmark**: The evidence layer described in the PRD. It contains the Extractor, Verifier_Runner, Verdict_Function, Ledger_Writer and Ledger_Verifier.
- **Extractor**: The Toolmark component that reads `tasks.md` and event data and produces Claims.
- **Claim**: A record that a task was ticked `[x]`. It holds claim id, task id, task text, time (UTC), Baseline_SHA, claimed-by surface, and Tick_Source.
- **Tick_Source**: How the tick was captured: `task_update_hook`, `post_task_exec_hook`, or `tasks_md_diff` (the fallback of D3).
- **Surface**: Where the session ran: IDE, CLI, or sub-agent when known.
- **Baseline_SHA**: The git commit SHA of HEAD recorded when the Claim was created.
- **Verifier_Config**: An owner-edited configuration file outside `.kiro/` and outside the agent's write scope. It maps tasks to verifiers, lists the Allowlist, and holds a default test command, the task ids covered by that default, and a timeout.
- **Allowlist**: The set of commands in the Verifier_Config that Toolmark may run.
- **Verifier**: A deterministic check mapped to a task in the Verifier_Config. Its type is T-test or T-file.
- **Verifier_Runner**: The Toolmark component that runs Verifiers. It runs only when the owner starts it.
- **T-test**: Evidence type: a mapped test command passes or fails.
- **T-file**: Evidence type: the claimed file change exists in the git diff since the Baseline_SHA. Untracked files count (D5).
- **OWNER_DECISION task**: A task marked in the Verifier_Config as requiring an owner decision (D6).
- **Verdict_Function**: A pure function that maps a Verdict_Input to a Verdict.
- **Verdict_Input**: The data given to the Verdict_Function: whether a Verifier is configured, verifier result (or absence), capture completeness flags, surface support flag, T-file evidence, OWNER_DECISION prompt match, and tree-match flag.
- **Verdict**: One of PROVEN, NOT_PROVEN, CONTRADICTED, UNKNOWN.
- **Reason_Code**: For UNKNOWN, one of NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED.
- **Capture_Complete**: True for a Claim when every event source needed for that Claim's window was captured on its Surface, as classified from the probe matrix. Otherwise false.
- **Tree_Match**: The condition in PRD FR-4 that the Baseline_SHA matches the current tree. The exact computation is a design.md decision.
- **Ledger**: The append-only JSONL file under `.toolmark/`.
- **Ledger_Entry**: One line of the Ledger. It holds a sequence number, a UTC timestamp, an entry type, a payload, the previous entry hash, and its own hash.
- **Ledger_Writer**: The only component that appends to the Ledger. It is invoked by hooks or the collector, never by agent file tools.
- **Ledger_Verifier**: The component that recomputes the hash chain and reports whether it is intact.
- **Finding**: A recorded result with evidence id, source, UTC timestamp, affected resource, an observed/inferred flag, and an explanation.
- **Event_Sequence_Number**: A strictly increasing integer assigned to every captured event by the collector.
- **Redactor**: The component that removes secret values from data before it enters the Ledger.
- **Dry_Run_Preview**: Output that shows what Toolmark would run (command, working directory, timeout) and what changed since the Baseline_SHA, without running anything.
- **Owner**: The human who starts the Verifier_Runner and approves runs.

## Requirements

### Requirement 1: Technology and environment constraints

**User Story:** As the owner, I want a small portable codebase, so that it runs on my Windows PC with no installs and no network.

#### Acceptance Criteria

1. THE Toolmark SHALL be implemented as Node.js ECMAScript modules.
2. THE Toolmark SHALL declare zero runtime dependencies in `package.json`.
3. THE Toolmark SHALL make no network connection at runtime.
4. THE Toolmark SHALL run on Windows with PowerShell as the first supported environment.
5. THE Toolmark SHALL build every shell command from an argument array and SHALL NOT interpolate untrusted values into a shell string.
6. THE Verdict_Function SHALL be a pure function that performs no file, process, clock, or network access.

### Requirement 2: Event capture and sequencing

**User Story:** As the owner, I want every captured event numbered, so that I can reconstruct the order of events even when timestamps interleave.

#### Acceptance Criteria

1. WHEN the collector receives a hook event, THE Toolmark SHALL assign an Event_Sequence_Number that is greater than the number of every earlier event.
2. THE Toolmark SHALL store the Event_Sequence_Number and a UTC timestamp for every Ledger_Entry.
3. THE Toolmark SHALL order events by Event_Sequence_Number and SHALL NOT order them by timestamp.
4. WHEN a `PostToolUse` event for the `task_update` tool is received, THE Extractor SHALL treat the event as a candidate tick signal.
5. WHEN a `PostTaskExec` event is received, THE Extractor SHALL record the `task_success` value as a hint and SHALL NOT treat the value as proof of completion.
6. THE Extractor SHALL NOT depend on `PostFileSave` or `PostFileCreate` events to detect a tick in `tasks.md`.
7. IF a hook event contains an unparseable payload, THEN THE Toolmark SHALL record a Ledger_Entry of type `capture_error` that states the event could not be parsed, and SHALL continue with the next event.

### Requirement 3: Claim extraction from tasks.md (FR-1)

**User Story:** As a developer using Kiro specs, I want each newly ticked task turned into a claim, so that every "done" can be checked.

#### Acceptance Criteria

1. WHEN a task changes from unticked to `[x]` in `tasks.md`, THE Extractor SHALL create exactly one Claim for that task.
2. THE Extractor SHALL record in each Claim the claim id, task id, task text, UTC time, Baseline_SHA, Surface, and Tick_Source.
3. WHEN a hook event for a tick is available, THE Extractor SHALL set the Tick_Source to `task_update_hook` or `post_task_exec_hook`.
4. IF no hook event for a tick is available, THEN THE Extractor SHALL detect the tick by comparing the hash and the diff of `tasks.md` against the last recorded copy and SHALL set the Tick_Source to `tasks_md_diff`.
5. WHEN a fixture `tasks.md` has five tasks changed to `[x]`, THE Extractor SHALL write five Claims.
6. WHEN the same tick is reported by more than one source, THE Extractor SHALL create one Claim and SHALL record every source in the Claim.
7. WHEN a task that already has a Claim is ticked again after being unticked, THE Extractor SHALL create a new Claim with a new claim id.
8. WHEN `tasks.md` contains 200 tasks, THE Extractor SHALL complete extraction in under 2 seconds.
9. IF `tasks.md` is missing or has no recognizable task lines, THEN THE Extractor SHALL create zero Claims and SHALL record a `capture_error` Ledger_Entry.
10. THE Extractor SHALL record the Surface as `sub-agent` only when an event field or other observed data identifies the sub-agent, and SHALL otherwise record the Surface of the parent session.
11. WHEN Claims are extracted, THE Extractor SHALL parse task lines into task id and text, and FOR ALL valid task lists, parsing, then printing the parsed tasks, then parsing again SHALL produce an equivalent task list (round-trip property).

### Requirement 4: Verifier configuration and allowlist (FR-2)

**User Story:** As the owner, I want verifier commands to come from a file the agent cannot edit, so that agent-written code is never run on my behalf.

#### Acceptance Criteria

1. THE Verifier_Config SHALL be stored outside `.kiro/` and outside any path that agent permissions allow to write.
2. THE Verifier_Config SHALL define the Allowlist, a default test command, a per-run timeout in seconds, a mapping from task id to Verifier, and the list of task ids covered by the default test command.
3. WHEN a task has no entry in the mapping, THE Verifier_Runner SHALL use the default test command only if the Verifier_Config lists that task id as covered by the default, and otherwise the Claim for that task SHALL have no Verifier.
4. IF the Verifier_Config is missing or fails validation, THEN THE Verifier_Runner SHALL exit with a non-zero code, SHALL print the validation error, and SHALL run no command.
5. IF a Verifier command is not on the Allowlist, THEN THE Verifier_Runner SHALL refuse to run the command and SHALL record a Finding that names the refused command.
6. THE Toolmark SHALL declare in its documentation that the Verifier_Config is not read from the agent's workspace-writable paths.

### Requirement 5: Owner-side verification run (FR-2, D1, D7)

**User Story:** As the owner, I want verification to start only when I start it and to show me what changed first, so that I can spot tests the agent edited to make them pass.

#### Acceptance Criteria

1. THE Verifier_Runner SHALL start only from an explicit Owner command and SHALL NOT start from a hook.
2. WHEN the Owner starts a verification run, THE Verifier_Runner SHALL first produce a Dry_Run_Preview.
3. THE Dry_Run_Preview SHALL list every command, its working directory, its timeout, and the diff of test files and config files changed since the Baseline_SHA, including untracked files.
4. WHEN the Dry_Run_Preview has been shown, THE Verifier_Runner SHALL wait for explicit Owner confirmation before running any command.
5. IF the Owner does not confirm, THEN THE Verifier_Runner SHALL run no command and SHALL record that the run was not approved.
6. WHILE a Verifier command is running, THE Verifier_Runner SHALL stop the command when the configured timeout elapses and SHALL record a timeout result.
7. THE Verifier_Runner SHALL run Verifier commands outside the agent sandbox.
8. THE Verifier_Runner SHALL record for each run the command, exit code, duration, UTC start time, and redacted output.
9. THE Verifier_Runner SHALL decide T-test pass or fail from the command exit code together with the configured pass criterion, and SHALL NOT use agent-reported output as evidence.
10. IF a Verifier cannot start or the timeout elapses, THEN THE Verifier_Runner SHALL return a result of `could_not_run` and SHALL NOT return `failed`.

### Requirement 6: T-test claim type (FR-3)

**User Story:** As the owner, I want a ticked task checked by running its mapped test command, so that "tests pass" is confirmed by my own run.

#### Acceptance Criteria

1. WHEN a T-test Verifier exits with the configured passing exit code, THE Verifier_Runner SHALL return the result `passed`.
2. WHEN a T-test Verifier exits with any other exit code, THE Verifier_Runner SHALL return the result `failed`.
3. THE Verifier_Runner SHALL record every T-test result as a Finding with evidence type `observed`.
4. THE Toolmark SHALL NOT treat an exit code of 0 reported inside an agent session as evidence of success.

### Requirement 7: T-file claim type (FR-3, D5)

**User Story:** As the owner, I want a ticked "create X" or "change X" task checked against git, so that tasks ticked after a failed file change are caught.

#### Acceptance Criteria

1. WHEN a T-file Verifier names a path, THE Verifier_Runner SHALL check whether the path appears as added, modified, or untracked in the git state since the Baseline_SHA.
2. WHEN the named path is untracked and present on disk, THE Verifier_Runner SHALL count the path as present evidence.
3. IF the named path is absent from the git diff and from the untracked files, THEN THE Verifier_Runner SHALL return the result `absent`.
4. WHEN a fixture task says "create X" and X does not exist, THE Verifier_Runner SHALL return `absent` for that task.
5. THE Verifier_Runner SHALL resolve T-file paths relative to the repository root and SHALL reject any path that resolves outside the repository root.
6. THE Verifier_Runner SHALL record every T-file result as a Finding with evidence type `observed`, naming the path as the affected resource.
7. IF git is unavailable or the Baseline_SHA is not a known commit, THEN THE Verifier_Runner SHALL return the result `could_not_run`.

### Requirement 8: Verdicts (FR-4)

**User Story:** As a reviewer, I want exactly one verdict per claim with a reason and an evidence reference, so that I can see what is proven and what is not.

#### Acceptance Criteria

1. THE Verdict_Function SHALL return exactly one Verdict for each Verdict_Input.
2. THE Verdict_Function SHALL return a Verdict from the set PROVEN, NOT_PROVEN, CONTRADICTED, UNKNOWN and SHALL return no other value.
3. WHEN the Verifier ran owner-side, the result is `passed`, and Tree_Match is true, THE Verdict_Function SHALL return PROVEN.
4. WHEN the Verifier ran owner-side, the result is `failed`, and Tree_Match is true, THE Verdict_Function SHALL return CONTRADICTED. WHEN the result is `failed` and Tree_Match is false, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
5. WHEN a T-file result is `absent` and Tree_Match is true, THE Verdict_Function SHALL return CONTRADICTED. WHEN the result is `absent` and Tree_Match is false, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
6. WHEN an OWNER_DECISION task is ticked and the Ledger holds no matching user prompt from a `UserPromptSubmit` event, THE Verdict_Function SHALL return CONTRADICTED.
7. WHEN a Verifier is configured for the Claim, Capture_Complete is true, and no Verifier result exists yet, THE Verdict_Function SHALL return NOT_PROVEN.
8. WHEN no rule for CONTRADICTED, PROVEN, UNKNOWN with the Reason_Code NO_VERIFIER, UNKNOWN with the Reason_Code SURFACE_UNSUPPORTED, or NOT_PROVEN applies, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
9. WHEN the Claim has no configured Verifier, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code NO_VERIFIER.
10. WHEN the Surface of the Claim is not covered by the probe matrix, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code SURFACE_UNSUPPORTED.
11. WHEN the Verifier result is `could_not_run`, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE and SHALL NOT return CONTRADICTED.
12. WHEN the Verifier result is `passed` and Tree_Match is false, THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
13. WHEN more than one rule applies, THE Verdict_Function SHALL apply them in this order: CONTRADICTED, then PROVEN, then UNKNOWN with the Reason_Code NO_VERIFIER, then UNKNOWN with the Reason_Code SURFACE_UNSUPPORTED, then NOT_PROVEN, then UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
14. FOR ALL Verdict_Inputs, THE Verdict_Function SHALL return NOT_PROVEN only when a Verifier is configured for the Claim, Capture_Complete is true, and no Verifier result exists.
15. FOR ALL Verdict_Inputs, THE Verdict_Function SHALL return UNKNOWN together with exactly one Reason_Code and SHALL return no Reason_Code with any other Verdict.
16. FOR ALL Verdict_Inputs, calling the Verdict_Function twice with equal input SHALL return equal output (determinism).
17. THE Verdict_Function SHALL derive no Verdict from the `task_success` value, from the tick alone, or from an exit code reported inside an agent session.
18. IF a Verdict_Input is missing a required field or holds an invalid value, THEN THE Verdict_Function SHALL return UNKNOWN with the Reason_Code CAPTURE_INCOMPLETE.
19. THE Toolmark SHALL expose no "safe", "pass", or "clear" state in any Verdict, Reason_Code, or output label.
20. THE Toolmark SHALL attach to each Verdict a reason text and at least one evidence id, or the statement that no evidence exists.

### Requirement 9: Findings and evidence recording

**User Story:** As a reviewer, I want each finding to say where it came from and whether it was observed or inferred, so that no inference is read as fact.

#### Acceptance Criteria

1. THE Toolmark SHALL record for each Finding an evidence id, source, UTC timestamp, affected resource, an `observed` or `inferred` flag, and an explanation.
2. THE Toolmark SHALL use only these sources: `hook`, `git`, `independent_test_run`, `filesystem_metadata`.
3. THE Toolmark SHALL flag a Finding as `observed` only when Toolmark itself read the data from the source.
4. WHEN a Finding is derived from other Findings or from missing data, THE Toolmark SHALL flag the Finding as `inferred`.
5. WHEN evidence for one Claim conflicts, THE Toolmark SHALL list the conflicting Findings next to the Verdict.
6. THE Toolmark SHALL label missing capture as UNKNOWN and SHALL NOT label it as safe, clear, or proven.

### Requirement 10: Append-only hash-chained ledger (FR-7, D4)

**User Story:** As the owner, I want a ledger that shows when entries were changed, so that I can trust what the agent could not rewrite silently.

#### Acceptance Criteria

1. THE Ledger_Writer SHALL store the Ledger as JSONL in a file under `.toolmark/`.
2. WHEN the Ledger_Writer appends a Ledger_Entry, THE Ledger_Writer SHALL include the hash of the previous Ledger_Entry and the hash of the new entry computed over its content.
3. THE Ledger_Writer SHALL assign the first Ledger_Entry a defined genesis previous-hash value.
4. THE Ledger_Writer SHALL only append and SHALL NOT rewrite or delete existing Ledger_Entries.
5. THE Ledger_Writer SHALL accept writes only from hooks or from the collector and SHALL NOT expose a write path for agent file tools.
6. WHEN the Ledger_Verifier reads a Ledger, THE Ledger_Verifier SHALL recompute each hash and report the sequence number of the first entry whose hash or previous-hash link does not match.
7. FOR ALL Ledgers, modifying, deleting, inserting, or reordering any single entry SHALL cause the Ledger_Verifier to report the chain as broken.
8. FOR ALL valid Ledger_Entries, serializing, then parsing, then serializing again SHALL produce identical bytes (round-trip property).
9. THE Toolmark SHALL describe the Ledger as tamper-evident and SHALL NOT describe it as tamper-proof.
10. THE Toolmark SHALL print the head hash on request so that the Owner can store the hash outside the workspace.
11. IF the Ledger_Writer cannot append an entry, THEN THE Ledger_Writer SHALL exit with a non-zero code and print an error to stderr, and SHALL NOT drop the entry silently.
12. WHEN two appends are requested at the same time, THE Ledger_Writer SHALL serialize them so that the chain stays intact.
13. WHEN a snapshot of the working tree is recorded in the Ledger, THE Ledger_Writer SHALL include untracked files in the snapshot.
14. WHEN the Ledger_Verifier reads an empty Ledger, THE Ledger_Verifier SHALL report the chain as intact with zero entries.

### Requirement 11: Secrets and redaction

**User Story:** As the owner, I want secrets kept out of the ledger, so that the evidence file can be shared.

#### Acceptance Criteria

1. WHEN tool input, tool output, or verifier output is about to enter the Ledger, THE Redactor SHALL remove secret values first.
2. WHEN a credential location is recorded, THE Toolmark SHALL record only the path, the kind, and existence and permission metadata, and SHALL NOT record the contents.
3. FOR ALL inputs, THE Redactor SHALL be idempotent: redacting redacted output SHALL produce the same output.
4. THE Toolmark SHALL use only fake packages and fake credentials in fixtures, and SHALL NOT name fixture files `.env*`.

### Requirement 12: Approval and safety of Toolmark-run commands

**User Story:** As the owner, I want every command Toolmark runs to be approved and bounded, so that Toolmark never runs agent-written code on its own.

#### Acceptance Criteria

1. THE Toolmark SHALL run a command only if the command is on the Allowlist, has a timeout, was shown in a Dry_Run_Preview, and was approved by the Owner.
2. THE Toolmark SHALL NOT run agent-written code outside the agent sandbox without the Owner's approval of the Dry_Run_Preview.
3. THE Toolmark SHALL NOT auto-approve any permission prompt.
4. IF any of the four conditions in criterion 1 is not met, THEN THE Toolmark SHALL run no command and SHALL record the reason in a Ledger_Entry.
