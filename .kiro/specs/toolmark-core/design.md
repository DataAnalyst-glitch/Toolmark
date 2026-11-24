# Design Document

## Overview

Toolmark-core turns a ticked `[x]` in `tasks.md` into a Claim, checks the Claim with an owner-started verifier, and records everything in a hash-chained ledger. A pure function maps the evidence to one of four verdicts. Scope: PRD FR-1 to FR-4 and FR-7. Termination status, coverage report, hook guard, MCP, Power and the Markdown report are separate specs.

Key decisions, each explained below:

| # | Decision | Section |
|---|---|---|
| 1 | Tree_Match compares the current working-tree fingerprint with the one in the most recent `tree_snapshot` ledger entry after the tick. The fingerprint includes untracked files | Tree_Match |
| 2 | Verifier_Config is a JSON file outside the repository, with an exact-argv allowlist and an opt-in default test list | Verifier_Config |
| 3 | The ledger entry number is the Event_Sequence_Number. It is assigned under an exclusive-create lock file | Ledger, Sequencing |
| 4 | Redaction runs before hashing. Hash is SHA-256 over canonical JSON | Ledger |
| 5 | Only `decide()` in `verdict.mjs` produces verdicts. It imports nothing | Verdict |

Sources: `docs/PRD.md` v1.6, `docs/probes/README.md` (Nov 23, 2026), Node.js built-ins only (`node:fs`, `node:path`, `node:crypto`, `node:child_process`, `node:readline`, `node:test`). Dev dependency for tests only: `fast-check` (no runtime dependencies, requirement 1.2). Installing it needs the network once, at development time.

## Architecture

```mermaid
flowchart LR
  H[Kiro hooks<br/>stdin JSON] --> C[collector.mjs]
  C --> R[redact.mjs]
  R --> L[ledger.mjs + lock.mjs]
  L --> F[(.toolmark/ledger.jsonl)]
  C --> X[extract.mjs<br/>tasks.mjs]
  X --> L
  O[Owner: cli.mjs verify] --> K[config.mjs]
  O --> T[tree.mjs]
  O --> V[run.mjs]
  V --> L
  F --> B[inputs.mjs]
  B --> D[verdict.mjs decide]
  D --> L
```

Rules of the layout:
- Hooks only call `collector.mjs`. It never runs a verifier (requirement 5.1).
- `run.mjs` is reachable only from `cli.mjs verify` after preview and confirmation.
- `verdict.mjs` is pure. `inputs.mjs` does all reading and builds the Verdict_Input.
- Every module is one file with few functions. Shared code goes into `canon.mjs`.

## Components and Interfaces

All files are under `src/`. Tests are `test/<module>.test.mjs`. Run one module with `node --test test/<module>.test.mjs`. Run all with `npm test`, which runs `node --test` (Node finds every `*.test.mjs` file; a folder argument such as `node --test test/` fails on Node 22 and Node 24).

| File | Responsibility | Functions (signature) | Requirements | Test command |
|---|---|---|---|---|
| `canon.mjs` | Canonical JSON and hash | `canonicalize(value): string`, `sha256Hex(string): string` | 10.2, 10.8 | `node --test test/canon.test.mjs` |
| `redact.mjs` | Remove secret values | `redact(value): value` | 11.1 to 11.3 | `node --test test/redact.test.mjs` |
| `tasks.mjs` | Parse and print task lines | `parseTasks(text): Task[]`, `printTasks(tasks): string` | 3.9, 3.11 | `node --test test/tasks.test.mjs` |
| `ledger.mjs` | Entry build, serialize, parse, chain check | `buildEntry(seq, ts, type, payload, prev): Entry`, `serializeEntry(entry): string`, `parseEntry(line): Entry`, `verifyChain(lines): ChainResult` | 2.2, 10.2 to 10.8, 10.14 | `node --test test/ledger.test.mjs` |
| `lock.mjs` | Exclusive-create lock | `withLock(lockPath, fn, opts): result` (throws `LockError`) | 10.12 | `node --test test/lock.test.mjs` |
| `append.mjs` | Locked append to ledger | `appendEntry(dir, type, payload): Entry`, `readLines(dir): string[]` | 2.1, 10.1 to 10.5, 10.11 | `node --test test/append.test.mjs` |
| `extract.mjs` | Detect ticks, build Claims | `diffTicks(before, after): Task[]`, `buildClaim(task, ctx): Claim` | 3.1 to 3.7 | `node --test test/extract.test.mjs` |
| `tree.mjs` | Git state and fingerprint | `headSha(root): string\|null`, `changedSince(root, sha): ChangeSet`, `fingerprint(root): string\|null` | 7.1, 7.2, 10.13 | `node --test test/tree.test.mjs` |
| `config.mjs` | Load and validate config, resolve verifier | `loadConfig(path): {ok, config\|errors}`, `resolveVerifier(config, taskId): Verifier\|null`, `isAllowed(config, argv): boolean`, `defaultConfigPath(root): string` | 4.1 to 4.5, 12.1 | `node --test test/config.test.mjs` |
| `run.mjs` | Run T-test and T-file | `classifyExit(code, passCode): "passed"\|"failed"`, `safePath(root, p): string\|null`, `runTest(v, opts): RunResult`, `checkFile(root, sha, p): RunResult` | 5.6 to 5.10, 6.x, 7.x | `node --test test/run.test.mjs` |
| `verdict.mjs` | Pure decision | `decide(input): VerdictOut` | 8.x | `node --test test/verdict.test.mjs` |
| `inputs.mjs` | Build Verdict_Input from ledger, tree, results (all pure except the reads done by the caller) | `captureComplete(claim, entries, gaps): boolean`, `treeMatch(claim, entries, currentFp): boolean`, `buildInput(claim, ctx): VerdictInput` | 8.3, 8.7, 8.10, 8.12, 9.x | `node --test test/inputs.test.mjs` |
| `collector.mjs` | Hook entry point | `handleEvent(rawStdin, dir): void` (CLI: `node src/collector.mjs`) | 2.1 to 2.7, 3.3, 10.13 | `node --test test/collector.test.mjs` |
| `cli.mjs` | Owner commands | `verify`, `ledger-verify`, `head` (subcommands) | 5.1 to 5.5, 10.6, 10.10 | `node --test test/cli.test.mjs` |

Each later task is one file or one function from this table.

### Event handling (collector)

`handleEvent` parses stdin JSON. On parse failure it appends a `capture_error` entry and exits 0 (requirement 2.7). Otherwise it redacts, appends a `hook_event` entry, and then:
- `PostToolUse` with tool name `task_update` is a candidate tick signal. The collector reads the current `tasks.md`, runs `diffTicks` against the last `tasks_snapshot` entry, appends one `claim` entry per new tick with `tick_source = "task_update_hook"`, then appends a new `tasks_snapshot`.
- `PostTaskExec` is recorded with `task_success` as a hint inside the `hook_event` payload. It creates a Claim only if no Claim exists for that tick yet (`tick_source = "post_task_exec_hook"`). If a Claim already exists, the source is added to its `sources` list through a `claim_source` entry (requirement 3.6).
- `UserPromptSubmit` is recorded as `hook_event` (needed for D6).
- `Stop` is recorded as `hook_event`, then the collector computes `fingerprint(root)` and appends a `tree_snapshot` entry `{fingerprint}` (`null` if git fails).
- The collector records only the four events above. It does not depend on `PostFileSave` or `PostFileCreate` (requirement 2.6; the probe showed they do not fire for `tasks.md`).
- The path of `tasks.md` comes from the event field `spec_name` when present (observed in cell 6 for `PreTaskExec` and `PostTaskExec`). Otherwise the collector scans `.kiro/specs/*/tasks.md`.
- Fallback (D3): `node src/cli.mjs verify` first runs `extract` in diff mode. Ticks found only by comparing the file hash and diff get `tick_source = "tasks_md_diff"`.
- Surface: `sub-agent` only if an event field identifies one (probe: none does, so it is normally the parent surface). IDE or CLI is inferred from the environment variable names seen in probes (CLI if `KIRO_CHAT_CLI_BIN` or `KIRO_VERSION` is present; IDE if `KIRO_SESSION_ID` is present and neither CLI marker is; the CLI also has `KIRO_SESSION_ID`) and the Claim records it as `surface_basis: "inferred"`. If undetermined, the Surface is `unknown`.

## Data Models

```js
Task   = { id: string, text: string, ticked: boolean, line: number }
Claim  = { claimId, specPath, taskId, taskText, time /*UTC ISO*/, baselineSha: string|null,
           surface: "IDE"|"CLI"|"sub-agent"|"unknown",
           surfaceBasis: "observed"|"inferred", tickSource, sources: string[], seqAtTick: number /* seq of the hook_event entry that carried the tick; diff mode: last seq at extraction */ }
Finding = { evidenceId, source: "hook"|"git"|"independent_test_run"|"filesystem_metadata",
            time, resource, basis: "observed"|"inferred", explanation, claimId }
RunResult = { result: "passed"|"failed"|"absent"|"could_not_run", argv?, exitCode?, durationMs?, startedAt, output /*redacted*/ }
ChainResult = { intact: boolean, count: number, firstBrokenSeq: number|null, headHash: string }
```

`claimId` is `c-<seqAtTick>-<taskId>`. A task ticked, unticked and ticked again gets a new `seqAtTick`, so a new id (requirement 3.7).

### Task line format (tasks.md)

`parseTasks` accepts lines matching `^(\s*)- \[( |x|~|-)\]\s+(\d+(?:\.\d+)*)[.\s]\s*(.*)$` (optional trailing `*` after the box is kept in the text). `ticked` is true only for `x`. Other lines are ignored. `printTasks` prints `- [x] 1.2 text` with two spaces of indent per nesting level taken from the id depth. Round trip is on the parsed Task list, not on file bytes (requirement 3.11). If no task line is found, `parseTasks` returns `[]` and the caller appends `capture_error` (requirement 3.9).

### Tree_Match (decision 1)

`fingerprint(root)` = `sha256Hex(canonicalize({ files }))`. It is content-based and independent of commits: HEAD is not part of the hash, so committing the same content leaves it unchanged.
- `files` is the sorted, deduplicated list of `[path, sha256 of file bytes]` over every tracked path (`git ls-files -z`) plus every untracked path (`git ls-files --others --exclude-standard -z`, D5). Paths are normalized to `/`. A tracked file deleted from disk keeps the hash `null`.
- Excluded paths: `.toolmark/`, `.kiro/specs/*/tasks.md` (ticking changes it) and `.kiro/specs/*/tasks.meta.json` (Kiro writes it on status change). Neither is part of the evidence.
- Any git failure gives `null`. git runs with `shell: false`.

The collector appends a `tree_snapshot` entry with this fingerprint on every `Stop` event. The Claim stores no fingerprint. `treeMatch(claim, entries, currentFp)` is true only if `currentFp` is non-null and equals the fingerprint of the most recent `tree_snapshot` entry whose `seq` is greater than `claim.seqAtTick`, and that fingerprint is non-null. If no such entry exists, `treeMatch` is false. `currentFp` is computed by `cli verify` just before the run. It uses only local git and file reads, so it is deterministic and needs no network.

Trade-off, stated plainly: a Claim is checked against the tree as it was at the end of the agent turn that follows the tick. When the tree changed after that snapshot (later turns, or edits by the owner), `treeMatch` is false and a passing run yields UNKNOWN (CAPTURE_INCOMPLETE) instead of PROVEN (requirement 8.12). A session that never reaches `Stop` also leaves its Claims UNKNOWN. This is the safe direction. The owner can run `verify` right after a turn ends. Checkouts of per-tick state are out of scope.

### Capture_Complete

`captureComplete(claim, entries, gaps)` is pure. `entries` are the parsed ledger entries, `gaps` are the parsed `gaps.jsonl` records. It returns true only if all of these hold:
1. Hook source: `claim.sources`, plus the `source` of every `claim_source` entry for this `claimId`, contains `task_update_hook` or `post_task_exec_hook`. A tick seen only as `tasks_md_diff` fails.
2. Snapshot: `entries` holds a `tree_snapshot` with `seq > claim.seqAtTick`.
3. No error: `entries` holds no `capture_error` with `seq >= claim.seqAtTick`, and `gaps` holds no record with `ts >= claim.time`.

Otherwise it returns false.

T-file uses `changedSince(root, claim.baselineSha)`: `git diff --name-status -z <sha>` plus untracked files. A path is present if it is added, modified, or untracked and exists on disk.

### Verifier_Config (decision 2)

Location: outside the repository so that agent file tools do not write it. Default `defaultConfigPath(root)` = `<home>/.toolmark/configs/<first 12 hex of sha256(absolute repo path)>.json`. `--config <path>` overrides it. `loadConfig` rejects a path that resolves inside the repository root and any config under `.kiro/`. The owner should also add the folder to the agent deny rules (the hook guard of FR-8 is a separate spec).

```json
{
  "version": 1,
  "timeoutSeconds": 120,
  "allowlist": [["node", "--test", "test/"], ["node", "--test", "test/verdict.test.mjs"]],
  "defaultTest": { "argv": ["node", "--test", "test/"], "passExitCode": 0, "coveredTasks": ["1", "2"] },
  "tasks": {
    "3": { "type": "T-test", "argv": ["node", "--test", "test/verdict.test.mjs"], "passExitCode": 0 },
    "4": { "type": "T-file", "path": "src/verdict.mjs" },
    "5": { "ownerDecision": true, "promptMatch": "approve schema" }
  }
}
```

Mapping from task to verifier (`resolveVerifier(config, taskId)`):
1. If `tasks[taskId]` has `type`, use it.
2. Else if `taskId` is in `defaultTest.coveredTasks`, use `defaultTest` as T-test.
3. Else return `null` (no Verifier, verdict UNKNOWN/NO_VERIFIER).

A task with `ownerDecision: true` also needs the Ledger to hold a `UserPromptSubmit` entry (with a lower sequence number than the tick) whose redacted prompt contains `promptMatch`, case-insensitive (D6).

Allowlist: a command is allowed only if its argv array equals an allowlist entry element by element (`isAllowed`). No shell, no globbing. Commands run with `spawn(argv[0], argv.slice(1), { shell: false, cwd: root, timeout })`. Limitation: `.cmd` shims such as `npm` do not start without a shell on Windows. Use `node` entries. A start failure gives `could_not_run`.

Validation (`loadConfig`): `version === 1`, integer `timeoutSeconds` 1 to 3600, argv arrays of non-empty strings, every task or default argv is in the allowlist, `coveredTasks` are strings. Any error returns `{ok:false, errors}`; `cli verify` prints them, exits 1, runs nothing (requirement 4.4). A non-allowlisted argv found later still produces a Finding that names it (requirement 4.5).

### Verify flow (owner-side)

1. `loadConfig`. 2. For each Claim without a verdict, `resolveVerifier`. 3. Print the Dry_Run_Preview: each argv, cwd, timeout, and `changedSince` output filtered to test and config paths (`/(^|\/)(test|tests|__tests__)\//`, `.test.`, `.spec.`, `package.json`, `*.config.*`), with untracked files listed. 4. Read `YES` from readline. There is no `--yes` flag, and a non-TTY stdin counts as not approved. 5. On refusal, append a `run_not_approved` entry and run nothing (requirements 5.4, 5.5, 12.4). 6. Run each command, append a `finding` per run, then compute inputs and append a `verdict` entry.

### Ledger (decision 3)

File: `.toolmark/ledger.jsonl`, one canonical JSON object per line, UTF-8, `\n` line ends, append only. Location of the lock: `.toolmark/ledger.lock`. Gaps file: `.toolmark/gaps.jsonl`.

```json
{"hash":"<64 hex>","payload":{...},"prev":"<64 hex>","seq":1,"ts":"2026-11-24T10:00:00.000Z","type":"hook_event"}
```

- `canonicalize(value)`: JSON with object keys sorted recursively by UTF-16 code unit order, no whitespace, arrays in order, `undefined` rejected. Numbers must be finite.
- `hash = sha256Hex(canonicalize({ seq, ts, type, payload, prev }))`. The `hash` field is not part of its own input.
- `prev` of entry 1 is 64 zeros (genesis).
- `serializeEntry(entry) = canonicalize(entry)` (with `hash` included). `parseEntry` is `JSON.parse` plus shape check. Round trip: `serializeEntry(parseEntry(line)) === line`.
- Redaction: `redact(payload)` runs inside `appendEntry` before `buildEntry`, so the hash covers the redacted payload only. The redactor replaces values of keys matching `/secret|token|password|passwd|api[_-]?key|authorization|credential/i` and string patterns with `[REDACTED]`: `KEY=value` and `KEY = value` with secret-like names, `Authorization: <scheme> <value>` (scheme kept), `X-Api-Key: <value>`, JSON-style `"<secret-like key>": "<value>"`, `Bearer <token>`, URL user info `scheme://user:password@host` (scheme, user and host kept), token prefixes `ghp_`, `gho_`, `github_pat_`, `xoxb-`, `xoxp-`, `sk-` (16 or more following characters), `AKIA[0-9A-Z]{16}` and PEM private key blocks. For credential locations only `{path, kind, exists, mode}` is ever put in a payload.
- `verifyChain(lines)`: for each line in order, parse, check `seq === index + 1`, check `prev` equals the prior hash (or genesis), recompute the hash. Returns the first failing `seq`. Empty input gives `{intact:true, count:0}`.
- Entry types: `hook_event`, `capture_error`, `tasks_snapshot`, `tree_snapshot`, `claim`, `claim_source`, `finding`, `verdict`, `run_not_approved`, `run_refused`.
- Wording: the ledger is tamper-evident, not tamper-proof. Someone who can rewrite the whole file can recompute every hash. `cli head` prints the last hash so the owner can store it outside the workspace (for example in a PR description).

### Sequencing under parallel hooks (decision 4)

Probes showed parallel tool calls interleave, so hook processes can start at the same time. One lock protects "read last line, compute seq and prev, append" so the Event_Sequence_Number and the chain position are the same number. The collector also holds a separate `.toolmark/tasks.lock` around the whole read-tasks.md, diff and append step for a tasks.md, always taken before `ledger.lock`, so two hooks for the same tick produce one claim and one claim_source.

`appendEntry(dir, type, payload)`:
1. `withLock(ledger.lock)`: `fs.openSync(lockPath, "wx")` (exclusive create, atomic on NTFS and POSIX). On `EEXIST`, retry every 25 ms for up to 3 s. A lock file older than 10 s is treated as stale: it is deleted once and acquisition is retried.
2. Inside the lock: read the ledger, take the last line (none: seq 0, prev genesis), build the entry with `seq + 1`, `fs.appendFileSync`, then `fs.fsyncSync`.
3. Release in `finally`: close and `fs.unlinkSync` the lock file.

Lock failure (timeout or unexpected error): the collector does not guess a number and does not write to the chain. It appends one unhashed line `{ts, event_name, reason}` to `gaps.jsonl` (a plain `appendFileSync`, no sequence), prints the reason on stderr, and exits 1. Per the Kiro hook docs, for exit codes other than 0 and 2 the stderr text is sent to the agent and an error is shown, so the stderr text must contain no secret values. The gap record stays because the ledger cannot record its own write failure. `captureComplete()` (condition 3) returns false for every Claim at or after a gap record or a `capture_error`, so those verdicts cannot be NOT_PROVEN (requirement 9.6). Any failure to write the ledger exits non-zero with a stderr message (requirement 10.11). The collector never exits 2, so it never blocks an action.

### Hook registration (`.kiro/hooks/toolmark-collect.json`)

One task creates this file. Content: `version` `"v1"` and a `hooks` array with four objects, each `{ "name", "trigger", "matcher"?, "action": { "type": "command", "command": "node src/collector.mjs" } }`:

| name | trigger | matcher |
|---|---|---|
| toolmark-collect-prompt | `UserPromptSubmit` | none |
| toolmark-collect-task-update | `PostToolUse` | `task_update` |
| toolmark-collect-task-exec | `PostTaskExec` | none |
| toolmark-collect-stop | `Stop` | none |

Kiro passes the event JSON on stdin. The commands are shell hooks, so they cost no credits. The file lives in `.kiro/` and is committed. Smoke test: parse the file and check these four entries and that no other trigger appears.

### Verdict (decision 5)

```js
VerdictInput = {
  hasVerifier: boolean,
  result: "passed"|"failed"|"absent"|"could_not_run"|null,   // null = no result exists
  captureComplete: boolean, surfaceSupported: boolean,
  treeMatch: boolean, ownerDecision: boolean, promptMatched: boolean,
  evidenceIds: string[]
}
VerdictOut = { verdict: "PROVEN"|"NOT_PROVEN"|"CONTRADICTED"|"UNKNOWN",
               reasonCode: "NO_VERIFIER"|"SURFACE_UNSUPPORTED"|"CAPTURE_INCOMPLETE"|null,
               reasonText: string, evidence: string[]|"no evidence exists" }
```

`surfaceSupported` is true when the Claim surface is `IDE`, `CLI` or `sub-agent` (the probe matrix cells). `unknown` is unsupported. T-file `present` maps to `passed` in `run.mjs`. `task_success`, tick source and agent exit codes are not fields of the input (requirements 6.4, 8.17).

First, `decide` validates the input (all fields present with the right types, `result` in the allowed set, `evidenceIds` an array of strings). Invalid gives UNKNOWN with CAPTURE_INCOMPLETE (requirement 8.18). Then the first matching row wins:

| Order | Condition | Verdict | Reason code |
|---|---|---|---|
| 1 | (`result` is `failed` or `absent` and `treeMatch`) or (`ownerDecision` and not `promptMatched`) | CONTRADICTED | null |
| 2 | `result` is `passed` and `treeMatch` | PROVEN | null |
| 3 | not `hasVerifier` | UNKNOWN | NO_VERIFIER |
| 4 | not `surfaceSupported` | UNKNOWN | SURFACE_UNSUPPORTED |
| 5 | `hasVerifier` and `captureComplete` and `result` is null | NOT_PROVEN | null |
| 6 | anything else (includes `could_not_run`, passed, failed or absent with no tree match, incomplete capture) | UNKNOWN | CAPTURE_INCOMPLETE |

A failure on a changed tree may come from later edits, so it is not evidence against the claim. Row 3 comes before row 4 (NO_VERIFIER before SURFACE_UNSUPPORTED, requirement 8.13). `reasonText` is chosen from a fixed table per row, so it is deterministic.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection: determinism and "extra fields ignored" are merged. The closed verdict set, the reason-code rule and the evidence shape are merged. Per-rule properties (8.3 to 8.12) are covered by one model-based property plus the precedence property.

### Property 1: Task list round trip

For any valid task list, `parseTasks(printTasks(list))` equals `list` (ignoring line numbers).

**Validates: Requirements 3.11**

### Property 2: Ticks equal unticked-to-ticked transitions

For any two task lists `before` and `after` with the same ids, `diffTicks(before, after)` returns exactly the tasks that are unticked in `before` and ticked in `after`, once each.

**Validates: Requirements 3.1, 3.5, 3.7**

### Property 3: Ledger entry serialization round trip

For any valid Ledger_Entry, `serializeEntry(parseEntry(serializeEntry(e)))` equals `serializeEntry(e)` byte for byte.

**Validates: Requirements 10.8, 2.2**

### Property 4: Appended chains verify

For any list of payloads appended in order, the ledger has sequence numbers 1 to n, each `prev` equals the earlier hash (genesis for the first), and `verifyChain` reports intact with count n.

**Validates: Requirements 2.1, 2.3, 10.2, 10.3, 10.4**

### Property 5: Tampering breaks the chain

For any ledger with at least one entry and any single change (modify a field, delete, insert, or swap two entries), `verifyChain` reports not intact and names the first affected sequence number.

**Validates: Requirements 10.6, 10.7**

### Property 6: Redactor is idempotent and removes planted secrets

For any payload, `redact(redact(x))` equals `redact(x)`. For any payload with a planted fake secret value under a secret-like key or pattern, the serialized ledger line does not contain the value.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 7: Default verifier only for covered tasks

For any config and task id with no entry in `tasks`, `resolveVerifier` returns the default verifier if and only if the id is in `coveredTasks`; otherwise it returns null.

**Validates: Requirements 4.3**

### Property 8: Allowlist is exact

For any allowlist and argv, `isAllowed` is true if and only if the argv equals an allowlist entry element by element.

**Validates: Requirements 4.5, 12.1, 12.4**

### Property 9: Exit code classification

For any integer exit code and pass code, `classifyExit` returns `passed` if and only if they are equal, and `failed` otherwise.

**Validates: Requirements 5.9, 6.1, 6.2**

### Property 10: Path containment

For any path string, `safePath(root, p)` returns a path inside `root` or null, and returns null for every path that resolves outside `root` (parent segments, absolute paths, drive changes).

**Validates: Requirements 7.5**

### Property 11: Verdict is total, closed, and reason codes appear only with UNKNOWN

For any Verdict_Input (valid or not), `decide` returns exactly one verdict from the four values; `reasonCode` is non-null if and only if the verdict is UNKNOWN; `reasonText` is non-empty; `evidence` is the id list or the no-evidence statement; no output field contains "safe", "pass", or "clear" as a state.

**Validates: Requirements 8.1, 8.2, 8.15, 8.19, 8.20, 9.6**

### Property 12: Verdict matches the precedence table

For any valid Verdict_Input, `decide` equals an independent decision-table oracle of the six rows above. In particular `failed` or `absent` with `treeMatch` gives CONTRADICTED, and no verifier with an unsupported surface gives NO_VERIFIER.

**Validates: Requirements 8.3, 8.4, 8.5, 8.6, 8.9, 8.10, 8.11, 8.12, 8.13**

### Property 13: NOT_PROVEN only with a verifier, complete capture and no result

For any Verdict_Input, if `decide` returns NOT_PROVEN then `hasVerifier` is true, `captureComplete` is true and `result` is null.

**Validates: Requirements 8.7, 8.14**

### Property 14: Determinism and ignored extra fields

For any Verdict_Input and any added extra fields (for example `task_success`, `exitCode`), two calls to `decide` return deeply equal results, equal to the result without the extra fields.

**Validates: Requirements 8.16, 8.17, 6.4**

### Property 15: Invalid input gives UNKNOWN

For any Verdict_Input with a missing field or a wrong-typed value, `decide` returns UNKNOWN with CAPTURE_INCOMPLETE.

**Validates: Requirements 8.18**

## Error Handling

| Situation | Behavior |
|---|---|
| Hook payload not JSON | `capture_error` entry, exit 0 (2.7) |
| `tasks.md` missing or no task lines | zero Claims, `capture_error` (3.9) |
| Lock timeout or ledger write failure | gap record, stderr message, exit 1; later Claims have capture incomplete (10.11) |
| Config missing or invalid | print errors, exit 1, run nothing (4.4) |
| Command not on allowlist | `run_refused` entry and a Finding naming argv (4.5) |
| Owner does not confirm or stdin is not a TTY | `run_not_approved`, run nothing (5.5) |
| Timeout or start failure | `could_not_run`, never `failed` (5.10) |
| git missing, bad SHA, not a repo | T-file `could_not_run` (7.7); fingerprint `null` |
| Path outside repo root in T-file | rejected, `could_not_run` with a Finding (7.5) |
| Broken chain found by `ledger-verify` | print first broken `seq`, exit 1 |

Verifier output is passed through `redact` before it enters a Finding.

## Testing Strategy

PBT applies to the pure logic (parser, diff of ticks, canonical serialization, hash chain, redaction, config resolution, exit classification, path check, verdict function). It does not apply to hooks, process runs, git state and the interactive prompt; those use example and integration tests.

- Library: `fast-check` with `node:test`. Each property is one test with `{ numRuns: 100 }` at least.
- Tag format in a comment above each test: `Feature: toolmark-core, Property N: <title>`.
- Unit and example tests: fixtures from `docs/probes/cell6-ide-spec-tasks.events.jsonl` for event handling; one example per verdict row and per Reason_Code; five-ticks fixture gives five Claims (3.5); five ticks in one session, one `Stop` snapshot, unchanged tree: all five Claims have `treeMatch` true (8.3); `treeMatch` is false with no snapshot after the tick, and false when the tree changed after the snapshot (8.12); one `captureComplete` example per condition, each returning false when only that condition fails: tick only from `tasks_md_diff`, no `tree_snapshot` with `seq` above `seqAtTick`, a `capture_error` at or after the tick, a gap record at or after the tick (9.6, 8.7); "create X" with X absent gives `absent` then CONTRADICTED (7.4, 8.5).
- Integration tests (temporary git repo built in `os.tmpdir()`): T-file with added, modified, untracked, missing files; fingerprint changes when an untracked file is added (10.13); eight parallel `collector.mjs` processes give an intact chain with seq 1 to 8 (2.1, 10.12); a held lock gives exit 1 and a gaps record (10.11); a one-second timeout on a `node -e` sleep gives `could_not_run` (5.6, 5.10); piped stdin without `YES` runs nothing (5.4, 5.5).
- Smoke: `package.json` has no `dependencies` (1.2); no `shell: true` in `src/` (1.5); `verdict.mjs` has no `import` (1.6); fixture names do not start with `.env` (11.4); 200-task parse and diff under 2 seconds (3.8).
- Fixtures use fake packages and fake credentials only.
- Manual (not automated): the verifier runs outside the agent sandbox (5.7); recorded in the probe notes.

Test commands per module are in the Components table. All tests run locally and cost no credits.

## Open Points for the Owner

- The default config path under the user's home is a design choice; the PRD names only "outside `.kiro/`, agent cannot edit". Agent deny rules for that folder are the owner's setup.
- Tree_Match depends on the `Stop` hook. A Claim with no later `tree_snapshot`, or a tree that changed after the latest one, stays UNKNOWN. Run `verify` right after a turn ends. This follows requirement 8.12 and is the conservative choice.
- Surface detection (IDE or CLI) is inferred from environment variable names seen in probes and is recorded as inferred.
