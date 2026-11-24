# Implementation Plan: toolmark-core

## Overview

Node.js ES modules, zero runtime dependencies, one file per Components-table entry in `design.md`, built in dependency order: canon, redact, tasks, ledger, lock, append, extract, tree, config, run, verdict, inputs, collector, cli, hook file. Each property test sits right after the module it checks. Each task names the requirements it covers, the design section it follows, and the local command that checks it. Language: JavaScript (ESM, `.mjs`), tests with `node:test` and `fast-check`.

NOTE (owner action, not a task): the dev dependency `fast-check` is added by the owner manually (`npm install --save-dev fast-check`, needs the network once). Tasks below assume it is installed. It must appear only under `devDependencies`.

## Tasks

- [x] 1. Create `package.json` with zero runtime dependencies and test scripts
  - Set `"type": "module"`, no `dependencies` key, scripts `test` = `node --test`
  - Create empty `src/` and `test/` directories (a `.gitkeep` file in each)
  - Design section: Overview, Components and Interfaces (test commands)
  - Check: `node -e "const p=JSON.parse(require('fs').readFileSync('package.json','utf8'));process.exit(p.dependencies?1:0)"`
  - _Requirements: 1.1, 1.2, 1.3_

- [x] 2. Implement `src/canon.mjs` (canonical JSON and SHA-256)
  - `canonicalize(value)`: keys sorted recursively, no whitespace, reject `undefined` and non-finite numbers
  - `sha256Hex(string)` using `node:crypto`
  - Write example tests in `test/canon.test.mjs` (key order, nested, rejection cases)
  - Design section: Ledger (canonicalize rules)
  - Check: `node --test test/canon.test.mjs`
  - _Requirements: 10.2, 10.8_

- [x] 3. Implement `src/redact.mjs`
  - [x] 3.1 Implement `redact(value)`
    - Replace values under secret-like keys, `KEY=value` secret patterns, `Bearer` tokens, `AKIA` keys, PEM private key blocks with `[REDACTED]`
    - Credential locations keep only `{path, kind, exists, mode}`
    - Example tests in `test/redact.test.mjs` with fake credentials only; no fixture named `.env*`
    - Design section: Ledger (Redaction)
    - Check: `node --test test/redact.test.mjs`
    - _Requirements: 11.1, 11.2, 11.4_

  - [x] 3.2 Write property test for the redactor
    - **Property 6: Redactor is idempotent and removes planted secrets**
    - **Validates: Requirements 11.1, 11.2, 11.3**
    - Design section: Correctness Properties
    - Check: `node --test test/redact.test.mjs`

- [x] 4. Implement `src/tasks.mjs`
  - [x] 4.1 Implement `parseTasks(text)` and `printTasks(tasks)`
    - Use the line regex and nesting rule from design "Task line format"
    - Return `[]` when no task line is found
    - Example tests in `test/tasks.test.mjs`, including a 200-task parse under 2 seconds
    - Design section: Data Models, Task line format
    - Check: `node --test test/tasks.test.mjs`
    - _Requirements: 3.8, 3.9, 3.11_

  - [x] 4.2 Write property test for the task list round trip
    - **Property 1: Task list round trip**
    - **Validates: Requirements 3.11**
    - Design section: Correctness Properties
    - Check: `node --test test/tasks.test.mjs`

- [x] 5. Implement `src/ledger.mjs`
  - [x] 5.1 Implement `buildEntry`, `serializeEntry`, `parseEntry`, `verifyChain`
    - Hash = SHA-256 over canonical `{seq, ts, type, payload, prev}`; genesis prev is 64 zeros
    - `verifyChain` reports the first failing `seq`; empty input is intact with count 0
    - Example tests in `test/ledger.test.mjs` (genesis, empty ledger, one example per tamper kind)
    - Design section: Ledger (decision 3)
    - Check: `node --test test/ledger.test.mjs`
    - _Requirements: 2.2, 10.2, 10.3, 10.6, 10.9, 10.14_

  - [x] 5.2 Write property test for entry serialization round trip
    - **Property 3: Ledger entry serialization round trip**
    - **Validates: Requirements 10.8, 2.2**
    - Design section: Correctness Properties
    - Check: `node --test test/ledger.test.mjs`

  - [x] 5.3 Write property test for tampering
    - **Property 5: Tampering breaks the chain**
    - **Validates: Requirements 10.6, 10.7**
    - Design section: Correctness Properties
    - Check: `node --test test/ledger.test.mjs`

- [x] 6. Implement `src/lock.mjs`
  - `withLock(lockPath, fn, opts)` using `openSync(..., "wx")`, 25 ms retry up to 3 s, stale lock (older than 10 s) deleted once, release in `finally`, throws `LockError` on timeout
  - Example tests in `test/lock.test.mjs`: lock released after success and after throw, held lock gives `LockError`, stale lock recovered
  - Design section: Sequencing under parallel hooks (decision 4)
  - Check: `node --test test/lock.test.mjs`
  - _Requirements: 10.12_

- [x] 7. Implement `src/append.mjs`
  - [x] 7.1 Implement `appendEntry(dir, type, payload)` and `readLines(dir)`
    - Redact payload, then inside the lock read last line, build entry with `seq + 1`, `appendFileSync`, `fsyncSync`
    - Ledger under `.toolmark/ledger.jsonl`; on any write failure throw so the caller exits non-zero with stderr
    - Only append; never rewrite
    - Example tests in `test/append.test.mjs` (temp dir): first entry has genesis prev, held lock throws, no secret value in the file
    - Design section: Ledger, Sequencing under parallel hooks
    - Check: `node --test test/append.test.mjs`
    - _Requirements: 2.1, 2.2, 10.1, 10.2, 10.3, 10.4, 10.5, 10.11, 10.12_

  - [x] 7.2 Write property test for appended chains
    - **Property 4: Appended chains verify**
    - **Validates: Requirements 2.1, 2.3, 10.2, 10.3, 10.4**
    - Design section: Correctness Properties
    - Check: `node --test test/append.test.mjs`

- [x] 8. Implement `src/extract.mjs`
  - [x] 8.1 Implement `diffTicks(before, after)` and `buildClaim(task, ctx)`
    - Claim fields per Data Models; `claimId` is `c-<seqAtTick>-<taskId>`
    - Surface is `sub-agent` only when an event field identifies it; otherwise IDE/CLI inferred from env variable names (`surfaceBasis: "inferred"`) or `unknown`
    - Support multiple sources per Claim and a new Claim after untick then re-tick
    - Example tests in `test/extract.test.mjs`: five-ticks fixture gives five Claims, one Claim for a tick from two sources, re-tick gives a new id, 200-task diff under 2 seconds
    - Design section: Data Models, Event handling (collector)
    - Check: `node --test test/extract.test.mjs`
    - _Requirements: 3.1, 3.2, 3.3, 3.5, 3.6, 3.7, 3.8, 3.10_

  - [x] 8.2 Write property test for tick detection
    - **Property 2: Ticks equal unticked-to-ticked transitions**
    - **Validates: Requirements 3.1, 3.5, 3.7**
    - Design section: Correctness Properties
    - Check: `node --test test/extract.test.mjs`

- [x] 9. Implement `src/tree.mjs`
  - `headSha(root)`, `changedSince(root, sha)` (`git diff --name-status -z <sha>` plus untracked), `fingerprint(root)` including untracked files and excluding `.toolmark/` and `.kiro/specs/*/tasks.md`; return `null` when git fails
  - All git calls use argument arrays, never a shell string
  - Integration tests in `test/tree.test.mjs` with a temp git repo: added, modified, deleted, untracked files; fingerprint changes when an untracked file is added; bad SHA and non-repo give `null`
  - Design section: Tree_Match (decision 1), Capture_Complete (T-file note)
  - Check: `node --test test/tree.test.mjs`
  - _Requirements: 1.5, 7.1, 7.2, 7.7, 10.13_

- [x] 10. Implement `src/config.mjs`
  - [x] 10.1 Implement `loadConfig`, `resolveVerifier`, `isAllowed`, `defaultConfigPath`
    - Validation rules from design "Verifier_Config"; reject config inside the repo root or under `.kiro/`
    - `resolveVerifier`: explicit task entry, else default if listed in `coveredTasks`, else `null`
    - Example tests in `test/config.test.mjs`: valid config, each validation error, config inside repo rejected
    - Design section: Verifier_Config (decision 2)
    - Check: `node --test test/config.test.mjs`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 12.1_

  - [x] 10.2 Write property test for default verifier resolution
    - **Property 7: Default verifier only for covered tasks**
    - **Validates: Requirements 4.3**
    - Design section: Correctness Properties
    - Check: `node --test test/config.test.mjs`

  - [x] 10.3 Write property test for the exact allowlist
    - **Property 8: Allowlist is exact**
    - **Validates: Requirements 4.5, 12.1, 12.4**
    - Design section: Correctness Properties
    - Check: `node --test test/config.test.mjs`

- [x] 11. Implement `src/run.mjs`
  - [x] 11.1 Implement `classifyExit`, `safePath`, `runTest`, `checkFile`
    - `runTest` uses `spawn(argv[0], argv.slice(1), { shell: false, cwd, timeout })`; timeout or start failure gives `could_not_run`; output passed through `redact`
    - `checkFile` uses `safePath` and `changedSince`; `present` maps to `passed`, missing path gives `absent`, git or SHA problem gives `could_not_run`
    - Record command, exit code, duration, UTC start time on each result
    - Integration tests in `test/run.test.mjs`: pass and fail exit codes, one-second timeout on a `node -e` sleep, "create X" with X absent gives `absent`, path outside root rejected
    - Design section: Verify flow, Verifier_Config (allowlist), Error Handling
    - Check: `node --test test/run.test.mjs`
    - _Requirements: 1.5, 5.6, 5.8, 5.9, 5.10, 6.1, 6.2, 6.3, 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7_

  - [x] 11.2 Write property test for exit code classification
    - **Property 9: Exit code classification**
    - **Validates: Requirements 5.9, 6.1, 6.2**
    - Design section: Correctness Properties
    - Check: `node --test test/run.test.mjs`

  - [x] 11.3 Write property test for path containment
    - **Property 10: Path containment**
    - **Validates: Requirements 7.5**
    - Design section: Correctness Properties
    - Check: `node --test test/run.test.mjs`

- [ ] 12. Implement `src/verdict.mjs`
  - [ ] 12.1 Implement `decide(input)`
    - No imports; input validation first, then the six-row table in order; fixed reason text per row; evidence list or `"no evidence exists"`
    - Extra input fields are ignored; no output label named "safe", "pass" or "clear"
    - Example tests in `test/verdict.test.mjs`: one example per row and per Reason_Code, invalid input
    - Design section: Verdict (decision 5)
    - Check: `node --test test/verdict.test.mjs`
    - _Requirements: 1.6, 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9, 8.10, 8.11, 8.12, 8.13, 8.17, 8.18, 8.19, 8.20_

  - [ ] 12.2 Write property test for totality and closed output
    - **Property 11: Verdict is total, closed, and reason codes appear only with UNKNOWN**
    - **Validates: Requirements 8.1, 8.2, 8.15, 8.19, 8.20, 9.6**
    - Design section: Correctness Properties
    - Check: `node --test test/verdict.test.mjs`

  - [ ] 12.3 Write property test against the decision-table oracle
    - **Property 12: Verdict matches the precedence table**
    - **Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.9, 8.10, 8.11, 8.12, 8.13**
    - Design section: Correctness Properties
    - Check: `node --test test/verdict.test.mjs`

  - [ ] 12.4 Write property test for NOT_PROVEN conditions
    - **Property 13: NOT_PROVEN only with a verifier, complete capture and no result**
    - **Validates: Requirements 8.7, 8.14**
    - Design section: Correctness Properties
    - Check: `node --test test/verdict.test.mjs`

  - [ ] 12.5 Write property test for determinism and ignored extra fields
    - **Property 14: Determinism and ignored extra fields**
    - **Validates: Requirements 8.16, 8.17, 6.4**
    - Design section: Correctness Properties
    - Check: `node --test test/verdict.test.mjs`

  - [ ] 12.6 Write property test for invalid input
    - **Property 15: Invalid input gives UNKNOWN**
    - **Validates: Requirements 8.18**
    - Design section: Correctness Properties
    - Check: `node --test test/verdict.test.mjs`

- [ ] 13. Checkpoint - pure modules complete
  - Run `npm test` (runs `node --test`). Ensure all tests pass, ask the user if questions arise.

- [ ] 14. Implement `src/inputs.mjs`
  - `captureComplete(claim, entries, gaps)`, `treeMatch(claim, entries, currentFp)`, `buildInput(claim, ctx)` (includes `surfaceSupported` and the OWNER_DECISION prompt match with lower seq than the tick, case-insensitive)
  - Example tests in `test/inputs.test.mjs`: one case per `captureComplete` condition failing alone (diff-only tick, no later `tree_snapshot`, `capture_error`, gap record); five ticks with one `Stop` snapshot and unchanged tree all match; no snapshot after the tick gives false; tree changed after snapshot gives false; `null` fingerprint gives false; `ownerDecision` with and without a matching prompt
  - Design section: Tree_Match, Capture_Complete, Verifier_Config (OWNER_DECISION)
  - Check: `node --test test/inputs.test.mjs`
  - _Requirements: 8.3, 8.6, 8.7, 8.10, 8.12, 9.1, 9.3, 9.4, 9.5, 9.6_

- [ ] 15. Implement `src/collector.mjs`
  - `handleEvent(rawStdin, dir)` and a CLI entry (`node src/collector.mjs`) handling `PostToolUse` (`task_update`), `PostTaskExec` (`task_success` recorded as a hint only), `UserPromptSubmit`, `Stop` (appends `tree_snapshot`)
  - Unparseable payload gives a `capture_error` entry and exit 0; lock or write failure gives a `gaps.jsonl` record, stderr message without secrets, exit 1; never exit 2; no dependence on `PostFileSave` or `PostFileCreate`
  - `tasks.md` path from `spec_name` when present, else scan `.kiro/specs/*/tasks.md`; `tasks.md` missing or without task lines gives zero Claims and a `capture_error`
  - Tests in `test/collector.test.mjs`: events from `docs/probes/cell6-ide-spec-tasks.events.jsonl`, eight parallel collector processes give an intact chain with seq 1 to 8, held lock gives exit 1 and a gaps record
  - Design section: Event handling (collector), Sequencing under parallel hooks
  - Check: `node --test test/collector.test.mjs`
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 3.3, 3.4, 3.6, 3.9, 10.11, 10.12, 10.13_

- [ ] 16. Implement `src/cli.mjs`
  - Subcommands `verify`, `ledger-verify`, `head`
  - `verify`: diff-mode extraction first (`tick_source = tasks_md_diff`), `loadConfig` (invalid gives errors, exit 1, nothing run), Dry_Run_Preview (argv, cwd, timeout, test and config file diff including untracked), read `YES` from readline, no `--yes` flag, non-TTY or refusal records `run_not_approved` and runs nothing, run via `run.mjs`, append a `finding` per run and a `verdict` entry, `run_refused` Finding for non-allowlisted argv
  - `ledger-verify` prints the first broken seq and exits 1 when broken; `head` prints the head hash
  - Tests in `test/cli.test.mjs`: piped stdin without `YES` runs nothing, invalid config exits 1, broken ledger exits 1
  - Design section: Verify flow (owner-side), Ledger, Error Handling
  - Check: `node --test test/cli.test.mjs`
  - _Requirements: 3.4, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.7, 5.8, 9.1, 9.2, 9.5, 10.6, 10.10, 12.1, 12.2, 12.3, 12.4_

- [ ] 17. Create `.kiro/hooks/toolmark-collect.json`
  - `version` `"v1"`, four command hooks running `node src/collector.mjs`: `toolmark-collect-prompt` (`UserPromptSubmit`), `toolmark-collect-task-update` (`PostToolUse`, matcher `task_update`), `toolmark-collect-task-exec` (`PostTaskExec`), `toolmark-collect-stop` (`Stop`)
  - Smoke test in `test/hooks.test.mjs`: file parses, exactly these four entries, no other trigger
  - Design section: Hook registration
  - Check: `node --test test/hooks.test.mjs`
  - _Requirements: 2.4, 2.5, 2.6, 5.1, 12.3_

- [ ] 18. Add smoke tests in `test/smoke.test.mjs`
  - `package.json` has no `dependencies`; no `shell: true` in `src/`; `src/verdict.mjs` contains no `import`; no fixture file name starts with `.env`; no output label "safe", "pass" or "clear" as a state in `src/`
  - Design section: Testing Strategy (Smoke)
  - Check: `node --test test/smoke.test.mjs`
  - _Requirements: 1.2, 1.5, 1.6, 8.19, 11.4_

- [ ] 19. Final checkpoint - Ensure all tests pass
  - Run `npm test` (runs `node --test`). Ensure all tests pass, ask the user if questions arise.

## Notes

- Property tests are required sub-tasks, each placed right after the module it checks, using the design's Property numbers (1 to 15).
- Example and integration tests are part of each implementation task, as listed in the design Testing Strategy.
- Manual check, not a task: the verifier runs outside the agent sandbox (requirement 5.7); record it in the probe notes.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1", "4.1", "6"] },
    { "id": 3, "tasks": ["3.2", "4.2", "5.1"] },
    { "id": 4, "tasks": ["5.2"] },
    { "id": 5, "tasks": ["5.3"] },
    { "id": 6, "tasks": ["7.1"] },
    { "id": 7, "tasks": ["7.2", "8.1", "9"] },
    { "id": 8, "tasks": ["8.2", "10.1"] },
    { "id": 9, "tasks": ["10.2"] },
    { "id": 10, "tasks": ["10.3"] },
    { "id": 11, "tasks": ["11.1"] },
    { "id": 12, "tasks": ["11.2"] },
    { "id": 13, "tasks": ["11.3"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["12.2"] },
    { "id": 16, "tasks": ["12.3"] },
    { "id": 17, "tasks": ["12.4"] },
    { "id": 18, "tasks": ["12.5"] },
    { "id": 19, "tasks": ["12.6"] },
    { "id": 20, "tasks": ["13"] },
    { "id": 21, "tasks": ["14"] },
    { "id": 22, "tasks": ["15"] },
    { "id": 23, "tasks": ["16"] },
    { "id": 24, "tasks": ["17"] },
    { "id": 25, "tasks": ["18"] },
    { "id": 26, "tasks": ["19"] }
  ]
}
```
