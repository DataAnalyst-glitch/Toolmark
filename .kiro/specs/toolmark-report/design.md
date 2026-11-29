# Design Document

## Overview

Toolmark-report turns the hash-chained Ledger from toolmark-core into a report that an owner or a pull request reviewer can read in one page. One pure function builds a `Report_Model` from the Ledger lines. Two renderers write the same model as a Markdown file and as one self-contained HTML file. The same spec adds the CI workflow, the `verify` summary line and hint, the additive `testsChanged` field, `npm run demo` with a tamper step, the pull request template and one `fileMatch` steering file. Scope: PRD FR-5, FR-6, FR-9, D1, D5, D6, P9, T4 and requirements 1 to 22 of this spec. Nothing outside those requirements is designed here.

Key decisions:

1. **One model, two renderers.** `buildModel` is the only place that reads the Ledger. `markdown.mjs` and `html.mjs` only format the model. A fact in one file cannot be missing from the other unless a renderer drops it, and a test compares fact sets (Requirement 14).
2. **Position-based trust.** On a broken chain, an entry is trusted only if its line position is below the first broken sequence number. Stored `seq` fields on later lines are never used for ordering or trust.
3. **Fixed_Text lives in one module** (`src/report/text.mjs`). Tests render a neutral Ledger and scan the output, and scan the registry itself. Ledger values are passed as separate segments so that escaping touches only Ledger values.
4. **Facts are identified by layout.** HTML elements carry `data-fact` and `data-scope`. The Markdown_Report has no markers of any kind: it has a fixed layout (fixed section headings, fixed row labels in each case-file table, fixed table columns), and `extractFactsMd` identifies each fact by heading text and row label. Two small extractors in `facts.mjs` return comparable sets.
5. **One shared Open_Items function** (`summary.mjs`) is used by the report, the Open_Items_Line, the `report` output and the `verify` summary line, so the number N is computed in one place.
6. **One Palette object** generates the inline CSS and the SVG colors. The contrast test reads the same object and then parses the generated HTML to prove no other color is used.
7. **`testsChanged` stores the preview lines.** `verify` computes the changed test and config list once per baseline SHA, prints it in the Dry_Run_Preview, and writes the same list, with the status of each file, into each `finding` entry.
8. **Demo fixtures are generated from a plain source file** and checked in. A test rebuilds the chain from the source and compares bytes, so the fixture cannot drift.

Research summary (sources named from the specifications and docs; not re-fetched in this session unless stated):

- WCAG 2.1 defines relative luminance and the contrast ratio `(L1 + 0.05) / (L2 + 0.05)` ([W3C WCAG 2.1, relative luminance](https://www.w3.org/TR/WCAG21/#dfn-relative-luminance)). The Contrast_Test implements that formula. The ratios in this document were computed with it on Node v24.15.0 in this session.
- GitHub Flavored Markdown renders raw HTML and extended autolinks (`http://`, `www.`, email) inside text ([GFM spec](https://github.github.com/gfm/)). That is why the Markdown escape function backslash-escapes `<` and `>` and writes autolink-capable values inside code spans. The same spec defines backslash escapes (any ASCII punctuation character can be escaped with a backslash, and backslash escapes do not work inside code spans) and code spans (the opening and closing backtick runs must have equal length; one space is stripped from each side when both sides have one and the content is not only spaces). The design uses those two rules and nothing else from the spec.
- `node --test` with no arguments runs `*.test.mjs` files and any `.mjs` file under a `test/` directory ([Node.js test runner docs](https://nodejs.org/api/test.html)). Fixture files under `test/fixtures/` therefore use `.jsonl` and `.json`, and test helpers have no top-level side effects.
- Kiro steering supports `inclusion: fileMatch` with a `fileMatchPattern` ([Kiro steering docs](https://kiro.dev/docs/steering/), summarized in third-party guides; the exact multi-pattern syntax is checked in the Kiro steering panel in the steering task).
- Facts read from the repository on Nov 30, 2026: a gap record in `.toolmark/gaps.jsonl` is one unhashed JSON line `{ ts, event_name, reason }` written by `src/collector.mjs` when the lock or the ledger write fails; `src/cli.mjs` already reads it with a tolerant `readGaps` and `src/inputs.mjs` (`captureComplete`) treats any gap with `ts >= claim.time` as "capture incomplete".

### Preconditions and assumptions

1. **Precondition (owner decision, Nov 30): findings are appended without undefined values.** `src/canon.mjs` throws on `undefined` values, and `runVerify` used to build a `finding` with `exitCode: run.exitCode` and `argv: run.argv ?? ...`, which are `undefined` for a `could_not_run` result and for a T-file check. That bug is fixed separately, before any task of this spec, in its own commit. This spec assumes that commit exists: findings for T-file and `could_not_run` runs are appended without `undefined` values. No task of this spec changes that code path, and the report has no workaround for it. The only related code is harmless defensive rendering: `buildCase` shows an absent `exitCode`, `argv` or `durationMs` as "not recorded", because a Ledger written by an older version can lack them.
2. **`testsChanged` is never undefined.** The new field is always a list or `null` with a reason (see "Requirement 22: the `testsChanged` field" below).
3. **`gaps.jsonl` is an optional read-only input** of the Report_Command (owner decision, Nov 30). It is not hash-chained. When it is missing, the report works exactly as it does without it.

## Architecture

```mermaid
flowchart LR
  subgraph owner commands
    CLI[src/cli.mjs\nverify, ledger-verify, head, report]
    DEMO[scripts/demo.mjs]
  end
  CLI --> CMD[report/command.mjs]
  DEMO --> MODEL
  CMD --> MODEL[report/model.mjs\nbuildModel]
  CMD --> GAPS[report/gaps.mjs\nparseGaps]
  GAPS --> MODEL
  MODEL --> SUM[report/summary.mjs]
  MODEL --> TERM[report/termination.mjs]
  MODEL --> COV[report/coverage.mjs]
  COV --> DATA[(report/probe-coverage.json)]
  MODEL --> MD[report/markdown.mjs]
  MODEL --> BRD[report/board.mjs]
  BRD --> HTML[report/html.mjs]
  MODEL --> HTML
  PAL[report/palette.mjs] --> HTML
  PAL --> BRD
  TXT[report/text.mjs\nFixed_Text, segments, escapes] --> MD
  TXT --> HTML
  TXT --> MODEL
  MD --> WR[report/write.mjs]
  HTML --> WR
  CLI --> SUM
```

Data flow for `report` and for the demo:

```mermaid
flowchart TD
  A[ledger.jsonl lines\nreadLines or fixture file] --> B[verifyChain: intact, firstBrokenSeq, headHash]
  A --> C[withPositions: parseEntry per line, seq = line position]
  C --> D[currentClaims by Task_Key, latest claim wins]
  D --> E[link entries per claim: byClaim index, tick event, first tree_snapshot]
  B --> F[buildModel: Report_Model]
  E --> F
  G[probe-coverage.json] --> F
  GP[.toolmark/gaps.jsonl lines\noptional, read-only, not hash-chained] --> GQ[parseGaps: records and unreadable-line count]
  GQ --> F
  F --> H[renderMarkdown]
  F --> I[renderHtml with board.mjs and palette.mjs]
  H --> J[writeFilesAtomic: LF, temp file, rename]
  I --> J
  J --> K[.toolmark/report.md and report.html\nor docs/demo/report.md and report.html]
  F --> L[Open_Items_Line printed to stdout]
```

Rules:

- All new report code is under `src/report/`. Every module is one concern and exports few functions.
- Report modules import only `node:` built-ins and these existing modules: `../ledger.mjs` (`parseEntry`, `verifyChain`), `../append.mjs` (`readLines`), `../redact.mjs` (`redact`). Only `report/command.mjs` reads files (the Ledger through `readLines`, `.toolmark/gaps.jsonl` and the probe data file through `node:fs`, read-only); every other report module is pure. They never import `tree.mjs`, `run.mjs`, `config.mjs`, `child_process` or any network module (Requirements 2.3, 2.4, 2.6, 20.2 to 20.4). A smoke test checks the import lists.
- `src/commands.mjs` is a new two-line module that exports `COMMANDS`, the list of owner commands. `cli.mjs` and `report/command.mjs` both import it, so the CLI help, the usage message and the `toolmark init` mention rule (Requirement 15.5) read one list and there is no import cycle.
- No `shell: true` anywhere (the existing smoke test scans `src/` recursively and covers `src/report/`). The existing smoke test also rejects the quoted literals `"safe"`, `"pass"` and `"clear"` in `src/`, so the forbidden-word lists are regular expressions in tests, never quoted words in `src/`.
- Sorting uses explicit numeric or code-unit comparisons, never `localeCompare`. No object keyed by task ids is iterated (numeric-looking keys reorder); Maps and arrays are used. No clock, locale, absolute path or environment value enters a report file.

## Components and Interfaces

### Module list

| File | Concern | Exports |
|---|---|---|
| `src/commands.mjs` | owner command names | `COMMANDS` |
| `src/report/text.mjs` | Fixed_Text registry, segments, escape functions | `T`, `f`, `v`, `plain`, `renderSegs`, `oneLine`, `escapeHtml`, `unescapeHtml`, `escapeMd`, `codeSpanMd`, `visibleMd`, `normalizeNl`, `allFixedText` |
| `src/report/gaps.mjs` | parse `gaps.jsonl` lines (pure) | `parseGaps` |
| `src/report/summary.mjs` | parse with positions, Task_Key selection, Open_Items, lines | `withPositions`, `currentClaims`, `summarize`, `nextStep`, `openItemsLine`, `verifySummaryLine`, `VERDICTS`, `REASON_CODES` |
| `src/report/termination.mjs` | Termination_Status pure function | `terminationStatus` |
| `src/report/coverage.mjs` | probe data load and validation, coverage rows | `loadCoverageData`, `validateCoverageData`, `buildCoverage`, `SURFACES`, `STATUSES` |
| `src/report/probe-coverage.json` | probe classifications (data) | none |
| `src/report/model.mjs` | Report_Model builder | `buildModel` |
| `src/report/facts.mjs` | fact registry, fixed Markdown layout table (headings, row labels, columns) and two extractors | `FACTS`, `MD_LAYOUT`, `extractFactsMd`, `extractFactsHtml`, `factKey` |
| `src/report/markdown.mjs` | Markdown renderer (uses `MD_LAYOUT` for every heading and label) | `renderMarkdown` |
| `src/report/palette.mjs` | Palette, contrast function, CSS generator | `PALETTE`, `PAIRS`, `contrastRatio`, `buildCss` |
| `src/report/board.mjs` | evidence board layout, SVG, Board_Table rows | `layoutBoard`, `renderBoardSvg` |
| `src/report/html.mjs` | HTML renderer | `renderHtml` |
| `src/report/write.mjs` | LF check, atomic write | `assertLf`, `writeFilesAtomic` |
| `src/report/command.mjs` | `report` command | `runReport` |
| `scripts/demo.mjs` | `npm run demo` | none (script) |
| `scripts/build-fixture-ledger.mjs` | build the Fixture_Ledger from its source | `buildLines`, main |

Existing modules change only in `src/cli.mjs` (listed in "CLI wiring") and a new `COMMANDS` import.

### text.mjs: Fixed_Text and segments

`T` is one frozen object. Plain entries are strings. Entries that need numbers are small functions that return strings. Nothing in `markdown.mjs`, `html.mjs`, `board.mjs`, `summary.mjs` or `model.mjs` contains prose; they refer to `T`. `allFixedText(commands)` returns every string in `T`, calling each function with neutral numeric arguments, so tests can scan it.

A **segment list** is an array of `["f", fixedText]` or `["v", ledgerValue]` pairs, built with `f(
text)` and `v(ledgerValue)`. `renderSegs(segs, target)` (`target` is `"html"`, `"md"` for text outside a table, or `"mdCell"` for text inside a table cell) calls `escapeHtml`/`escapeMd` only on `"v"` entries, leaving `"f"` entries untouched; this is how the design keeps "escape Ledger values" and "Fixed_Text is never escaped away" true at once (Requirements 9.4, 9.6). `oneLine(segs)` joins the raw (unescaped) text for the plain-text Open items section (Requirement 6.4).

```js
const T = Object.freeze({
  openItemsHeading: "Open items",
  caseFile: "Case file",
  examination: "Examination",
  causeOfVerdict: "Cause of verdict",
  noEvidence: "no evidence exists",
  noRunRecorded: "no run recorded",
  afterBreak: "after the break: not trusted",
  testsChangedLabel: "recorded at verify time",
  testsChangedMissing: "not recorded (finding predates this field)",
  testsChangedNull: (reason) => `not determined (${reason})`,
  openItemsLine: (n, counts, head) =>
    `Open items before merge: ${n}  PROVEN=${counts.PROVEN} NOT_PROVEN=${counts.NOT_PROVEN} ` +
    `CONTRADICTED=${counts.CONTRADICTED} UNKNOWN=${counts.UNKNOWN}  head ${head}`,
  coverageLine: (n, m) => `verification coverage ${n} of ${m} tasks`,
  zeroConfig: (m) => `coverage 0 of ${m}: no verifier configured`,
  notTested: "Not tested in this project",
  // ... one entry per heading, label, hint and template line used by markdown.mjs, html.mjs, board.mjs, summary.mjs
});
```

### summary.mjs: Task_Key, Current_Claim and Open_Items

```js
// withPositions(lines) -> { entries, intact, firstBrokenSeq, headHash }
// entries: [{ pos, trusted, type, payload }], pos is the 1-based line position (never the stored seq field).
// trusted = intact || pos < firstBrokenSeq. Parse failure at line i stops trust at i (matches verifyChain).
function withPositions(lines) { /* ... */ }
```

`currentClaims(entries)` groups `claim` entries by `Task_Key = specPath + "\u0000" + taskId` (the NUL separator cannot appear in either field because JSON strings from `canonicalize` never contain an unescaped control character once parsed; `specPath` is a POSIX repo-relative path and `taskId` is a dotted-digit task id). Within a group the entry with the highest `pos` is the Current_Claim; the rest, in ascending `pos`, are the Claim_History. Position, not the stored `seqAtTick`, decides "highest" so a broken, renumbered tail is still ordered correctly.

`summarize(entries)` returns, per Task_Key: the Current_Claim, its Claim_History, its Claim_Verdict (the last `verdict` entry with that `claimId`, or `null`), and `openAfterBreak` (true when the claim or its verdict entry has `pos >= firstBrokenSeq`). An Open_Item is: `verdict === null`, or `verdict.verdict !== "PROVEN"`, or (`!intact && openAfterBreak`). `summarize` returns `{ items, counts, n, m }` where `counts` has all four Verdict keys (missing verdict counts as `UNKNOWN`, matching the Case_File_Card display rule in Requirement 2.9/5.3) and `n` is the Open_Item count. `m` is the number of Current_Claims. This single function backs Requirement 6.5, 6.6 and 21.3.

`nextStep(item)` returns the fixed text for one Open_Item, by a small table:

| Condition | Next step |
|---|---|
| no Claim_Verdict | "run verify" |
| verdict `CONTRADICTED` | "fix the failure and run verify" |
| verdict `UNKNOWN`, reasonCode `NO_VERIFIER` | "add a verifier" |
| verdict `UNKNOWN`, reasonCode `SURFACE_UNSUPPORTED` | "capture this surface or add a T-file verifier" |
| verdict `UNKNOWN`, reasonCode `CAPTURE_INCOMPLETE` | "re-run verify after the next turn ends" |
| verdict `NOT_PROVEN` | "run verify" |
| `openAfterBreak` and verdict `PROVEN` | "check the ledger (`ledger-verify`) and re-run verify" |

`openItemsLine(summary, headHash)` and `verifySummaryLine(summary)` both call `T.openItemsLine`; `verifySummaryLine` additionally calls `nextStep` on the first Open_Item in ascending Case_Number order (the order defined in Requirement 5.1, computed in `model.mjs` and passed in, or recomputed identically here from `pos` ascending, since both orders are "ascending Claim sequence number" and sequence number is position).

### gaps.mjs: reading `.toolmark/gaps.jsonl`

`gaps.jsonl` is written by `src/collector.mjs` outside the hash chain with a plain `appendFileSync`. The real record shape, from `collector.mjs` (catch block of `handleEvent`) and from the toolmark-core design (Lock failure), is one JSON object per line:

```json
{ "ts": "2026-01-01T00:00:00.000Z", "event_name": "PostToolUse", "reason": "Error EEXIST" }
```

`ts` is `new Date().toISOString()`, `event_name` is the hook event name, `reason` holds only the error class and code (never payload data).

`parseGaps(lines)` is pure (the caller reads the file) and returns `{ present, records, unreadable }`:

- `present` is `false` when the caller found no file (ENOENT); then `records` is `[]` and `unreadable` is `0`, and the report is byte-identical to a report built without the feature.
- Empty lines (after trimming a trailing `\r`) are skipped and not counted.
- A line is a valid record when it parses as a JSON object whose `ts` is a string of the form `YYYY-MM-DDTHH:mm:ss.sssZ` (the `toISOString` shape, so that string comparison orders records and Ledger timestamps), and whose `event_name` and `reason` are strings. Every other non-empty line (not JSON, not an object, missing or wrongly typed field) is **ignored and counted** in `unreadable`. `parseGaps` never throws.
- `records` keep file order. Each record gets `index` (1-based among valid records) and its three fields as `["v", ...]` segments (they pass through `redact()` and the escape functions like any other file value).
- If the file exists but cannot be read (permission, directory in its place), `command.mjs` passes `{ unreadableFile: true }` instead of lines; the report shows the fixed text "gaps.jsonl could not be read" and still writes. It never crashes and never treats the unreadable file as "no gaps".

**Trust label.** `gaps.jsonl` is not hash-chained, so anyone with write access can add, edit or remove a line without `ledger-verify` noticing. Every fact that comes from it is shown with the fixed label **"from gaps.jsonl (not chain-checked)"**, in both files. A gap record is only ever used to forbid `COMPLETED` (it can add doubt, never confidence), so an edited gap file cannot make a claim look better.

### termination.mjs: Termination_Status

Pure function `terminationStatus(group, entries, gaps)`. `group` is the list of Current_Claims that share one Surface; `entries` are the positioned Ledger entries; `gaps` is the `parseGaps` result. Never guess: a value other than UNKNOWN is returned only when the Ledger data shows it.

**Window.** The window of a group starts at its earliest Claim and has no upper bound, which mirrors `captureComplete` in toolmark-core (`capture_error` with `seq >= seqAtTick`, gap with `ts >= claim.time`). A `capture_error` entry is in the window when its position is at or after the earliest Claim's position. A gap record is in the window when its `ts` (string comparison) is at or after the `ts` of the earliest Claim's Ledger entry. Both checks run on every entry, including entries after a chain break (extra doubt only).

**Markers.** toolmark-core records no Ledger entry that states that a run was terminated or failed (`task_success`, `capture_error` and a gap record are not such statements: they say Toolmark's capture failed, not that the session did). `termination.mjs` therefore exports `TERMINATION_MARKERS = { TERMINATED: [], FAILED: [] }`, lists of Ledger entry types that a later spec may add (for example a gate block or an owner stop). Today both lists are empty, so TERMINATED and FAILED are never returned for a toolmark-core Ledger. A later spec adds a type to the list in the same commit that makes the collector write it.

Rule table, checked in this order; the first matching row wins:

| Order | Value | Rule |
|---|---|---|
| 1 | `TERMINATED` | A Ledger entry of a type listed in `TERMINATION_MARKERS.TERMINATED` lies in the window and names a Claim of the group (today: never). |
| 2 | `FAILED` | Same, for `TERMINATION_MARKERS.FAILED` (today: never). |
| 3 | `UNKNOWN` (blocked) | At least one `capture_error` entry or one gap record is in the window. COMPLETED and PARTIAL are forbidden; the status is UNKNOWN with the text "no event recorded". The blocking entries are not hidden: they appear in the "Capture gaps" part of the report (gap records with the trust label) and in the Examination of the Claims they follow. |
| 4 | `COMPLETED` | Every Claim of the group has a Claim_Verdict, none of the group's Claims or Claim_Verdicts lies after a chain break, and a `tree_snapshot` entry exists with a position greater than the position of every Claim of the group (the turn-end snapshot that the collector writes on `Stop`). Shown with the Ledger positions of the last Claim and of that snapshot. `task_success` is never read (Requirement 8.4). |
| 5 | `PARTIAL` | At least one Claim of the group has a Claim_Verdict and at least one has none. Shown with the positions of the Claims that have a verdict. |
| 6 | `UNKNOWN` | Every other case, including an empty group. Shown with the text "no event recorded". |

The function returns `{ status, positions, blockedBy }`. `positions` is the list of Ledger positions used (empty for every UNKNOWN row, which is why the text "no event recorded" is shown there, Requirement 8.5). `blockedBy` holds the positions of in-window `capture_error` entries and the indexes of in-window gap records (display only). Requirement 8.6 holds structurally: row 3 precedes rows 4 and 5, so COMPLETED and PARTIAL cannot be returned while a capture error or gap record is in the window.

### coverage.mjs: Surface_Row data

`probe-coverage.json` (committed, one data file, Requirement 7.4):

```json
{
  "version": 1,
  "surfaces": {
    "IDE": { "task hook": "Captured", "tool hook": "Captured", "git": "Captured", "sub-agent hooks": "Captured", "sourceFile": "docs/probes/README.md" },
    "CLI": { "task hook": "Captured", "tool hook": "Captured", "git": "Captured", "sub-agent hooks": "Unknown", "sourceFile": "docs/probes/README.md" },
    "sub-agent": { "task hook": "Captured", "tool hook": "Captured", "git": "Captured", "sub-agent hooks": "Captured", "sourceFile": "docs/probes/README.md" },
    "Web": {},
    "Crew": {}
  }
}
```

`SURFACES = ["IDE", "CLI", "sub-agent", "Web", "Crew"]` (Requirement 7.1, fixed order). `STATUSES = ["Captured", "Not supported on surface", "Not configured", "Not observed", "Unknown"]`. `validateCoverageData` rejects an unknown surface key, an unknown status value, or a missing `version`; `loadCoverageData` throws a typed error the command turns into the Requirement 2.10 message. An empty object for a surface (`Web`, `Crew` above) means every capture source for that surface shows `Not_Tested_Label` (Requirement 7.2). `buildCoverage(data, currentClaimsBySurface)` returns one `Surface_Row` per surface: its per-source statuses (or Not_Tested_Label), its `sourceFile` citation, and the count of Current_Claims on that surface (Requirement 7.5); a trailing fixed sentence (Requirement 7.6) is in `T`, not in this row.

### model.mjs: Report_Model

```js
// buildModel(lines) -> ReportModel (no I/O; lines is already read by the caller)
function buildModel(lines, coverageData, gaps /* parseGaps result */) {
  const { entries, intact, firstBrokenSeq, headHash } = withPositions(lines);
  const summary = summarize(entries);              // from summary.mjs
  const cases = summary.items.map((it) => buildCase(it, entries));
  const coverage = buildCoverage(coverageData, groupBySurface(cases));
  const terminationGroups = groupBySurface(cases).map((g) => ({ surface: g.surface, ...terminationStatus(g.cases, entries, gaps) }));
  const board = cases.length ? layoutBoard(cases, entries) : null;
  return { generatedAtTs: lastTs(entries), intact, firstBrokenSeq, headHash, cases, summary, coverage, terminationGroups, gaps, board, entryCount: entries.length };
}
```

### Report_Model data shape

```js
ReportModel = {
  generatedAtTs: string,           // UTC ts of the last entry; "no claims recorded" path uses null
  intact: boolean,
  firstBrokenSeq: number | null,
  headHash: string,                // Ledger_Head_Hash; 64 zeros when entryCount is 0
  entryCount: number,
  cases: Case[],                   // ascending Claim position; Requirement 5.1
  summary: { items, counts, n, m }, // from summarize()
  coverage: SurfaceRow[],
  terminationGroups: { surface, status, positions, blockedBy }[],
  gaps: { present: boolean, unreadableFile: boolean, unreadable: number,
          records: { index: number, tsSeg: Seg, eventNameSeg: Seg, reasonSeg: Seg }[] },  // all labelled "from gaps.jsonl (not chain-checked)"
  board: BoardLayout | null,
}

Case = {
  caseNumber: number,              // 1-based, ascending position (Requirement 5.1)
  claimId: string, specPath: string, taskId: string, taskTextSeg: Seg,
  verdict: "PROVEN" | "NOT_PROVEN" | "CONTRADICTED" | "UNKNOWN" | null,
  reasonCode: string | null, reasonTextSeg: Seg | null,
  evidenceIds: string[] | "no evidence exists",
  openAfterBreak: boolean,
  run: { argvSeg: Seg, exitCode: number | null, durationMs: number | null } | null,
  baselineSha: string | null, treeFingerprint: string | "no snapshot recorded",
  surface: string, surfaceInferred: boolean,
  testsChanged: { kind: "list", pathsSegs: Seg[] } | { kind: "missing" } | { kind: "null", reasonSeg: Seg },
  evidenceTrail: { pos: number, ts: string, type: string }[],  // ascending pos
  claimHistory: { claimId: string, verdict: string | null, ts: string, ordinal: number }[],
}

Seg = [["f", string] | ["v", string], ...]   // see text.mjs
BoardLayout = { items: BoardItem[], lines: BoardLine[], truncatedCount: number, tableRows: BoardRow[] }
```

`taskTextSeg`, `reasonTextSeg` and `testsChanged` path/reason segments are single-element `[["v", value]]` segments: every Ledger-sourced string passes through `redact()` once more at render time per Requirement 3.11 (it was already redacted at append time; re-redacting is idempotent per the `redact.mjs` header comment and catches a value appended before this spec).

### Report_Model construction rules (traceability for Requirement 3)

- **3.1, 3.2**: `currentClaims` (summary.mjs) groups by Task_Key; the Current_Claim is the highest-position Claim; others become `claimHistory`.
- **3.3**: `verdict`, `reasonCode`, `reasonTextSeg`, `evidenceIds` are copied verbatim from the `verdict` payload; `model.mjs` calls no function from `verdict.mjs`.
- **3.4**: `run` is read from the `finding` entries whose `evidenceId` appears in `verdict.evidence`; when `evidence` is the string `"no evidence exists"`, `run` is `null`.
- **3.5**: `baselineSha` from the Current_Claim payload; `treeFingerprint` from the first `tree_snapshot` with `pos` greater than the Claim's position whose `fingerprint` string is non-empty, else `"no snapshot recorded"`. Position, not `seqAtTick`, is the comparison, consistent with the rest of the model.
- **3.6, 3.7**: `testsChanged` is read only from the `finding` entries linked in 3.4's `evidenceIds`; `Object.hasOwn(payload, "testsChanged")` false → `{kind:"missing"}`; `payload.testsChanged === null` → `{kind:"null", reasonSeg}` from `payload.testsChangedReason`; array of `{status, path}` objects → `{kind:"list", pathsSegs}`, one segment per item (path and status, with `D` shown as "deleted").
- **3.8**: `model.mjs` never imports `verdict.mjs`; `testsChanged` is read after the verdict is already fixed.
- **3.9**: `surfaceInferred = claim.surfaceBasis === "inferred"`; every other Ledger field that carries a `*Basis`-suffixed companion (there are none beyond `surfaceBasis` in the current Ledger types) would be carried the same way, so the rule generalizes without new code when a later spec adds one.
- **3.10**: `evidenceTrail` includes every entry linked by `linkEntriesForClaim` (see below) regardless of `type`; an unrecognized `type` string is still pushed with its raw `type` and renders under that name in both files (the `facts.mjs` extractor treats `type` as an opaque string).
- **3.11**: every `Seg` wraps a Ledger value in `["v", ...]`; `renderSegs` is the only place `redact` + `escape*` run together. Values from `gaps.jsonl` (`ts`, `event_name`, `reason`) follow the same rule.
- **Gap facts (Requirement 2.6, 2.13)**: `buildModel` copies the `parseGaps` result into `model.gaps` unchanged and never merges a gap record into `entries`, so no gap record can be mistaken for a chain-checked fact, and no gap record can change a Verdict, a Claim_Verdict, an Open_Item or the Open_Items_Line.

`linkEntriesForClaim(claimId, entries)` (helper used by `buildCase`) returns, in ascending `pos`: the originating tick entry (the `claim` entry itself and, when the tick came from a hook, the preceding `hook_event` whose `pos` is the claim's `seqAtTick` if that position holds a `hook_event` — Requirement 5.11 names "the entry that carried the tick"), every `claim_source`, `finding`, `verdict`, `run_not_approved` and `run_refused` entry whose payload `claimId` equals the Claim's, and the first `tree_snapshot` with `pos` greater than the claim's `pos`.

## Data Models

### Fixture_Ledger source format

`test/fixtures/report-ledger.source.json` is a plain array of `{ type, payload, tsOffsetMs }` objects (no `seq`, `prev` or `hash` — those are computed). `scripts/build-fixture-ledger.mjs` reads it, calls `buildEntry`/`serializeEntry` from `src/ledger.mjs` with a fixed base timestamp (`2026-01-01T00:00:00.000Z`) plus `tsOffsetMs`, and writes `test/fixtures/report-ledger.jsonl` with LF line endings. A smoke test runs the builder into a temp file and diffs it against the checked-in fixture byte for byte, so the fixture cannot drift from its source (this also satisfies Requirement 17.6's "passes `verifyChain`" because the builder uses the real chain-building code).

The source contains, matching Requirement 17.5: one `PROVEN` claim, one `NOT_PROVEN` claim (capture complete, no result), one `CONTRADICTED` claim, one `UNKNOWN`/`NO_VERIFIER`, one `UNKNOWN`/`CAPTURE_INCOMPLETE`, one `UNKNOWN`/`SURFACE_UNSUPPORTED`, one task with two `claim` entries for the same Task_Key where the first verdict is `CONTRADICTED` and the second is `PROVEN`, one `finding` with `argv`, `exitCode` and `durationMs` set, and one payload field holding the literal string `[REDACTED]` (so the test proves the string survives unchanged, not that redaction ran again). File names in the fixture directory start with `report-`, never `.env`.

### probe-coverage.json

Shown under coverage.mjs above; this is the data model, versioned so a future probe format change is additive (`version` field checked by `validateCoverageData`).

### CI workflow (`.github/workflows/ci.yml`)

```yaml
name: CI
on:
  push:
  pull_request:
permissions:
  contents: read
jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      matrix:
        os: [ubuntu-latest, windows-latest]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "24"
      - run: git config --global user.email "ci@example.invalid"
      - run: git config --global user.name "ci"
      - run: npm ci
      - run: npm test
      - run: npm run demo
      - name: check demo output is committed
        shell: bash
        run: |
          git diff --exit-code -- docs/demo
          test -z "$(git ls-files --others --exclude-standard -- docs/demo)"
```

`actions/checkout` and `actions/setup-node` are GitHub-hosted actions, not an npm dependency; Requirement 20.1 ("no runtime dependency and no new dev dependency for this feature") is about the Node package, not the CI runner's own actions. `.gitattributes` adds `docs/demo/** text eol=lf` (Requirement 1.13) so Windows checkouts cannot convert the committed Demo_Files to CRLF before the diff check runs; `write.mjs` writing LF bytes is the first defense, `.gitattributes` is the second.

### Pull request template (`.github/pull_request_template.md`)

```markdown
## Completion evidence

Commands run (with exit code):
-

Commands not run (with the reason):
-

## Toolmark line

Paste the line printed by `node src/cli.mjs report`, unchanged:

Open items before merge: N  ...  head <hash>

<!-- This line is evidence that a check ran, not a claim that this pull request is approved or complete. -->
```

### Report steering file (`.kiro/steering/report-wording.md`)

```markdown
---
inclusion: fileMatch
fileMatchPattern: "src/report/**|test/report*.test.mjs|test/*report*.test.mjs"
---

# Report wording (Toolmark)

- Never use "ready", "safe", "safely", "pass" or "clear" as a Verdict, status, chip label, table cell or section name (Ledger-copied values keep their own wording unchanged).
- Never use "compliant", "compliance", "admissible", "admissibility" or "tamper-proof". The Ledger is tamper-evident, not tamper-proof.
- Never use "first", "unique" or "unmatched"; never name another project.
- Escape every Ledger-sourced value for its target (HTML text/attribute, or Markdown with GFM backslash escapes and code spans, never zero-width characters); never escape Fixed_Text. Facts from `gaps.jsonl` carry the label "from gaps.jsonl (not chain-checked)".
- Keep every color in `src/report/palette.mjs`. Every text/background pair needs a contrast ratio of at least 4.5:1; body text and SVG text stay at least 14px; every focus style needs an outline of at least 2px in a Palette color with a 4.5:1 ratio.
- Never use the word "autopsy". Use "Case file", "Examination", "Cause of verdict".
- Describe the accessibility check as "contrast checked to the AA ratio", never "WCAG compliant".
```

22 lines of content below the closing `---`, meeting Requirement 19.3 (under 60 lines total including front matter).

### Package scripts

```json
"scripts": { "test": "node --test", "demo": "node scripts/demo.mjs" }
```

### Markdown and HTML escaping functions

No zero-width character, no invisible character and no HTML entity is inserted anywhere in the Markdown_Report. Escaping uses GFM backslash escapes and code spans only.

**`escapeHtml(s)`** replaces `&`, `<`, `>`, `"` and `'` (one function for text and attribute contexts, Requirement 9.4).

**`normalizeNl(s)`.** Every newline sequence (`\r\n`, `\r` or `\n`) in a Ledger value is replaced by one space before Markdown escaping. This is the chosen rule (the alternative, a code span, is not used): a Markdown table cell and a bullet line cannot hold a line break, and a value that contained one would break the layout. The visible text of a Markdown value therefore equals `normalizeNl(original)`, and the properties below compare against that. The HTML_Report keeps the value as given, and `extractFactsHtml` applies `normalizeNl` to every value it reads, so the two fact sets stay equal.

**`escapeMd(s, { cell })`** returns the Markdown source for one Ledger value, in this order:

1. `s = normalizeNl(s)`. An empty result is written as nothing.
2. **Code-span cases.** The value is written with `codeSpanMd` (below) instead of backslash escapes when any of these holds: it contains `http://`, `https://`, `www.`, `mailto:`, `xmpp:` (compared case-insensitively) or `@` (GFM extended autolinks, which GitHub renders as links); it starts or ends with a space or a tab (a table cell and a paragraph trim them, and four leading spaces start an indented code block). Inside a code span nothing is interpreted, so no further escaping applies.
3. **Backslash escapes.** Otherwise each of these characters is preceded by a backslash: `\` `` ` `` `*` `_` `#` `|` `<` `>` `[` `]` `(` `)` plus `&` (so that a value such as `&lt;` stays literal text instead of an entity that renders as `<`) and `~` (strikethrough). This is a superset of the required set; every one of them is ASCII punctuation, so the backslash is always a valid GFM escape and renders as the character itself. In a table cell `|` is written `\|`, which GFM table parsing removes before inline parsing; outside a table `\|` is also valid and renders `|`, so `|` is escaped in both modes. A `:` that opens an emoji shortcode (matches `:[A-Za-z0-9_+-]+:`) has that opening colon escaped (a GitHub extension, not GFM; the colon is the only character escaped for it).
4. **Leading block markers.** After step 3, if the value begins with `-`, `+`, `>` or `#` (a leading `>` and `#` are already escaped by step 3), a backslash is placed before it (`-` and `+`; this covers a bullet, a thematic break and a setext underline), and if it begins with a run of digits followed by `.` or `)`, a backslash is placed before that `.` or `)` (an ordered-list marker; a `)` is already escaped by step 3). Values appear at a line start only in the Cause paragraph and in open-item bullets after the bullet marker, but the rule applies to every value so a layout change cannot reopen the gap.

**`codeSpanMd(s, { cell })`.** Let `n` be the length of the longest run of backticks in `s` (0 when there is none). The fence is `n + 1` backticks on each side. If `s` starts or ends with a backtick or a space, one space is added on each side of the content (GFM strips exactly one space from each side when both sides have one and the content is not only spaces; the padding is skipped when `s` consists only of spaces, because such content is never stripped). In a table cell (`cell: true`) each `|` inside the span is written `\|`, because the table parser removes `\|` before inline parsing, also inside code spans. Hashes, SHAs, tree fingerprints, evidence ids and the PR line are written with `codeSpanMd` (or, for the PR line, a fenced block), so a hex string is never left as bare text that GitHub could turn into a commit link.

**`visibleMd(md, { cell })`** is the inverse used by `extractFactsMd` and by the tests; it simulates GFM inline semantics with no dependency, for the subset that this design emits:

1. If `cell`, every `\|` pair is replaced by `|`, scanning left to right (the table-cell pre-pass).
2. Scan left to right. A backslash followed by an ASCII punctuation character yields that character (the backslash is dropped); any other backslash is literal. A run of `k` backticks looks for the next run of exactly `k` backticks; if found, the text between them is a code span: line endings become spaces, and if the content begins and ends with a space and is not only spaces, one space is removed from each end; the result is added to the output without any escape processing. If no matching run exists, the backticks are literal. All other characters are literal.

**Visible-text property (the test).** For any string `s` (all of Unicode, including backticks, backslashes, pipes, `<`, `&lt;`, newlines, leading and trailing spaces, URLs and `@`) and either mode, `visibleMd(escapeMd(s, m), m) === normalizeNl(s)`. Copying an Open items line from the rendered page gives exactly the visible text, which is why this property is stated on the value: the renderer's output, read back through the GFM rules above, is the original. A second property checks a structural safety rule on the same generated strings: after `visibleMd`-style scanning, the escaped value contains no `<` or `>` that is neither backslash-escaped nor inside a code span (so no raw HTML), no unescaped `|` outside a code span in a cell (so no extra cell), and the line produced by placing the value after `- ` has exactly one list marker. The simulator models the GFM rules; it is not GitHub. One manual step in the demo task (open `docs/demo/report.md` on GitHub with a Fixture_Ledger value that contains each special character) confirms the model against the real renderer, and a mismatch is a defect in `escapeMd`, not an accepted gap.

**Known limit** (stated, not hidden): GitHub-only references that GFM does not define (`#123` issue links, `@name` mentions, commit SHAs) are handled only as listed above: `#` is escaped, `@` forces a code span, and hash fields are code spans; a 7 to 40 character hex word inside task text is not rewritten.

**The Markdown fixed-text rule for `<`/`>` (Requirement 21.10's Fixed_Text half).** `renderMarkdown` never writes `<` or `>` in its own prose. A `<` or `>` can appear in the Markdown file only inside a Ledger value, where it is either preceded by a backslash or inside a code span; the only fenced block in the file holds the Open_Items_Line, which has none. A test scans the template strings of `markdown.mjs` and the whole `T` registry for those two characters.

### write.mjs: LF rule and atomic write

```js
export function assertLf(text) {
  if (text.includes("\r")) throw new RangeError("report content contains a CR character");
  return text;
}

export function writeFilesAtomic(files) {
  // files: [{ path, content }]. mkdirSync(dirname(path), {recursive:true}) first.
  // For each file: write to `${path}.tmp-${pid}-${counter}` in the same directory,
  // fsync the file descriptor, then renameSync over the final path (POSIX and
  // Windows both make same-volume rename atomic). On any failure before rename,
  // delete the temp file and rethrow; the destination is never touched.
  // Content is checked with assertLf before the temp file is written.
}
```

Using the same directory for the temp file guarantees `renameSync` is a same-volume rename (never a cross-device copy) and that a crash mid-write leaves only a `.tmp-*` file next to the target, never a half-written target (Requirement 2.11). `report/command.mjs` calls `writeFilesAtomic` once with both files so that a failure on the second file still leaves the first file's rename already committed — Requirement 2.11 is per-file ("each Report_File completely or leave the previous file unchanged"), not all-or-nothing across both files.

### Markdown_Report layout (fixed)

The Markdown_Report has no marker, comment or hidden text. It is a fixed layout: every heading text, every card row label and every table column name comes from one table, `MD_LAYOUT` in `facts.mjs`, which `markdown.mjs` uses to write the file and `extractFactsMd` uses to read it. Sections appear in this order (Requirement 4.1); the file uses LF line ends only. `N` is the Case_Number; a *value cell* holds `renderSegs(seg, "mdCell")`; text in braces is Fixed_Text or a computed number.

````markdown
# {first line: what could not be verified; contains "verification coverage N of M tasks"}

## Summary

| Field | Value |
|---|---|
| Report time (UTC) | {ts of the last entry, or "no entries"} |
| Ledger chain | {"intact" or "Ledger chain broken at seq N"} |
| Ledger entries | {count} |
| Ledger head hash | {code span} |
| Verification coverage | {"verification coverage N of M tasks"} |
| Coverage note | {"coverage 0 of M: no verifier configured" or "none"} |
| Unknown reasons | {"NO_VERIFIER a, CAPTURE_INCOMPLETE b, SURFACE_UNSUPPORTED c"} |
| Claims | {"no claims recorded" when M is 0, else M} |

## Case file N          (one per Current_Claim, ascending Case_Number; omitted when M is 0)

| Field | Value |
|---|---|
| Case number | Case N |
| Claim id | {value} |
| Spec path | {value} |
| Task id | {value} |
| Task text | {value} |
| Verdict | {PROVEN, NOT_PROVEN, CONTRADICTED or UNKNOWN} |
| Reason code | {value or "none recorded"} |
| Evidence ids | {ids joined with ", " or "no evidence exists"} |
| Command | {argv joined with a space, or "no run recorded"} |
| Exit code | {number, "not recorded" or "no run recorded"} |
| Duration (ms) | {number, "not recorded" or "no run recorded"} |
| Baseline SHA | {code span or "none recorded"} |
| Tree fingerprint | {code span or "no snapshot recorded"} |
| Surface | {value, plus " (inferred)" when inferred} |
| Tests changed | {"recorded at verify time: " + paths joined with ", ", or the "not recorded (finding predates this field)" text, or the "not determined (reason)" text} |
| Chain check | {"chain intact", "before the break" or "after the break: not trusted"} |

### Cause of verdict

{reason text, one line, or "no verdict recorded yet"}

### Examination

| Seq | UTC time | Type | Chain check |
|---|---|---|---|
| {pos} | {ts} | {type} | {same three values as the Chain check row} |

### Claim history

{"claim N for task X in spec S" and a table with the columns Claim id, Verdict, Date, Order; or "no earlier claims"}

## Coverage

| Surface | Task hook | Tool hook | Git | Sub-agent hooks | Probe file | Claims |
|---|---|---|---|---|---|---|
| {IDE, CLI, sub-agent, Web, Crew in this order} | {status or "Not tested in this project"} | ... | {path or "none"} | {count} |

{fixed sentence: a listed row is not a claim of support}

### Termination status

| Surface | Status | Ledger positions |
|---|---|---|
| {surface of each group, fixed order} | {COMPLETED, FAILED, TERMINATED, PARTIAL or UNKNOWN} | {"seq 3, 7" or "no event recorded"} |

### Capture gaps

{when gaps.jsonl is absent: "no gaps.jsonl file found"; when unreadable: "gaps.jsonl could not be read"; otherwise the table and the line below}

| Index | UTC time | Event | Reason | Source |
|---|---|---|---|---|
| {n} | {ts} | {event_name} | {reason} | from gaps.jsonl (not chain-checked) |

{n} unreadable gap lines

## Open items

- {one bullet per Open_Item, exact format below; or the fixed line "no open items"}

## What this report does not show

- {fixed bullets of Requirement 13.5}

## Pull request line

```text
{Open_Items_Line}
```
````

**Open item bullet format** (Requirement 6.1 to 6.4): `- Case N; VERDICT; reason CODE: TEXT; evidence IDS; next step: STEP` where `Case N`, `VERDICT`, `reason`, `evidence` and `next step` are Fixed_Text, `CODE`, `TEXT` and `IDS` are Ledger values written with `renderSegs(..., "md")`, and `IDS` is the id list joined with ", " (or "no evidence exists"). The line has no HTML markup. A copied line, read as visible text, is exactly the `oneLine` text that the HTML_Report shows for the same item.

**Why a cell, not a bullet, per fact.** Each case-file fact is the visible text of one table cell, so `extractFactsMd` needs only the heading line above the table, the row label (first cell) and the value (second cell), and no fact value is ever parsed out of running prose, except the Cause paragraph (the line under its heading), the open-item bullets (the whole line after `- `) and the PR line (the line in the fence).

### facts.mjs: fact-set extraction design

A **fact** is one displayed, Ledger-traceable value together with the scope that identifies which Case, row or record it belongs to. `FACTS` lists the fact kinds once: `caseNumber`, `claimId`, `specPath`, `verdict`, `reasonCode`, `reasonText`, `evidenceId`, `command`, `exitCode`, `durationMs`, `baselineSha`, `treeFingerprint`, `testsChanged`, `afterBreakLabel`, `evidenceTrailItem`, `claimHistoryItem`, `surfaceRowStatus`, `terminationStatus`, `openItem`, `openItemsLine`, `headHash`, and the gap facts `gapTime`, `gapEvent`, `gapReason`, `gapSourceLabel` (scope: the 1-based record index) and `unreadableGapLines` (scope `root`, value the count as text). This matches Requirement 14.2's list. List-valued facts (`evidenceId`, `command`, `testsChanged`) are one fact whose value is the list joined with ", " by one shared helper in `model.mjs` that both renderers call, so they are compared as that single string.

**HTML tagging.** Every element that renders a fact value carries `data-fact="<kind>"` and `data-scope="<case-number, surface, record index or root>"`, for example `<span data-fact="verdict" data-scope="3">CONTRADICTED</span>`. An element never carries an `on*` attribute and never sits inside a `<script>` (Requirement 9.2). `extractFactsHtml(html)` scans the file with a built-in-only regular expression over `<tag ... data-fact="k" data-scope="s" ...>value</tag>` (enough because the generator controls the markup shape; no HTML parser dependency, Requirement 20.1) and returns a `Set` of `factKey(kind, scope, normalizeNl(unescapeHtml(value.trim())))` strings.

**Markdown parsing by layout.** `extractFactsMd(md)` reads line by line and keeps a "current heading" state, using only `MD_LAYOUT`:

1. Heading `## Summary`: each table row's first cell is a row label; label `Ledger head hash` gives `headHash` (scope `root`), `Ledger chain` gives `afterBreakLabel` only for the chain-broken text, and so on from the `MD_LAYOUT.summaryRows` table.
2. Heading `## Case file N`: the scope is `N`. Each row of the table maps its first cell (the row label) to a fact kind through `MD_LAYOUT.caseRows` (`Claim id` to `claimId`, `Spec path` to `specPath`, and so on for every row whose label has a kind in `FACTS`; rows without a kind, such as `Task id` and `Task text`, are display only; `Chain check` to `afterBreakLabel` when the value is the "after the break: not trusted" text).
3. `### Cause of verdict` gives `reasonText` from the trimmed text up to the next heading. `### Examination` rows give `evidenceTrailItem` (the four cells joined by one space, positions as given). `### Claim history` rows give `claimHistoryItem`.
4. `## Coverage` rows give `surfaceRowStatus` per column, with the scope `<surface>/<column name>` taken from the header row. `### Termination status` rows give `terminationStatus` with the value `<status>: <positions text>`. `### Capture gaps` rows give the gap facts; the line `{n} unreadable gap lines` gives `unreadableGapLines`.
5. `## Open items` bullets give `openItem` (scope the case number read from the fixed `Case N;` prefix, value the text after `- `). The fenced block under `## Pull request line` gives `openItemsLine`.

A cell value is read with `visibleMd(cell, { cell: true })`, a bullet or paragraph with `visibleMd(text, { cell: false })`, so a fact value compares equal across both files regardless of which escaping was applied. A table row is split on the unescaped `|` characters outside code spans (a `|` inside a cell is always written `\|`, so this is unambiguous). A heading or row label that is not in `MD_LAYOUT` is ignored, so Fixed_Text can be reworded in one place without changing a parser. If `MD_LAYOUT` and the renderer disagree, Property 1 fails, which is the intended guard.

**Property 1** (fact-set parity) generates a random valid Ledger and a random `gaps.jsonl` content (including malformed lines), renders both files, extracts both sets, and asserts set equality. Both extractors key on the same `(kind, scope, visible value)` triple, so wording differences in the Fixed_Text around a value cannot cause a false pass, and a value dropped by one renderer cannot hide.

### Wording-rule enforcement (Fixed_Text registry)

Every forbidden word or phrase check (Forbidden_State_Words, "compliant"/"admissible"/"tamper-proof", "first"/"unique"/"unmatched", "autopsy") runs two scans: `allFixedText(COMMANDS)` (must contain zero matches, this is a build-time guarantee independent of any Ledger) and the rendered Report_Files restricted to the Fixed_Text portions — found by rendering once with a neutral fixture Ledger (whose values are deliberately chosen to contain none of the forbidden words) and scanning the whole output, then rendering a second time with a Ledger whose values deliberately *do* contain a Forbidden_State_Word and asserting that word still appears (proving it was not scrubbed from a value) while the surrounding Fixed_Text positions are unaffected. Both scans live in `test/report/wording.test.mjs` and reuse the same word list `src/report/text.mjs` exports as `FORBIDDEN_WORDS` and `NAMED_RESTRICTIONS`, so the steering file's prose (Requirement 19.2) and the test check the same source of truth.

### Evidence board layout algorithm

`layoutBoard(cases, entries)`:

1. Collect, across all `cases`, every entry in each case's `evidenceTrail`, tag each with its owning `claimId`, and additionally collect each `claimHistory` entry's own `verdict`/`claim` pair (for the Requirement 11.5 superseded-to-current line). Deduplicate by `(pos, type)` since one entry (e.g. a shared `tree_snapshot`) can be linked from more than one case.
2. Sort the deduplicated list ascending by `pos`. This is the canonical item order for both the SVG and the Board_Table (Requirement 11.6).
3. **Static positions**: lay out items left to right in fixed-width lanes, one lane per distinct `claimId` (including a lane per superseded claim), `y` fixed per lane, `x` increasing with each item's rank in the sorted order (`x = margin + rank * ITEM_GAP`). No force-directed or randomized layout; the same input always yields the same coordinates (required for Property 5's byte-identical output).
4. **60-item cap**: if the sorted list has more than 60 items, the SVG uses only the first 60 (`items.slice(0, 60)`); `truncatedCount = total - 60`; the Fixed_Text "N more not shown" sentence is added once at the end of the visible row. The Board_Table always receives the full, untruncated list (Requirement 11.8).
5. **Lines**: for each adjacent pair of items *within the same lane* (consecutive entries for the same claim, or the Requirement 11.5 history-to-current link between the last item of a superseded claim's lane and the first item of the current claim's lane), emit one `BoardLine` with a text label chosen from a fixed step-name table keyed by the pair's entry types (`claim`→`finding` is "test run", `finding`→`verdict` is "verdict", `verdict`→`run_refused` is "gate block" when a later spec adds that type, etc.) and the two positions it joins. Unmapped type pairs fall back to a label built from the two type names so the board never silently drops a line.
6. `renderBoardSvg(layout)` emits one `<title>` with the counts (Requirement 11.7's `<desc>` states `"{items} items, {lines} lines, {truncated} not shown"`), pinned-card rectangles and note shapes for items, and `<line>`/`<path>` elements with a nested `<text>` label for each `BoardLine`; every fill/stroke/text color is a `PALETTE` reference (Requirement 11.9), never a literal.

**Board_Table** (`board.mjs` also returns `tableRows`): one row per item (`pos`, `ts`, `type`, `claimId`, the label of the line leading into it or "start" for the first item in a lane) followed by one row per line not already represented by an item-to-item edge (there are none under this design, since every line is between two items already listed — this keeps the table a strict superset check trivial: `tableRows.length === items.length` always, with the line label folded into each row rather than listed as a separate row kind, since Requirement 11.6 says "every pinned item and every line... with sequence number, UTC time, type, claim id and label" and a line has no UTC time or type of its own — its label is attached to the item it leads into).

### CLI wiring

`src/cli.mjs` adds one `case "report":` branch to the existing `switch` in `main()`, calling `runReport({ root, write: process.stdout.write-wrapper })` from `src/report/command.mjs`; the usage message imports `COMMANDS` from `src/commands.mjs` instead of the current hand-written string, adding `report` to the list without otherwise changing `verify`, `ledger-verify` or `head`. `runVerify` gains, after its existing per-claim loop (just before `return 0`), a call to `summarize` (from `src/report/summary.mjs`) over the freshly re-read entries and `write(verifySummaryLine(summary))` / `write(nextStep(...))`, gated by the existing `write` function already used for Verdict lines — `write` itself gains no new parameter; color/NO_COLOR handling is a new small wrapper `colorize(s, code)` used only for the two new lines, a no-op when `process.env.NO_COLOR` is set or `!process.stdout.isTTY` (passed in via the same `opts` object `runVerify` already accepts, defaulting from `process.env`/`process.stdout.isTTY` exactly as `isTTY` already does). The one line inside the existing per-claim loop that appends the `finding` entry gains two new payload fields, `testsChanged` and (when applicable) `testsChangedReason`, computed by a new small pure helper `collectTestsChanged(root, baselineSha)` in `src/report/model.mjs`-adjacent `src/cli.mjs` scope (kept in `cli.mjs` itself, not in `src/report/`, since it calls `changedSince` from `tree.mjs`, which report modules may not import) that reuses the exact same `TEST_OR_CONFIG` filter and `changedSince` call the `preview` function already makes, cached per baseline SHA with the existing `cache` Map pattern so the dry-run preview and the stored field are computed from one git call, not two.

### Requirement 22: the `testsChanged` field

`collectTestsChanged(root, baselineSha)` returns exactly one of two shapes, so the `finding` payload never holds `undefined` (which `appendEntry` would reject, see Preconditions):

- `{ testsChanged: { status: string, path: string }[] }`, the list printed in the Dry_Run_Preview, in the same order (tracked files first, then untracked files; an empty list `[]` when git answered and nothing changed). `status` is the git status letter (`A`, `M`, `D`, `T`, ...) for a tracked file and the word `"untracked"` for an untracked file, exactly as the preview prints it. The report shows a file with status `D` as "deleted", so a deleted test file is not confused with a modified one. Or
- `{ testsChanged: null, testsChangedReason: "git could not report changed files for this baseline" }` when git could not answer.

`testsChanged` is therefore never `undefined`: it is an array or `null`, and `testsChangedReason` is present if and only if `testsChanged` is `null`. The two fields are written with the spread of this one return value, so a caller cannot add `testsChanged` without a reason or add a reason alone. A unit test appends a `finding` for each of the two shapes through the real `appendEntry` (which throws on `undefined`) and asserts that both succeed. A Ledger from before this field has neither key, which `buildCase` renders as "not recorded (finding predates this field)".

### Demo script design

`scripts/demo.mjs`:

1. Resolve `test/fixtures/report-ledger.jsonl` relative to the script's own path (`import.meta.url`), never `process.cwd()`, so the script works from any invocation directory.
2. `readLines`-equivalent read of that one file (no `.toolmark/` involved), `buildModel`, `renderMarkdown`, `renderHtml`, `writeFilesAtomic` to `docs/demo/report.md` and `docs/demo/report.html` resolved the same way, under the repository root (two levels up from `scripts/`).
3. Print both paths.
4. Tamper step: `mkdtempSync` a temp directory, copy the fixture file there, flip one byte in a line past the first few entries (chosen deterministically, e.g. the character at a fixed offset in the middle entry, so the step is reproducible), run `verifyChain` (imported from `src/ledger.mjs`, the same function `ledger-verify` uses) on the copy's lines, print `` `Ledger chain broken at seq ${firstBrokenSeq}.` `` (reusing the exact wording `ledgerVerify` in `cli.mjs` already prints, factored out as a one-line shared helper if convenient, or simply duplicated as a literal string matching it exactly — duplication here is acceptable since it is one short, tested string).
5. Print the Open_Items_Line of the demo report (from `summary`/`summarize` over the untouched fixture) and the HTML_Report path as the last line (Requirement 17.9).
6. Delete the temp directory.

The demo passes no gaps input (`gaps` is the `present: false` result), so `docs/demo/` does not depend on any `.toolmark/` file. No fixture is regenerated at demo time; `scripts/build-fixture-ledger.mjs` is a separate, manually-run generator whose output is committed, keeping `npm run demo` fast (Requirement 17.10) and free of any dependency on `git` or write access to `test/fixtures/`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Fact-set parity between Markdown and HTML

For any valid Ledger and any `gaps.jsonl` content (absent, valid lines, malformed lines), the fact set extracted from the rendered Markdown_Report (by the fixed layout, with no markers) equals the fact set extracted from the rendered HTML_Report. The fact set includes the gap facts and the unreadable-line count.

**Validates: Requirements 14.1, 14.2, 14.3, 14.4, 21.1**

### Property 2: Fixed_Text and generated output carry no forbidden wording

For any valid Ledger built with neutral (non-forbidden) Ledger values, `allFixedText()` and the rendered Report_Files contain none of the Forbidden_State_Words, none of "compliant", "compliance", "admissible", "admissibility", "tamper-proof", "first", "unique", "unmatched", any other project's name, or "autopsy". For any Ledger value that itself contains a Forbidden_State_Word, the rendered value is unchanged (the scrub applies only to Fixed_Text, never to a `["v", ...]` segment).

**Validates: Requirements 10.9, 13.1, 13.2, 13.3, 13.4, 19.5, 21.2**

### Property 3: Open_Items count is consistent under an intact or a broken chain

For any valid Ledger, including Ledgers where the same `taskId` occurs under two different `specPath` values, the number N in the Open_Items_Line equals the number of Current_Claims per Task_Key whose Claim_Verdict is not PROVEN (when the chain is intact), equals the number of lines in the Open items section, and the four Verdict counts sum to M. For any Ledger with a broken chain, N equals the number of non-PROVEN Current_Claims plus the number of PROVEN Current_Claims whose Claim entry or Claim_Verdict entry has a position at or after the first broken position, and every entry at or after that position is labelled "after the break: not trusted".

**Validates: Requirements 2.9, 6.1, 6.2, 6.5, 6.6, 21.3**

### Property 4: The HTML report contains no executable or external content for any Ledger value

For any strings used as task text, reason text, command output and path, the rendered HTML_Report contains no `<script` element, no `on*` attribute outside the Fixed_Text, no `<link`, no `@import`, no `url(` reference and no `http://`/`https://`/`//` reference that originates from a Ledger value, and every such value is escaped correctly for both HTML text and HTML attribute contexts.

**Validates: Requirements 9.2, 9.4, 9.5, 9.6, 21.4**

### Property 5: Rendering the same Ledger twice is byte-identical

For any valid Ledger and any `gaps.jsonl` content, rendering the same pair twice produces byte-identical Markdown_Report and HTML_Report content, and the displayed report time equals the UTC time of the last Ledger entry, not the wall-clock time at render and not a gap record's time. When `gaps.jsonl` is absent, the output equals the output of a build that was given no gaps input at all.

**Validates: Requirements 2.7, 21.5**

### Property 6: The report command never mutates the Ledger

For any valid Ledger and any `gaps.jsonl` content, running the Report_Command appends no entry to the Ledger file and writes nothing to `gaps.jsonl`; `verifyChain` returns the same `intact`, `count` and `headHash` before and after, and the bytes of `gaps.jsonl` are unchanged.

**Validates: Requirements 2.3, 21.6**

### Property 7: The contrast function is correct and the Palette is closed

For any two Palette colors, `contrastRatio` is symmetric in the order of its arguments and returns a value between 1 and 21; for every pair declared in `PALETTE.PAIRS` (including the tape strip, the Verdict_Stamp pairs, the SVG shape/text pairs and the print theme), the ratio is at least 4.5; for any string color found in the generated inline CSS or the generated SVG markup, that color string is one of the values in `PALETTE`.

**Validates: Requirements 12.1, 12.2, 12.3, 12.5, 21.7**

### Property 8: Markdown escaping round-trips to the visible text and never lets a Ledger value change the layout

For any string `s` (any Unicode, including backticks, backslashes, pipes, `<`, `>`, `&lt;`, newlines, leading and trailing spaces or tabs, leading list/heading/quote markers, URLs, `www.` and `@`), and for each mode (text outside a table and table cell), `visibleMd(escapeMd(s, mode), mode)` equals `normalizeNl(s)`; the Markdown source contains no zero-width character; every `<` and `>` that comes from a value is either preceded by a backslash or inside a code span; a value placed in a table cell adds no cell; a value placed after `- ` adds no second list marker; and the Fixed_Text portion of the Markdown_Report contains no `<` and no `>`. The Open items line of an item, read through `visibleMd`, equals the `oneLine` text of that item.

**Validates: Requirements 6.4, 9.6, 21.10**

### Property 9: Report files contain no CR character

For any valid Ledger, neither the Markdown_Report nor the HTML_Report content contains a CR (`\r`) character.

**Validates: Requirements 2.12, 21.11**

### Property 10: Current_Claim selection and case numbering are correct for any claim set

For any set of `claim` entries at arbitrary positions, grouped by Task_Key (including the same `taskId` under two different `specPath` values), the Current_Claim for each Task_Key is the one with the highest position, the remaining same-Task_Key claims appear in `claimHistory` in ascending position order, and the `caseNumber` assigned to each Current_Claim equals its 1-based rank among all Current_Claims in ascending position order, with no gaps or repeats.

**Validates: Requirements 3.2, 5.1, 5.12**

### Property 11: Tree fingerprint selection picks the first snapshot after the tick

For any sequence of `claim` and `tree_snapshot` entries at arbitrary positions, the `treeFingerprint` recorded for a Claim equals the `fingerprint` of the first `tree_snapshot` entry whose position is strictly greater than the Claim's position, or "no snapshot recorded" when no such entry exists.

**Validates: Requirements 3.5**

### Property 12: Evidence_Trail membership and ordering

For any valid Ledger, the `evidenceTrail` of a Current_Claim contains exactly the tick-originating entry, every `claim_source`, `finding`, `verdict`, `run_not_approved` and `run_refused` entry whose payload `claimId` matches, and the first `tree_snapshot` entry after the tick, each exactly once, sorted in ascending position order.

**Validates: Requirements 3.10, 5.10, 5.11**

### Property 13: Termination_Status never guesses and never reports COMPLETED across a capture gap

For any group of Current_Claims sharing a Surface, any placement of `capture_error` entries, any set of gap records with arbitrary `ts` values and any Ledger, `terminationStatus` returns neither `COMPLETED` nor `PARTIAL` when a `capture_error` entry (position at or after the earliest Claim's position) or a gap record (`ts` at or after the earliest Claim's `ts`) lies in the window; it returns `TERMINATED` or `FAILED` only when a Ledger entry of a type listed in `TERMINATION_MARKERS` lies in the window (with the shipped empty lists: never); in every UNKNOWN case `positions` is empty and the rendered text is "no event recorded"; and it returns `COMPLETED` only when every Claim has a Claim_Verdict, none lies after a chain break, no capture error or gap is in the window, and a `tree_snapshot` follows every Claim. A gap record never changes any other output of `buildModel` (Verdicts, Open_Items, N).

**Validates: Requirements 8.2, 8.3, 8.6**

### Property 14: The Evidence_Board shows only Ledger-derived or Fixed_Text values and respects the 60-item cap

For any valid Ledger, every text value shown on the Evidence_Board or the Board_Table is either one of the Fixed_Text label strings or a value traceable to a specific Ledger field; for any number of Ledger entries linked to Current_Claims, the board shows the first 60 in ascending position order and states the correct count left out when more than 60 exist, while the Board_Table lists every one of them.

**Validates: Requirements 11.2, 11.8**

### Property 15: The test-change rendering is one of three shapes and never changes the Verdict

For any `finding` entry with a generated Tests_Changed_Field (a list of paths, `null` with a reason, or the field absent), the Report_Model renders exactly one of "recorded at verify time" with the list, "not recorded (finding predates this field)", or "not determined" with the reason, and the Verdict of the Claim linked to that `finding` is the same as it would be for an identical `finding` without the field.

**Validates: Requirements 3.6, 3.7, 22.4, 22.7**

### Property 16: `gaps.jsonl` handling never crashes and counts every unreadable line

For any sequence of lines made of valid gap records (`ts`, `event_name`, `reason`), malformed JSON, JSON that is not an object, objects with missing or wrongly typed fields, empty lines and lines with a trailing `\r`, `parseGaps` does not throw, returns the valid records in file order, and `unreadable` equals the number of non-empty lines that are not valid records; both Report_Files show every valid record with the label "from gaps.jsonl (not chain-checked)" and show `n unreadable gap lines` with that same `n`. When the file is absent the report equals the report built without gaps input.

**Validates: Requirements 2.6, 2.13, 2.14, 8.6, 14.2**

## Error Handling

| Condition | Where | Behavior |
|---|---|---|
| Ledger file missing or empty | `buildModel` | Returns a model with `cases: []`, `entryCount: 0`, `headHash` = 64 zeros; renderers print "no claims recorded"; `report/command.mjs` exits 0 (Requirement 2.8). |
| Ledger chain broken | `withPositions` | `intact: false`, `firstBrokenSeq` set; model still builds from the trusted-and-untrusted entries together (trust is per-entry, not all-or-nothing); `report/command.mjs` exits 1 after writing both files (Requirement 2.9). |
| A Ledger line fails `parseEntry` before the chain is otherwise broken | `withPositions` | Treated exactly like `verifyChain`: that line's position becomes `firstBrokenSeq`; the entry itself is omitted from `entries` (it has no usable payload) but its position still marks the trust boundary. |
| `probe-coverage.json` missing or fails `validateCoverageData` | `report/command.mjs` | Prints "coverage data is missing or invalid: `<path>`; the report cannot classify Kiro surfaces until it is restored or reset to the template" and exits 1. The report writes nothing in this case (coverage is required input, unlike git). |
| Report file cannot be written (permission, disk full, path too long) | `write.mjs` / `report/command.mjs` | `writeFilesAtomic` throws a typed error with the path and `err.code`; `report/command.mjs` catches it, prints "could not write `<path>` (`<code>`); check that the directory exists and is writable, then run `node src/cli.mjs report` again", exits non-zero; the previous file (if any) is untouched because the temp-file-then-rename sequence never started the rename (Requirement 2.10, 2.11). |
| `finding` payload lacks `exitCode`, `argv` or `durationMs` (a Ledger from an older version; never produced after the Precondition fix) | `buildCase` | Defensive display only: the missing value renders as "not recorded". No other handling. |
| `gaps.jsonl` missing (ENOENT) | `report/command.mjs`, `parseGaps` | `present: false`, no records, `unreadable: 0`; the report is the same as without the feature, and the Capture gaps part shows "no gaps.jsonl file found" (Requirement 2.14). |
| `gaps.jsonl` exists but cannot be read (permission, a directory) | `report/command.mjs` | `unreadableFile: true`; the report shows "gaps.jsonl could not be read", is still written, and the command does not crash. It is not treated as "no gaps". |
| A `gaps.jsonl` line is not JSON, not an object, or has a missing or wrongly typed `ts`, `event_name` or `reason` | `parseGaps` | The line is ignored and counted; both files show `n unreadable gap lines`. Valid lines are still used. Never a crash (Requirement 2.13). |
| `.toolmark/report.md` or `.toolmark/report.html` directory does not exist | `writeFilesAtomic` | Creates `.toolmark/` with `mkdirSync(..., {recursive: true})` before writing, matching `append.mjs`'s existing pattern. |
| Demo tamper step cannot copy the fixture (disk/permission) | `scripts/demo.mjs` | Prints the OS error and exits non-zero; never touches the checked-in fixture or `docs/demo/` (Requirement 17.8). |
| `verify`'s git call for the Dry_Run_Preview fails (git missing, unknown baseline, not a repository) | `cli.mjs` (existing `changedSince`, already returns `null` on failure) | `testsChanged` is set to `null` and `testsChangedReason` is set to a fixed string identifying which of the three causes applies, read from `changedSince`'s existing null-cause surface — `changedSince` does not currently distinguish causes, so this design adds no new distinction and uses one reason text: "git could not report changed files for this baseline" (Requirement 22.3). |

## Testing Strategy

**Dual approach.** Unit/example tests cover fixed-shape facts (CI file contents, template contents, steering front matter, zero-config wording, broken-chain example, demo output) where iterating 100 random inputs adds no value. Property tests (via `fast-check`, `node:test`, minimum 100 runs each, same style as `test/verdict.test.mjs`) cover every pure transformation that varies meaningfully with Ledger content: model building, rendering, escaping, counting and the Palette math.

**Why PBT applies here.** `buildModel`, `withPositions`, `summarize`, `terminationStatus`, `renderMarkdown`, `renderHtml`, `layoutBoard`, `contrastRatio` and `extractFactsMd`/`extractFactsHtml` are pure functions over Ledger-shaped data or over a fixed Palette object, with no network, filesystem or model call inside them — a natural fit for property-based testing (parsers/serializers/transformations over a large structured input space). `scripts/demo.mjs`, the CI workflow file, the PR template and the steering file are fixed artifacts or thin I/O wrappers, where PBT would not find more bugs than one or two examples — these use example and smoke tests instead, per the "When NOT to Use Property-Based Testing" guidance.

**Property test tagging.** Each property test file includes a comment `// Feature: toolmark-report, Property N: <property title>` directly above the `test()` call, and imports a shared Ledger-entry arbitrary from a new `test/report/arbitraries.mjs` helper (built with `fast-check`'s `fc.record`/`fc.array`/`fc.oneof`, no new dependency; the same file exports a `gapLines` arbitrary that mixes valid gap records with malformed lines, and an `awfulString` arbitrary of backticks, backslashes, pipes, angle brackets, entities, newlines, URLs and list markers for the escaping properties) that generates valid `claim`, `verdict`, `finding`, `tree_snapshot`, `capture_error`, `hook_event`, `claim_source`, `run_not_approved` and `run_refused` payloads consistent with the shapes in `extract.mjs`, `verdict.mjs` and `ledger.mjs`, then serializes them through the real `buildEntry`/`serializeEntry` so every generated Ledger is a Ledger the real parser accepts.

**Requirement-to-test-type mapping** (summary; full per-criterion detail is in the prework analysis above):

| Requirement | Test type | Notes |
|---|---|---|
| 1 (CI, `.gitattributes`) | SMOKE | one test parses the YAML text and the attributes file |
| 2.1, 2.2, 2.5 | EXAMPLE | CLI invocation, stdout/exit code checks |
| 2.3, 2.6 | SMOKE + Property 6 | import-list smoke test (architecture) plus the no-mutation property |
| 2.4 | SMOKE | import-list smoke test |
| 2.7 | Property 5 | |
| 2.8 | EDGE_CASE (example) | empty Ledger |
| 2.9 | Property 3 | |
| 2.10, 2.11 | EXAMPLE/INTEGRATION | injected write failure |
| 2.12 | Property 9 | |
| 3.1-3.4, 3.6-3.11 | EXAMPLE | verbatim-copy and passthrough rules |
| 3.2 | Property 10 | |
| 3.5 | Property 11 | |
| 3.6, 3.7 | Property 15 | |
| 4 (layout/order) | EXAMPLE (4.1-4.7), EDGE_CASE (4.8) | parse the Fixture_Ledger report and assert heading order |
| 5.1, 5.12 | Property 10 | |
| 5.2-5.9, 5.13 | EXAMPLE | |
| 5.10, 5.11 | Property 12 | |
| 6.1, 6.2, 6.7, 6.8 | EXAMPLE | |
| 6.3 | EXAMPLE | one example per row of the next-step table |
| 6.4 | Property 8 | |
| 6.5, 6.6 | Property 3 | |
| 7 (coverage) | EXAMPLE + EDGE_CASE | real data file plus malformed-data-file rejection |
| 8.1, 8.4, 8.5 | EXAMPLE | one per Termination_Status value |
| 8.2, 8.3, 8.6 | Property 13 | |
| 9.1, 9.3, 9.7, 9.8, 9.9 | EXAMPLE/SMOKE | |
| 9.2, 9.4, 9.5 | Property 4 | |
| 10 (theme) | EXAMPLE | parse generated HTML from the Fixture_Ledger |
| 10.9 | Property 2 | |
| 10.6, 10.10 | Property 7 (Palette closure) | |
| 11.1, 11.3-11.7, 11.9 | EXAMPLE | |
| 11.2, 11.8 | Property 14 | |
| 12.1, 12.2, 12.3, 12.5 | Property 7 | |
| 12.4, 12.6, 12.7 | EXAMPLE | |
| 13 (wording) | Property 2 | |
| 14 (consistency) | Property 1 | |
| 15 (zero-config) | EXAMPLE | |
| 16 (verify summary) | EXAMPLE | N itself already proven by Property 3's shared function |
| 17 (demo) | EXAMPLE/INTEGRATION | determinism subsumed by Property 5 |
| 18 (PR template) | SMOKE | |
| 19 (steering file) | SMOKE | |
| 20 (tech constraints) | SMOKE (20.1-20.4, 20.6, 20.7), INTEGRATION (20.5, one timed 2000-entry run) | |
| 2.13, 2.14 | Property 16 + EXAMPLE | malformed lines counted, missing file, unreadable file |
| 9.6 (Markdown escaping) | Property 8 | visible-text round trip through `visibleMd`, plus one manual look at `docs/demo/report.md` on GitHub |
| 22.1-22.3, 22.5 | EXAMPLE | `verify` CLI behavior unchanged, field present, never `undefined` (real `appendEntry` accepts both shapes) |
| 22.4, 22.7 | Property 15 | |
| 22.6 | EXAMPLE | the three named renderings |

**Unit test balance.** Example tests stay on specific scenarios named in the requirements (the Fixture_Ledger's one claim per Verdict, the superseded-then-PROVEN claim, zero-config wording, the empty-Ledger wording, the broken-chain wording, `NO_COLOR` stripping ANSI codes, the demo's tamper output) rather than re-deriving coverage the property tests already give. New unit tests are added only where the prework above found a fixed, small-cardinality rule (a lookup table, one data file, one template file).

## Requirement-to-component traceability

| Requirement | Primary component(s) |
|---|---|
| 1 CI workflow | `.github/workflows/ci.yml`, `.gitattributes`, smoke test |
| 2 Report command | `src/report/command.mjs`, `src/cli.mjs`, `src/report/write.mjs`, `src/report/gaps.mjs` |
| 3 Report model | `src/report/model.mjs`, `src/report/summary.mjs` |
| 4 Layout and order | `src/report/markdown.mjs`, `src/report/html.mjs` |
| 5 Case-file cards | `src/report/model.mjs` (`buildCase`), `src/report/markdown.mjs`, `src/report/html.mjs` |
| 6 Open items / PR line | `src/report/summary.mjs`, `src/report/text.mjs` |
| 7 Coverage table | `src/report/coverage.mjs`, `src/report/probe-coverage.json` |
| 8 Termination status | `src/report/termination.mjs`, `src/report/gaps.mjs` |
| 9 HTML safety | `src/report/html.mjs`, `src/report/text.mjs` (escaping) |
| 10 Forensic noir theme | `src/report/html.mjs`, `src/report/palette.mjs`, `src/report/text.mjs` |
| 11 Evidence board | `src/report/board.mjs`, `src/report/html.mjs` |
| 12 Accessibility | `src/report/palette.mjs` |
| 13 Wording rules | `src/report/text.mjs` |
| 14 Consistency of files | `src/report/facts.mjs` |
| 15 Zero-config report | `src/report/coverage.mjs`, `src/report/summary.mjs`, `src/report/text.mjs` |
| 16 `verify` summary line | `src/cli.mjs` (`runVerify`), `src/report/summary.mjs` |
| 17 `npm run demo` | `scripts/demo.mjs`, `scripts/build-fixture-ledger.mjs`, `test/fixtures/report-ledger.source.json` |
| 18 PR template | `.github/pull_request_template.md` |
| 19 Report steering file | `.kiro/steering/report-wording.md` |
| 20 Technology constraints | all `src/report/*` modules (import discipline) |
| 21 Property/example tests | `test/report/*.test.mjs`, `test/report/arbitraries.mjs` |
| 22 `testsChanged` field | `src/cli.mjs` (`runVerify`), `src/report/model.mjs` |

## Decisions recorded (owner review, Nov 30)

1. **`undefined`-field bug in `runVerify`:** fixed separately before any task of this spec, in its own commit. This design treats it as a precondition (see "Preconditions and assumptions") and contains no workaround for it, only defensive rendering of absent fields.
2. **`gaps.jsonl` as a read-only input:** the Report_Command reads the Ledger, the Tests_Changed_Field recorded in it, and `.toolmark/gaps.jsonl` (read-only, optional), and runs no git command. `command.mjs` reads the file and passes its lines to `parseGaps`. The "gap:" `capture_error` convention is dropped. A gap record or a `capture_error` entry in a group's window forbids COMPLETED; TERMINATED is shown only when the Ledger data proves it; otherwise the status is UNKNOWN with "no event recorded". Facts from `gaps.jsonl` are labelled "from gaps.jsonl (not chain-checked)" because the file is not hash-chained.
3. **Palette:** accepted as a starting point. The Contrast_Test is the rule: the hex values in `src/report/palette.mjs` may be adjusted by the implementation task whenever the test fails, as long as the test then passes.
4. **CI actions:** `actions/checkout` and `actions/setup-node` are accepted. They are GitHub-hosted actions, not npm dependencies, so Requirement 20.1 is not affected.