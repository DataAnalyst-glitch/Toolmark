# Design Document

## Overview

Toolmark-report turns the hash-chained Ledger from toolmark-core into a report that an owner or a pull request reviewer can read in one page. One pure function builds a `Report_Model` from the Ledger lines. Two renderers write the same model as a Markdown file and as one self-contained HTML file. The same spec adds the CI workflow, the `verify` summary line and hint, the additive `testsChanged` field, `npm run demo` with a tamper step, the pull request template and one `fileMatch` steering file. Scope: PRD FR-5, FR-6, FR-9, D1, D5, D6, P9, T4 and requirements 1 to 22 of this spec. Nothing outside those requirements is designed here.

Key decisions:

1. **One model, two renderers.** `buildModel` is the only place that reads the Ledger. `markdown.mjs` and `html.mjs` only format the model. A fact in one file cannot be missing from the other unless a renderer drops it, and a test compares fact sets (Requirement 14).
2. **Position-based trust.** On a broken chain, an entry is trusted only if its line position is below the first broken sequence number. Stored `seq` fields on later lines are never used for ordering or trust.
3. **Fixed_Text lives in one module** (`src/report/text.mjs`). Tests render a neutral Ledger and scan the output, and scan the registry itself. Ledger values are passed as separate segments so that escaping touches only Ledger values.
4. **Facts are tagged by convention.** HTML elements carry `data-fact` and `data-scope`. Markdown uses labelled bullets and header-registered tables. Two small extractors in `facts.mjs` return comparable sets.
5. **One shared Open_Items function** (`summary.mjs`) is used by the report, the Open_Items_Line, the `report` output and the `verify` summary line, so the number N is computed in one place.
6. **One Palette object** generates the inline CSS and the SVG colors. The contrast test reads the same object and then parses the generated HTML to prove no other color is used.
7. **`testsChanged` stores the preview lines.** `verify` computes the changed test and config list once per baseline SHA, prints it in the Dry_Run_Preview, and writes the same list into each `finding` entry.
8. **Demo fixtures are generated from a plain source file** and checked in. A test rebuilds the chain from the source and compares bytes, so the fixture cannot drift.

Research summary (sources named from the specifications and docs; not re-fetched in this session unless stated):

- WCAG 2.1 defines relative luminance and the contrast ratio `(L1 + 0.05) / (L2 + 0.05)` ([W3C WCAG 2.1, relative luminance](https://www.w3.org/TR/WCAG21/#dfn-relative-luminance)). The Contrast_Test implements that formula. The ratios in this document were computed with it on Node v24.15.0 in this session.
- GitHub Flavored Markdown renders raw HTML and extended autolinks (`http://`, `www.`, email) inside text ([GFM spec](https://github.github.com/gfm/)). That is why the Markdown escape function replaces `<`, `>` and autolink triggers.
- `node --test` with no arguments runs `*.test.mjs` files and any `.mjs` file under a `test/` directory ([Node.js test runner docs](https://nodejs.org/api/test.html)). Fixture files under `test/fixtures/` therefore use `.jsonl` and `.json`, and test helpers have no top-level side effects.
- Kiro steering supports `inclusion: fileMatch` with a `fileMatchPattern` ([Kiro steering docs](https://kiro.dev/docs/steering/), summarized in third-party guides; the exact multi-pattern syntax is checked in the Kiro steering panel in the steering task).
- Facts read from the repository on Nov 30, 2026: `appendEntry` throws when a payload value is `undefined` (see "Existing behavior noted, not changed" below).

### Existing behavior noted, not changed

`src/canon.mjs` throws on `undefined` values. `runVerify` builds a `finding` with `exitCode: run.exitCode` and `argv: run.argv ?? ...`. For a `could_not_run` result and for a T-file check these values are `undefined`, so `appendEntry` would throw (checked with a one-line script on Nov 30). The existing tests only cover a passing T-test. The requirements say existing behavior does not change, so this design does not fix it. The new fields `testsChanged` and `testsChangedReason` are never `undefined`. The report handles a `finding` without `exitCode` or `argv` ("not recorded"). The owner decides in the open questions whether to fix this separately.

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
  F --> H[renderMarkdown]
  F --> I[renderHtml with board.mjs and palette.mjs]
  H --> J[writeFilesAtomic: LF, temp file, rename]
  I --> J
  J --> K[.toolmark/report.md and report.html\nor docs/demo/report.md and report.html]
  F --> L[Open_Items_Line printed to stdout]
```

Rules:

- All new report code is under `src/report/`. Every module is one concern and exports few functions.
- Report modules import only `node:` built-ins and these existing modules: `../ledger.mjs` (`parseEntry`, `verifyChain`), `../append.mjs` (`readLines`), `../redact.mjs` (`redact`). They never import `tree.mjs`, `run.mjs`, `config.mjs`, `child_process` or any network module (Requirements 2.3, 2.4, 2.6, 20.2 to 20.4). A smoke test checks the import lists.
- `src/commands.mjs` is a new two-line module that exports `COMMANDS`, the list of owner commands. `cli.mjs` and `report/command.mjs` both import it, so the CLI help, the usage message and the `toolmark init` mention rule (Requirement 15.5) read one list and there is no import cycle.
- No `shell: true` anywhere (the existing smoke test scans `src/` recursively and covers `src/report/`). The existing smoke test also rejects the quoted literals `"safe"`, `"pass"` and `"clear"` in `src/`, so the forbidden-word lists are regular expressions in tests, never quoted words in `src/`.
- Sorting uses explicit numeric or code-unit comparisons, never `localeCompare`. No object keyed by task ids is iterated (numeric-looking keys reorder); Maps and arrays are used. No clock, locale, absolute path or environment value enters a report file.

## Components and Interfaces

### Module list

| File | Concern | Exports |
|---|---|---|
| `src/commands.mjs` | owner command names | `COMMANDS` |
| `src/report/text.mjs` | Fixed_Text registry, segments, escape functions | `T`, `f`, `v`, `plain`, `renderSegs`, `oneLine`, `escapeHtml`, `unescapeHtml`, `escapeMd`, `unescapeMd`, `allFixedText` |
| `src/report/summary.mjs` | parse with positions, Task_Key selection, Open_Items, lines | `withPositions`, `currentClaims`, `summarize`, `nextStep`, `openItemsLine`, `verifySummaryLine`, `VERDICTS`, `REASON_CODES` |
| `src/report/termination.mjs` | Termination_Status pure function | `terminationStatus` |
| `src/report/coverage.mjs` | probe data load and validation, coverage rows | `loadCoverageData`, `validateCoverageData`, `buildCoverage`, `SURFACES`, `STATUSES` |
| `src/report/probe-coverage.json` | probe classifications (data) | none |
| `src/report/model.mjs` | Report_Model builder | `buildModel` |
| `src/report/facts.mjs` | fact registry and two extractors | `FACTS`, `extractFactsMd`, `extractFactsHtml`, `factKey` |
| `src/report/markdown.mjs` | Markdown renderer | `renderMarkdown` |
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
text)` and `v(ledgerValue)`. `renderSegs(segs, target)` calls `escapeHtml`/`escapeMd` only on `"v"` entries, leaving `"f"` entries untouched; this is how the design keeps "escape Ledger values" and "Fixed_Text is never escaped away" true at once (Requirements 9.4, 9.6). `oneLine(segs)` joins the raw (unescaped) text for the plain-text Open items section (Requirement 6.4).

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

### termination.mjs: Termination_Status

Pure function `terminationStatus(group, entries)`. `group` is the list of Current_Claims sharing one Surface. Rule table, each value documented and checked in this order:

| Value | Rule |
|---|---|
| `TERMINATED` | A `run_refused` or a `gaps.jsonl`-sourced record (surfaced as a `capture_error` entry with `reason` starting `"gap:"` — see "Error Handling") exists at a position within the group's window (from the earliest Claim's `pos` to the latest related entry's `pos`). |
| `FAILED` | A `capture_error` entry (not a gap) exists within the window, and no `TERMINATED` condition holds. |
| `COMPLETED` | Every Claim in the group has a Claim_Verdict, the last Ledger entry for the group's surface within the window is a `verdict` or a `tree_snapshot` recorded after every Claim's tick, and no `FAILED` or `TERMINATED` condition holds. `task_success` is never read (Requirement 8.4). |
| `PARTIAL` | At least one Claim in the group has a Claim_Verdict and at least one does not, and no `FAILED`/`TERMINATED` condition holds. |
| `UNKNOWN` | None of the above hold, or the group is empty, or no event-like entry exists in the window (Requirement 8.3, 8.5: shown with "no event recorded"). |

The function returns `{ status, positions }` (the Ledger positions it used, or `[]` for UNKNOWN with no event). Requirement 8.6: a `capture_error` or gap inside the window forbids `COMPLETED` — enforced by checking `FAILED`/`TERMINATED` before `COMPLETED` and never returning `COMPLETED` once either matched.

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
function buildModel(lines, coverageData) {
  const { entries, intact, firstBrokenSeq, headHash } = withPositions(lines);
  const summary = summarize(entries);              // from summary.mjs
  const cases = summary.items.map((it) => buildCase(it, entries));
  const coverage = buildCoverage(coverageData, groupBySurface(cases));
  const terminationGroups = groupBySurface(cases).map((g) => ({ surface: g.surface, ...terminationStatus(g.cases, entries) }));
  const board = cases.length ? layoutBoard(cases, entries) : null;
  return { generatedAtTs: lastTs(entries), intact, firstBrokenSeq, headHash, cases, summary, coverage, terminationGroups, board, entryCount: entries.length };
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
  terminationGroups: { surface, status, positions }[],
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
- **3.6, 3.7**: `testsChanged` is read only from the `finding` entries linked in 3.4's `evidenceIds`; `Object.hasOwn(payload, "testsChanged")` false → `{kind:"missing"}`; `payload.testsChanged === null` → `{kind:"null", reasonSeg}` from `payload.testsChangedReason`; array → `{kind:"list", pathsSegs}`.
- **3.8**: `model.mjs` never imports `verdict.mjs`; `testsChanged` is read after the verdict is already fixed.
- **3.9**: `surfaceInferred = claim.surfaceBasis === "inferred"`; every other Ledger field that carries a `*Basis`-suffixed companion (there are none beyond `surfaceBasis` in the current Ledger types) would be carried the same way, so the rule generalizes without new code when a later spec adds one.
- **3.10**: `evidenceTrail` includes every entry linked by `linkEntriesForClaim` (see below) regardless of `type`; an unrecognized `type` string is still pushed with its raw `type` and renders under that name in both files (the `facts.mjs` extractor treats `type` as an opaque string).
- **3.11**: every `Seg` wraps a Ledger value in `["v", ...]`; `renderSegs` is the only place `redact` + `escape*` run together.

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
- Escape every Ledger-sourced value for its target (HTML text/attribute, or Markdown with `<`→`&lt;`, `>`→`&gt;`); never escape Fixed_Text.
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

`escapeHtml(s)` replaces `&`, `<`, `>`, `"` and `'` (text context is a superset-safe choice for attribute context too, so one function serves both, matching Requirement 9.4's "text and attribute contexts"). `escapeMd(s)` replaces `<` with `&lt;`, `>` with `&gt;`, backtick with `` ` `` plus a zero-width joiner break (so a Ledger value cannot close a fenced code span), `|` with `\|` (so it cannot close a table cell), and a leading `#`, `-`, `*`, `>` or digit-dot sequence is prefixed with a zero-width space (so it cannot start a Markdown heading, list item or blockquote at the start of a line); it also neutralizes GFM autolink triggers (`http://`, `https://`, `www.`, bare `@`-containing tokens) by inserting a zero-width space after the scheme/prefix, per the GFM extended-autolink rule cited in "Research summary". `unescapeHtml`/`unescapeMd` are the inverse functions used only by the two `facts.mjs` extractors, so a fact value compares equal across both files regardless of which escaping was applied.

**The Markdown fixed-text rule for `<`/`>` (Requirement 21.10's Fixed_Text half).** `renderMarkdown` never writes a literal `<` or `>` in its own prose; the only two cases where one appears in the rendered Markdown file are (a) inside a `["v", ...]` segment, already escaped by `renderSegs`, and (b) inside a fenced code block (triple backtick) used for the Dry_Run_Preview-style command/argv display and the hash/fingerprint display — fenced code spans are the "code fences defined by the design" named in Requirement 21.10, and a test statically scans `markdown.mjs`'s own template strings (outside fenced blocks) for a literal `<` or `>` character to guarantee this.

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

### facts.mjs: fact-set extraction design

A **fact** is one displayed, Ledger-traceable value together with the scope that identifies which Case/row it belongs to. `FACTS` lists the fact kinds once (`caseNumber`, `claimId`, `specPath`, `verdict`, `reasonCode`, `reasonText`, `evidenceId`, `command`, `exitCode`, `durationMs`, `baselineSha`, `treeFingerprint`, `testsChanged`, `afterBreakLabel`, `evidenceTrailItem`, `claimHistoryItem`, `surfaceRowStatus`, `terminationStatus`, `openItem`, `openItemsLine`, `headHash`), matching Requirement 14.2's list exactly.

**HTML tagging.** Every element that renders a fact value carries `data-fact="<kind>"` and `data-scope="<caseNumber-or-surface-or-root>"`, for example `<span data-fact="verdict" data-scope="3">CONTRADICTED</span>`. No `data-fact` element is ever an `on*` attribute or inside a `<script>` (ruled out structurally by Requirement 9.2). `extractFactsHtml(html)` parses the file with a small built-in-only scanner (a regular expression over `<tag ... data-fact="k" data-scope="s" ...>value</tag>`, sufficient because the generator fully controls the markup shape — no third-party HTML parser dependency is added, matching Requirement 20.1) and returns a `Set` of `` `${kind}\u0000${scope}\u0000${unescapeHtml(value.trim())}` `` strings (`factKey(kind, scope, value)` builds this key so both extractors agree on the format).

**Markdown convention.** Each fact value is written as `` `kind:scope` value `` using a zero-width-joined inline marker that is invisible when rendered but greppable in source: `renderSegs` for a fact-bearing segment emits the value preceded by a Markdown comment-like span `<!--f:kind:scope-->` immediately before the escaped value and `<!--/f-->` immediately after (HTML comments are permitted in Markdown source and GitHub does not render them, but `extractFactsMd` reads the raw file text, not a rendered DOM, so this is a parseable convention rather than a rendering dependency). `extractFactsMd(md)` scans for `<!--f:(\w+):(\w+)-->(.*?)<!--\/f-->` non-greedily and returns the same `factKey` `Set` after `unescapeMd`. These markers are never `<script`, never an `on*` attribute, and contain no URL, so they do not interact with Requirement 9's HTML-safety rules (they only ever appear in the Markdown_Report).

**Property 1** (fact-set parity) generates a random valid Ledger, renders both files, extracts both sets, and asserts set equality; because both extractors key on the same `(kind, scope, unescaped value)` triple, a mismatch in either renderer's wording (not value) does not cause a false pass, since the compared value is always the unescaped raw value, not the surrounding prose.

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

### Demo script design

`scripts/demo.mjs`:

1. Resolve `test/fixtures/report-ledger.jsonl` relative to the script's own path (`import.meta.url`), never `process.cwd()`, so the script works from any invocation directory.
2. `readLines`-equivalent read of that one file (no `.toolmark/` involved), `buildModel`, `renderMarkdown`, `renderHtml`, `writeFilesAtomic` to `docs/demo/report.md` and `docs/demo/report.html` resolved the same way, under the repository root (two levels up from `scripts/`).
3. Print both paths.
4. Tamper step: `mkdtempSync` a temp directory, copy the fixture file there, flip one byte in a line past the first few entries (chosen deterministically, e.g. the character at a fixed offset in the middle entry, so the step is reproducible), run `verifyChain` (imported from `src/ledger.mjs`, the same function `ledger-verify` uses) on the copy's lines, print `` `Ledger chain broken at seq ${firstBrokenSeq}.` `` (reusing the exact wording `ledgerVerify` in `cli.mjs` already prints, factored out as a one-line shared helper if convenient, or simply duplicated as a literal string matching it exactly — duplication here is acceptable since it is one short, tested string).
5. Print the Open_Items_Line of the demo report (from `summary`/`summarize` over the untouched fixture) and the HTML_Report path as the last line (Requirement 17.9).
6. Delete the temp directory.

No fixture is regenerated at demo time; `scripts/build-fixture-ledger.mjs` is a separate, manually-run generator whose output is committed, keeping `npm run demo` fast (Requirement 17.10) and free of any dependency on `git` or write access to `test/fixtures/`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Fact-set parity between Markdown and HTML

For any valid Ledger, the fact set extracted from the rendered Markdown_Report equals the fact set extracted from the rendered HTML_Report.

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

For any valid Ledger, rendering it twice produces byte-identical Markdown_Report and HTML_Report content, and the displayed report time equals the UTC time of the last Ledger entry, not the wall-clock time at render.

**Validates: Requirements 2.7, 21.5**

### Property 6: The report command never mutates the Ledger

For any valid Ledger, running the Report_Command appends no entry to the Ledger file, and `verifyChain` returns the same `intact`, `count` and `headHash` before and after the command runs.

**Validates: Requirements 2.3, 21.6**

### Property 7: The contrast function is correct and the Palette is closed

For any two Palette colors, `contrastRatio` is symmetric in the order of its arguments and returns a value between 1 and 21; for every pair declared in `PALETTE.PAIRS` (including the tape strip, the Verdict_Stamp pairs, the SVG shape/text pairs and the print theme), the ratio is at least 4.5; for any string color found in the generated inline CSS or the generated SVG markup, that color string is one of the values in `PALETTE`.

**Validates: Requirements 12.1, 12.2, 12.3, 12.5, 21.7**

### Property 8: The Markdown report contains no raw angle bracket from a Ledger value

For any strings used as task text, reason text, command output, path and specPath, the rendered Markdown_Report contains no raw `<` and no raw `>` that originates from a Ledger value (each is escaped to `&lt;`/`&gt;`), and the Fixed_Text portion of the Markdown_Report contains no `<` and no `>` outside the code-fence style path/command blocks defined by `markdown.mjs`.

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

### Property 13: Termination_Status never reports COMPLETED across a capture gap

For any group of Current_Claims sharing a Surface and any placement of `capture_error` entries or gap records at arbitrary positions, `terminationStatus` does not return `COMPLETED` for that group when such an entry's position lies within the group's window, and returns `UNKNOWN` with an empty position list when no event-like entry exists in the window.

**Validates: Requirements 8.2, 8.3, 8.6**

### Property 14: The Evidence_Board shows only Ledger-derived or Fixed_Text values and respects the 60-item cap

For any valid Ledger, every text value shown on the Evidence_Board or the Board_Table is either one of the Fixed_Text label strings or a value traceable to a specific Ledger field; for any number of Ledger entries linked to Current_Claims, the board shows the first 60 in ascending position order and states the correct count left out when more than 60 exist, while the Board_Table lists every one of them.

**Validates: Requirements 11.2, 11.8**

### Property 15: The test-change rendering is one of three shapes and never changes the Verdict

For any `finding` entry with a generated Tests_Changed_Field (a list of paths, `null` with a reason, or the field absent), the Report_Model renders exactly one of "recorded at verify time" with the list, "not recorded (finding predates this field)", or "not determined" with the reason, and the Verdict of the Claim linked to that `finding` is the same as it would be for an identical `finding` without the field.

**Validates: Requirements 3.6, 3.7, 22.4, 22.7**

## Error Handling

| Condition | Where | Behavior |
|---|---|---|
| Ledger file missing or empty | `buildModel` | Returns a model with `cases: []`, `entryCount: 0`, `headHash` = 64 zeros; renderers print "no claims recorded"; `report/command.mjs` exits 0 (Requirement 2.8). |
| Ledger chain broken | `withPositions` | `intact: false`, `firstBrokenSeq` set; model still builds from the trusted-and-untrusted entries together (trust is per-entry, not all-or-nothing); `report/command.mjs` exits 1 after writing both files (Requirement 2.9). |
| A Ledger line fails `parseEntry` before the chain is otherwise broken | `withPositions` | Treated exactly like `verifyChain`: that line's position becomes `firstBrokenSeq`; the entry itself is omitted from `entries` (it has no usable payload) but its position still marks the trust boundary. |
| `probe-coverage.json` missing or fails `validateCoverageData` | `report/command.mjs` | Prints "coverage data is missing or invalid: `<path>`; the report cannot classify Kiro surfaces until it is restored or reset to the template" and exits 1. The report writes nothing in this case (coverage is required input, unlike git). |
| Report file cannot be written (permission, disk full, path too long) | `write.mjs` / `report/command.mjs` | `writeFilesAtomic` throws a typed error with the path and `err.code`; `report/command.mjs` catches it, prints "could not write `<path>` (`<code>`); check that the directory exists and is writable, then run `node src/cli.mjs report` again", exits non-zero; the previous file (if any) is untouched because the temp-file-then-rename sequence never started the rename (Requirement 2.10, 2.11). |
| `finding` payload missing `exitCode` or `argv` (pre-existing `could_not_run`/T-file findings, see "Existing behavior noted, not changed") | `buildCase` | `run.exitCode` / `run.argvSeg` render as "not recorded"; this is a display fallback, not a fix to `cli.mjs`. |
| `gaps.jsonl`-sourced record surfaced in the Ledger as a `capture_error` with `reason` starting `"gap:"` | `termination.mjs` | Treated as the `TERMINATED` condition (see rule table); this is the only place a gap record (which toolmark-core writes outside the hash chain) is referenced, and only by convention of the `reason` prefix a future collector task would add — if no such entries exist yet, `TERMINATED` simply never triggers from this path and the design still holds. |
| `.toolmark/report.md` or `.toolmark/report.html` directory does not exist | `writeFilesAtomic` | Creates `.toolmark/` with `mkdirSync(..., {recursive: true})` before writing, matching `append.mjs`'s existing pattern. |
| Demo tamper step cannot copy the fixture (disk/permission) | `scripts/demo.mjs` | Prints the OS error and exits non-zero; never touches the checked-in fixture or `docs/demo/` (Requirement 17.8). |
| `verify`'s git call for the Dry_Run_Preview fails (git missing, unknown baseline, not a repository) | `cli.mjs` (existing `changedSince`, already returns `null` on failure) | `testsChanged` is set to `null` and `testsChangedReason` is set to a fixed string identifying which of the three causes applies, read from `changedSince`'s existing null-cause surface — `changedSince` does not currently distinguish causes, so this design adds no new distinction and uses one reason text: "git could not report changed files for this baseline" (Requirement 22.3). |

## Testing Strategy

**Dual approach.** Unit/example tests cover fixed-shape facts (CI file contents, template contents, steering front matter, zero-config wording, broken-chain example, demo output) where iterating 100 random inputs adds no value. Property tests (via `fast-check`, `node:test`, minimum 100 runs each, same style as `test/verdict.test.mjs`) cover every pure transformation that varies meaningfully with Ledger content: model building, rendering, escaping, counting and the Palette math.

**Why PBT applies here.** `buildModel`, `withPositions`, `summarize`, `terminationStatus`, `renderMarkdown`, `renderHtml`, `layoutBoard`, `contrastRatio` and `extractFactsMd`/`extractFactsHtml` are pure functions over Ledger-shaped data or over a fixed Palette object, with no network, filesystem or model call inside them — a natural fit for property-based testing (parsers/serializers/transformations over a large structured input space). `scripts/demo.mjs`, the CI workflow file, the PR template and the steering file are fixed artifacts or thin I/O wrappers, where PBT would not find more bugs than one or two examples — these use example and smoke tests instead, per the "When NOT to Use Property-Based Testing" guidance.

**Property test tagging.** Each property test file includes a comment `// Feature: toolmark-report, Property N: <property title>` directly above the `test()` call, and imports a shared Ledger-entry arbitrary from a new `test/report/arbitraries.mjs` helper (built with `fast-check`'s `fc.record`/`fc.array`/`fc.oneof`, no new dependency) that generates valid `claim`, `verdict`, `finding`, `tree_snapshot`, `capture_error`, `hook_event`, `claim_source`, `run_not_approved` and `run_refused` payloads consistent with the shapes in `extract.mjs`, `verdict.mjs` and `ledger.mjs`, then serializes them through the real `buildEntry`/`serializeEntry` so every generated Ledger is a Ledger the real parser accepts.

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
| 9.2, 9.4, 9.5, 9.6 | Property 4 | |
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
| 22.1-22.3, 22.5 | EXAMPLE | `verify` CLI behavior unchanged, field present |
| 22.4, 22.7 | Property 15 | |
| 22.6 | EXAMPLE | the three named renderings |

**Unit test balance.** Example tests stay on specific scenarios named in the requirements (the Fixture_Ledger's one claim per Verdict, the superseded-then-PROVEN claim, zero-config wording, the empty-Ledger wording, the broken-chain wording, `NO_COLOR` stripping ANSI codes, the demo's tamper output) rather than re-deriving coverage the property tests already give. New unit tests are added only where the prework above found a fixed, small-cardinality rule (a lookup table, one data file, one template file).

## Requirement-to-component traceability

| Requirement | Primary component(s) |
|---|---|
| 1 CI workflow | `.github/workflows/ci.yml`, `.gitattributes`, smoke test |
| 2 Report command | `src/report/command.mjs`, `src/cli.mjs`, `src/report/write.mjs` |
| 3 Report model | `src/report/model.mjs`, `src/report/summary.mjs` |
| 4 Layout and order | `src/report/markdown.mjs`, `src/report/html.mjs` |
| 5 Case-file cards | `src/report/model.mjs` (`buildCase`), `src/report/markdown.mjs`, `src/report/html.mjs` |
| 6 Open items / PR line | `src/report/summary.mjs`, `src/report/text.mjs` |
| 7 Coverage table | `src/report/coverage.mjs`, `src/report/probe-coverage.json` |
| 8 Termination status | `src/report/termination.mjs` |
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

## Open questions for the owner

1. **Pre-existing `undefined`-field bug in `runVerify`.** `appendEntry` throws on a `finding` payload with `exitCode: undefined` or `argv: undefined` (a `could_not_run` result, or a T-file check). This happens today, before this spec, and the requirements say existing behavior must not change. The design documents it and renders around it ("not recorded"), but `verify` itself would still throw in that case. Confirm whether this is tracked separately or stays out of scope for `toolmark-report`.
2. **Gap records (`gaps.jsonl`) and Termination_Status.** `gaps.jsonl` is written outside the hash chain by `collector.mjs` and is not read by `buildModel` (the Report_Command reads only the Ledger, per Requirement 2.6, and `gaps.jsonl` is not the Ledger). The design treats a `capture_error` entry with a `"gap:"`-prefixed reason as the Termination_Status signal for a true gap, but no code today writes such an entry. Confirm whether a later task should have the collector mirror a gap into the Ledger as a `capture_error`, or whether `TERMINATED` should instead be judged only from `run_refused` and from the existing `capture_error` type, dropping the `"gap:"` convention.
3. **Palette exact colors.** The values and ratios above were computed in this session with the WCAG formula and are a specific, workable palette (all checked pairs ≥ 6.92:1, well above the 4.5:1 floor), but the owner has not seen them. Confirm the hex values in `src/report/palette.mjs` before the implementation task, or treat them as a starting point the implementation task may adjust as long as the contrast test still passes.
4. **CI step for `npm run demo`.** Requirement 20.1 says this feature adds no new dependency; the CI workflow design uses `actions/checkout` and `actions/setup-node`, which are GitHub Actions, not npm packages. Confirm this reading is acceptable, since the existing design document for `toolmark-core` has no CI workflow to compare against.
