# Implementation Plan: toolmark-report

## Overview

Node.js ES modules, zero new dependencies, one file per module of the `design.md` Components table, built in dependency order: CI, `testsChanged`, text and escapes, palette, summary, gaps and termination, coverage, model, facts and Markdown, board and HTML, write and command, CLI wiring, checkpoint, PR template and steering, demo, checkpoint. Language: JavaScript (ESM, `.mjs`), tests with `node:test` and `fast-check` (already installed as a dev dependency by toolmark-core). Each task names the requirements it covers, the design section it follows, and the local command that checks it.

How to run: Supervised mode, one task at a time, never "Run all tasks".

Check convention (copied from `toolmark-core/tasks.md`): each task or sub-task has one line `- Check: \`node --test test/<name>.test.mjs\``, with a flat file under `test/` named `report-<module>.test.mjs`. Property test sub-tasks use the same test file as their parent task, as in toolmark-core. Property sub-tasks are required, not optional (no `*`), as in toolmark-core. Shared test helpers (no top-level side effects) are not test files and have no Check line.

PRECONDITION (owner action, not a task): the separate commit that fixes `runVerify` so that `finding` entries are appended without `undefined` values (design, "Preconditions and assumptions", item 1) has already landed. Task 2 relies on it and adds no workaround.

Existing core modules stay unchanged in behavior. Only `src/cli.mjs` changes: task 2 (the `testsChanged` field) and task 12 (the `report` subcommand, `COMMANDS` import, the `verify` summary line and `NO_COLOR`). Report modules created by this spec may receive additive Fixed_Text entries in `src/report/text.mjs` only if a later task finds a missing entry; the task then re-runs `node --test test/report-text.test.mjs`.

Decision for the demo check (Requirement 1.11, 1.12): `npm run demo` does not exist when task 1 runs. Task 1 therefore writes the demo check step guarded with `if: hashFiles('scripts/demo.mjs') != ''`, so the workflow and its smoke test are complete and green from the start and no later task adds a new step. Task 15 removes the guard in the same commit that adds `scripts/demo.mjs`, `docs/demo/` and the `demo` script, and its test asserts that the step has no `if:` line.

## Tasks

- [x] 1. Add the CI workflow, the `.gitattributes` rule and the CI smoke test
  - Create `.github/workflows/ci.yml` as in design "CI workflow": triggers `push` and `pull_request`; one job with matrix `ubuntu-latest` and `windows-latest`; `actions/checkout@v4`; `actions/setup-node@v4` with Node `24`; `git config --global user.email` and `user.name` steps before tests; `npm ci`; `npm test`; then the demo check step (`npm run demo`, then `git diff --exit-code -- docs/demo` and `git ls-files --others --exclude-standard -- docs/demo` must list nothing), with `shell: bash` and the guard `if: hashFiles('scripts/demo.mjs') != ''` (see Overview); `permissions: contents: read` only; no `secrets`, no deploy, publish or release step
  - Create `.gitattributes` with the rule `docs/demo/** text eol=lf`
  - `README.md` exists, so add a CI status badge as the first badge line after the title, linking to the workflow runs (`actions/workflows/ci.yml`); take owner and repository name from `git remote get-url origin`, and if no remote exists stop and ask the owner
  - Smoke test in `test/report-ci.test.mjs`: parses `ci.yml` as text and checks criteria 1.2 to 1.8, 1.11 and 1.12 (the guard line is allowed, the run lines must be present), and reads `.gitattributes` for 1.13; also checks that `README.md` contains `actions/workflows/ci.yml` (1.10)
  - Reuses unchanged: nothing from `src/`
  - Design section: CI workflow (`.github/workflows/ci.yml`)
  - Check: `node --test test/report-ci.test.mjs`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 1.10, 1.11, 1.12, 1.13, 20.1_

- [x] 2. Record `testsChanged` in `verify` findings
  - Add `collectTestsChanged(root, baselineSha)` in `src/cli.mjs` (not in `src/report/`, because it calls `changedSince`): returns `{ testsChanged: string[] }` or `{ testsChanged: null, testsChangedReason: "git could not report changed files for this baseline" }`; it reuses the same `TEST_OR_CONFIG` filter, the same `changedSince` call and the same per-baseline `cache` Map as the Dry_Run_Preview, so the preview and the stored field come from one git call
  - Spread the return value into each `finding` payload in `runVerify`; never `undefined`; `testsChangedReason` present if and only if `testsChanged` is `null`
  - No change to Verdict lines, exit codes or approval behavior; the Verdict function is not touched
  - Example tests in `test/report-testschanged.test.mjs` (temp git repo): list shape equals the preview list, untracked test file included, unknown baseline gives `null` plus reason, both shapes are accepted by the real `appendEntry`, the verdict for a claim is the same with and without the field
  - Reuses unchanged: `src/tree.mjs` (`changedSince`), `src/append.mjs`, `src/verdict.mjs`, `src/run.mjs`, `src/config.mjs`; existing `test/cli.test.mjs` must pass without change
  - Design section: Requirement 22: the `testsChanged` field, Preconditions and assumptions
  - Check: `node --test test/report-testschanged.test.mjs`
  - _Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 20.6_

- [x] 3. Implement `src/commands.mjs` and `src/report/text.mjs` (Fixed_Text registry and escape functions)
  - [x] 3.1 Implement the registry, segments and escape functions
    - `src/commands.mjs` exports `COMMANDS` (`verify`, `ledger-verify`, `head`, `report`)
    - `text.mjs` exports `T` (frozen; every heading, label, hint and template used by later modules, per the design layout and Markdown_Report layout), `f`, `v`, `plain`, `renderSegs`, `oneLine`, `escapeHtml`, `unescapeHtml`, `escapeMd`, `codeSpanMd`, `visibleMd`, `normalizeNl`, `allFixedText`, `FORBIDDEN_WORDS`, `NAMED_RESTRICTIONS`
    - Escaping rules as in design "Markdown and HTML escaping functions": GFM backslash escapes and code spans only, no zero-width character, no entity; Fixed_Text is never escaped
    - Example tests in `test/report-text.test.mjs`: `allFixedText(COMMANDS)` has none of the Forbidden_State_Words, "compliant", "compliance", "admissible", "admissibility", "tamper-proof", "first", "unique", "unmatched", "autopsy"; `T` and the template strings of the Markdown renderer have no `<` or `>`; `escapeHtml` on `<script>alert(1)</script>`; one example per escape rule (URL, `@`, leading space, backtick run, pipe in a cell, leading `-`, `1.`, `&lt;`)
    - Reuses unchanged: `src/redact.mjs` (`redact`, called inside `renderSegs`)
    - Design section: text.mjs: Fixed_Text and segments, Markdown and HTML escaping functions, Wording-rule enforcement
    - Check: `node --test test/report-text.test.mjs`
    - _Requirements: 9.4, 9.6, 10.9, 13.1, 13.2, 13.3, 13.4, 13.6, 3.11, 20.2_

  - [x] 3.2 Write property test for Markdown escaping
    - **Property 8: Markdown escaping round-trips to the visible text and never lets a Ledger value change the layout**
    - **Validates: Requirements 6.4, 9.6, 21.10**
    - Design section: Correctness Properties
    - Check: `node --test test/report-text.test.mjs`

- [x] 4. Implement `src/report/palette.mjs` (Palette, contrast function, CSS generator)
  - [x] 4.1 Implement `PALETTE`, `PAIRS`, `contrastRatio`, `buildCss`
    - One Palette object holds every color (charcoal background, restrained amber, green, red, light print theme); `contrastRatio` uses the WCAG relative-luminance formula with no dependency; `buildCss` generates the inline CSS (14px body, no smaller `font-size`, link `:focus-visible` outline of at least 2px in a Palette color, `@media print` light theme, no `url(`, no `@import`, no animation or transition, monospace family for hashes) from the Palette only
    - `PAIRS` declares every text and background pair, including text on the tape strip, on each Verdict_Stamp, on SVG shapes and in the print theme; the hex values may be adjusted here until the test passes (design "Decisions recorded", item 3)
    - Example tests in `test/report-palette.test.mjs`: every pair in `PAIRS` has a ratio of at least 4.5, the focus outline color meets 4.5 against its background, `buildCss` output uses only Palette colors, no `font-size` below 14px, the `@media print` block exists
    - Reuses unchanged: nothing from `src/`
    - Design section: Palette decision, Accessibility checks (D5), Decisions recorded item 3
    - Check: `node --test test/report-palette.test.mjs`
    - _Requirements: 10.1, 10.10, 12.1, 12.2, 12.4, 12.5, 12.6, 12.7, 9.3, 9.8, 9.9_

  - [x] 4.2 Write property test for the contrast function
    - **Property 7: The contrast function is correct and the Palette is closed**
    - **Validates: Requirements 12.1, 12.2, 21.7**
    - Design section: Correctness Properties
    - Check: `node --test test/report-palette.test.mjs`

- [x] 5. Implement `src/report/summary.mjs` (positions, Current_Claims, Open_Items, summary lines)
  - [x] 5.1 Implement `withPositions`, `currentClaims`, `summarize`, `nextStep`, `openItemsLine`, `verifySummaryLine`, `VERDICTS`, `REASON_CODES`
    - Trust is by line position, never by the stored `seq` field; Task_Key is `specPath` plus `taskId`; Open_Item rule and the next-step table as in the design; a Claim without a verdict counts as UNKNOWN; this one function backs the report, the `report` output and the `verify` summary line
    - Create the shared test helper `test/report-arbitraries.mjs` (no top-level side effects): valid Ledger generator that serializes through the real `buildEntry` and `serializeEntry`, a `gapLines` generator, an `awfulString` generator
    - Example tests in `test/report-summary.test.mjs`: one example per row of the next-step table, same `taskId` in two specs gives two Current_Claims, PROVEN claim after a break counts as an Open_Item, zero-config claims give UNKNOWN NO_VERIFIER with "add a verifier", the Open_Items_Line has the four counts and the head hash, `Open items before merge: 0` has no Forbidden_State_Word
    - Reuses unchanged: `src/ledger.mjs` (`parseEntry`, `verifyChain`), `src/report/text.mjs`
    - Design section: summary.mjs: Task_Key, Current_Claim and Open_Items
    - Check: `node --test test/report-summary.test.mjs`
    - _Requirements: 3.2, 5.1, 5.12, 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 6.8, 2.9, 15.3, 16.2, 16.3_

  - [x] 5.2 Write property test for the Open_Items count
    - **Property 3: Open_Items count is consistent under an intact or a broken chain**
    - **Validates: Requirements 2.9, 6.1, 6.2, 6.5, 6.6, 21.3**
    - Design section: Correctness Properties
    - Check: `node --test test/report-summary.test.mjs`

  - [x] 5.3 Write property test for Current_Claim selection and case numbering
    - **Property 10: Current_Claim selection and case numbering are correct for any claim set**
    - **Validates: Requirements 3.2, 5.1, 5.12**
    - Design section: Correctness Properties
    - Check: `node --test test/report-summary.test.mjs`

- [x] 6. Implement `src/report/gaps.mjs` and `src/report/termination.mjs`
  - [x] 6.1 Implement `parseGaps` and `terminationStatus`
    - `parseGaps(lines)` is pure and never throws: valid Gap_Records in file order, empty lines skipped, every other non-empty line ignored and counted; `present: false` for a missing file, `unreadableFile: true` for an unreadable one
    - `terminationStatus(group, entries, gaps)` follows the six-row rule table in order; `TERMINATION_MARKERS` has empty lists today, so TERMINATED and FAILED are never returned for a toolmark-core Ledger; COMPLETED never rests on `task_success`; every UNKNOWN has empty `positions`
    - Example tests in `test/report-termination.test.mjs`: one example per Termination_Status value, a `capture_error` in the window blocks COMPLETED and PARTIAL, a gap record in the window blocks them, missing and unreadable gap file, malformed lines counted
    - Reuses unchanged: `src/report/summary.mjs` (positioned entries)
    - Design section: gaps.mjs, termination.mjs
    - Check: `node --test test/report-termination.test.mjs`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 2.13, 2.14_

  - [x] 6.2 Write property test for Termination_Status
    - **Property 13: Termination_Status never guesses and never reports COMPLETED across a capture gap**
    - **Validates: Requirements 8.2, 8.3, 8.6, 21.13**
    - Design section: Correctness Properties
    - Check: `node --test test/report-termination.test.mjs`

  - [x] 6.3 Write property test for gap file parsing
    - **Property 16: `gaps.jsonl` handling never crashes and counts every unreadable line** (the `parseGaps` half; the report half is task 11.5)
    - **Validates: Requirements 2.13, 2.14, 21.12**
    - Design section: Correctness Properties
    - Check: `node --test test/report-termination.test.mjs`

- [x] 7. Implement `src/report/coverage.mjs` and `src/report/probe-coverage.json`
  - `SURFACES` in the fixed order IDE, CLI, sub-agent, Web, Crew; `STATUSES`; `loadCoverageData`, `validateCoverageData` (rejects an unknown surface, an unknown status or a missing `version`), `buildCoverage`
  - Data file with IDE, CLI and sub-agent classifications citing `docs/probes/README.md`, and empty objects for Web and Crew so those rows show "Not tested in this project"; no Surface_Row is labelled with a Forbidden_State_Word
  - Coverage_Count, the `coverage 0 of M: no verifier configured` condition and the UNKNOWN reason-code counts are computed here from the summary result
  - Example tests in `test/report-coverage.test.mjs`: five rows in order, empty surface shows the Not_Tested_Label, malformed data file rejected with each error, per-surface claim counts, zero-config text, reason-code counts
  - Reuses unchanged: `src/report/summary.mjs`, `src/report/text.mjs`
  - Design section: coverage.mjs: Surface_Row data
  - Check: `node --test test/report-coverage.test.mjs`
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 15.2_

- [x] 8. Implement `src/report/model.mjs` (Report_Model)
  - [x] 8.1 Implement `buildModel`, `buildCase`, `linkEntriesForClaim`
    - `buildModel(lines, coverageData, gaps)` has no I/O; copies Verdict, reason and evidence ids verbatim from `verdict` entries and never imports `verdict.mjs`; run data from linked `finding` entries; tree fingerprint from the first `tree_snapshot` after the Claim position; the three `testsChanged` renderings (list, `missing`, `null` with reason); surface and `(inferred)`; Evidence_Trail with unknown entry types kept under their type name; Claim_History; defensive "not recorded" for absent `exitCode`, `argv`, `durationMs`; every Ledger string wrapped as a `["v", ...]` segment; empty Ledger gives `cases: []`, head hash of 64 zeros
    - Entries passed to terminationStatus carry the ledger entry ts (withPositions drops it today), so gap records older than a claim do not block COMPLETED or PARTIAL; add an example test for an old gap record.
    - Example tests in `test/report-model.test.mjs`: verbatim copy, empty Ledger, broken chain flags, unknown entry type in the trail, the three `testsChanged` renderings (22.6), superseded-then-PROVEN claim history, a `[REDACTED]` value unchanged
    - Reuses unchanged: `src/ledger.mjs`, `src/append.mjs` (`readLines`, by the caller only), `src/redact.mjs`, `src/report/summary.mjs`, `gaps.mjs`, `termination.mjs`, `coverage.mjs`
    - Design section: model.mjs: Report_Model, Report_Model construction rules
    - Check: `node --test test/report-model.test.mjs`
    - _Requirements: 2.8, 2.9, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.11, 5.2, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.11, 5.12, 13.7, 13.8, 13.9, 22.6_

  - [x] 8.2 Write property test for tree fingerprint selection
    - **Property 11: Tree fingerprint selection picks the first snapshot after the tick**
    - **Validates: Requirements 3.5**
    - Design section: Correctness Properties
    - Check: `node --test test/report-model.test.mjs`

  - [x] 8.3 Write property test for the Evidence_Trail
    - **Property 12: Evidence_Trail membership and ordering**
    - **Validates: Requirements 3.10, 5.10, 5.11**
    - Design section: Correctness Properties
    - Check: `node --test test/report-model.test.mjs`

  - [x] 8.4 Write property test for the test-change rendering
    - **Property 15: The test-change rendering is one of three shapes and never changes the Verdict**
    - **Validates: Requirements 3.6, 3.7, 22.4, 22.7**
    - Design section: Correctness Properties
    - Check: `node --test test/report-model.test.mjs`

- [x] 9. Implement `src/report/facts.mjs` and `src/report/markdown.mjs`
  - `facts.mjs` exports `FACTS`, `MD_LAYOUT` (every Markdown heading, case row label and table column in one table), `factKey`, `extractFactsMd`; the HTML extractor is added in task 10
  - `renderMarkdown(model)` follows the fixed layout: first line with `verification coverage N of M tasks`, Summary table, one "Case file N" section per Current_Claim with "Cause of verdict", "Examination" and "Claim history", Coverage with "Termination status" and "Capture gaps" (label "from gaps.jsonl (not chain-checked)", `n unreadable gap lines`), "Open items" (one plain bullet per item, no HTML markup), "What this report does not show", "Pull request line" in a fenced block; no marker or hidden text; LF only; hashes in code spans; no `<` or `>` in its own prose; "no claims recorded" with the cards omitted when there are no claims; the `Ledger chain broken at seq N` line and the "after the break: not trusted" labels
  - Example tests in `test/report-markdown.test.mjs`: heading order on the Fixture-style model, each Verdict word present, Open items line equals the `oneLine` text, broken chain, zero-config text, empty Ledger text, no CR, `extractFactsMd` returns the expected keys for one small model
  - Reuses unchanged: `src/report/text.mjs`, `model.mjs`, `summary.mjs`
  - Design section: Markdown_Report layout (fixed), facts.mjs: fact-set extraction design
  - Check: `node --test test/report-markdown.test.mjs`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10, 5.12, 5.13, 6.4, 7.6, 7.7, 7.8, 13.5, 14.2, 14.3, 2.12, 2.13, 2.14_

- [x] 10. Implement `src/report/board.mjs` and `src/report/html.mjs`
  - [x] 10.1 Implement `layoutBoard`, `renderBoardSvg`, `renderHtml` and `extractFactsHtml`
    - `board.mjs`: deterministic lane layout, labelled red-string lines between consecutive items, history-to-current line, 60-item cap with the "left out" count, `<title>` and `<desc>` with counts, Board_Table rows for every item (never truncated), all colors from `PALETTE`
    - `html.mjs`: one self-contained file, inline `<style>` from `buildCss`, `lang`, `<title>`, ordered headings; header with the one inline SVG (fog and moon, text alternative) and the line "Every tick leaves a mark."; one amber evidence-tape strip; sections in the same order as the Markdown_Report with the board and Board_Table after the cards and before the coverage table; `data-fact` and `data-scope` on every fact element; coverage bar labelled `N of M tasks`; Verdict_Stamp with word text and a different border style per Verdict; headings "Case file", "Examination", "Cause of verdict"; escape every Ledger value through `renderSegs`; no `<script`, no `on*` attribute, no `<link`, no `@import`, no `url(`, no external URL, no web font, no animation
    - Add `extractFactsHtml` to `facts.mjs` (additive; built-in regular expression only)
    - The Open items bullet in the HTML_Report reuses `openItemSegs` from `src/report/facts.mjs`, so the Markdown and HTML bullet text are the same.
    - The HTML tags exactly the fact set that `facts.mjs` `MD_LAYOUT` defines (Summary: only Ledger head hash; coverage: only the four capture-source columns, not Probe file or Claims).
    - Task text and every plain string from the model (`claimId`, `specPath`, `taskId`, `baselineSha`, `evidenceIds`) are escaped; a task text `<script>x</script>` shows as text and adds no element.
    - Example tests in `test/report-html.test.mjs`: the generated file contains none of the banned constructs, a task text of `<script>alert(1)</script>` is shown as characters, each Verdict stamp has its word, every color in the generated CSS and SVG is a Palette color, no `font-size` below 14px, link focus rule present even with no link, print block present, board holds the item and line counts, a 70-entry Ledger shows 60 plus the left-out text with 70 table rows
    - Reuses unchanged: `src/report/palette.mjs`, `text.mjs`, `model.mjs`, `facts.mjs`
    - Design section: Evidence board layout algorithm, html.mjs, Palette, facts.mjs
    - Check: `node --test test/report-html.test.mjs`
    - _Requirements: 4.6, 7.7, 9.1, 9.2, 9.3, 9.5, 9.7, 9.8, 9.9, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.10, 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7, 11.8, 11.9, 12.3, 12.4, 12.5, 12.6, 14.3_

  - [x] 10.2 Write property test for the Evidence_Board
    - **Property 14: The Evidence_Board shows only Ledger-derived or Fixed_Text values and respects the 60-item cap**
    - **Validates: Requirements 11.2, 11.8**
    - Design section: Correctness Properties
    - Check: `node --test test/report-html.test.mjs`

  - [x] 10.3 Write property test for fact-set parity
    - **Property 1: Fact-set parity between Markdown and HTML**
    - **Validates: Requirements 14.1, 14.2, 14.3, 14.4, 21.1**
    - Design section: Correctness Properties
    - Check: `node --test test/report-html.test.mjs`

  - [x] 10.4 Write property test for wording in both files
    - **Property 2: Fixed_Text and generated output carry no forbidden wording**
    - **Validates: Requirements 10.9, 13.1, 13.2, 13.3, 13.4, 19.5, 21.2**
    - Design section: Correctness Properties
    - Check: `node --test test/report-html.test.mjs`

  - [x] 10.5 Write property test for HTML safety
    - **Property 4: The HTML report contains no executable or external content for any Ledger value**
    - **Validates: Requirements 9.2, 9.4, 9.5, 21.4**
    - Design section: Correctness Properties
    - Check: `node --test test/report-html.test.mjs`

  - [x] 10.6 Write property test for Palette closure on generated output
    - **Property 7: The contrast function is correct and the Palette is closed** (the generated-HTML half; the contrast math half is task 4.2)
    - **Validates: Requirements 12.2, 12.3, 12.5, 10.10, 11.9**
    - Design section: Correctness Properties
    - Check: `node --test test/report-html.test.mjs`

- [x] 11. Implement `src/report/write.mjs` and `src/report/command.mjs`
  - [x] 11.1 Implement `assertLf`, `writeFilesAtomic` and `runReport`
    - `writeFilesAtomic`: LF check, `mkdirSync` recursive, temp file in the same directory, fsync, rename; on failure delete the temp file and leave the target unchanged
    - `runReport({ root, write })`: reads the Ledger through `readLines`, the optional `.toolmark/gaps.jsonl` (read-only; a missing file gives `present: false`, an unreadable file gives `unreadableFile: true`) and `probe-coverage.json`; builds one model; renders both files from that one model; writes `.toolmark/report.md` and `.toolmark/report.html`; prints both paths and the Open_Items_Line on its own line; exit 0, or exit 1 after writing both files when the chain is broken; a write failure prints what happened and what to do next and exits non-zero; invalid coverage data prints the message from the design Error Handling table and exits 1 without writing; it does not read the Verifier_Config
    - Import discipline: only `node:` built-ins and the allowed existing modules (`ledger`, `append`, `redact`); no `tree.mjs`, `run.mjs`, `config.mjs`, `child_process` or network module
    - Example and integration tests in `test/report-command.test.mjs`: import-list smoke over `src/report/` (20.2 to 20.4), empty Ledger exits 0 with "no claims recorded", broken chain exits 1 and still writes both files, injected write failure leaves the old file, 2,000-entry Ledger under 2 seconds, `--root` is honored by the function
    - Reuses unchanged: `src/append.mjs`, `src/ledger.mjs`, all `src/report/` modules above
    - Design section: write.mjs: LF rule and atomic write, Error Handling, Architecture rules
    - Check: `node --test test/report-command.test.mjs`
    - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.8, 2.9, 2.10, 2.11, 2.12, 2.14, 15.1, 15.4, 20.2, 20.3, 20.4, 20.5_

  - [x] 11.2 Write property test for byte-identical rendering
    - **Property 5: Rendering the same Ledger twice is byte-identical**
    - **Validates: Requirements 2.7, 21.5**
    - Design section: Correctness Properties
    - Check: `node --test test/report-command.test.mjs`

  - [x] 11.3 Write property test that the report command never mutates the Ledger
    - **Property 6: The report command never mutates the Ledger**
    - **Validates: Requirements 2.3, 21.6**
    - Design section: Correctness Properties
    - Check: `node --test test/report-command.test.mjs`

  - [x] 11.4 Write property test for LF-only files
    - **Property 9: Report files contain no CR character**
    - **Validates: Requirements 2.12, 21.11**
    - Design section: Correctness Properties
    - Check: `node --test test/report-command.test.mjs`

  - [x] 11.5 Write property test for gap files in the report
    - **Property 16: `gaps.jsonl` handling never crashes and counts every unreadable line** (the report half; the `parseGaps` half is task 6.3)
    - **Validates: Requirements 2.13, 2.14, 14.2, 21.12**
    - Design section: Correctness Properties
    - Check: `node --test test/report-command.test.mjs`

- [x] 12. Wire the `report` subcommand, the `verify` summary line and `NO_COLOR` into `src/cli.mjs`
  - Add `case "report":` calling `runReport`; the usage message and help read `COMMANDS` from `src/commands.mjs`; `--root` works as for the other commands; `toolmark init` is mentioned only if it is in `COMMANDS` (it is not today)
  - At the end of `runVerify` (also on the not-approved and nothing-to-verify paths, stating that nothing was run) print the summary line (four Verdict counts and `Open items before merge: N`) and one next-step hint that names the fix for the first Open_Item in ascending Case_Number order and `node src/cli.mjs report`, or says that `report` writes the report files when there are no Open_Items; both lines come from `summarize`, `verifySummaryLine` and `nextStep`; a small `colorize` wrapper applies only to these two lines and is a no-op when `NO_COLOR` is non-empty or stdout is not a terminal; no Forbidden_State_Word
  - Existing Verdict lines, exit codes and approval behavior stay unchanged; existing `test/cli.test.mjs` passes without change
  - Example tests in `test/report-cli.test.mjs`: `verify` ends with the summary line then the hint, `NO_COLOR=1` and piped stdout produce no ANSI escape sequence, unapproved run prints "nothing was run" and the summary, `report` subcommand writes both files and prints the Open_Items_Line, usage lists `report`
  - Reuses unchanged: `src/run.mjs`, `src/config.mjs`, `src/verdict.mjs`, `src/inputs.mjs`, `src/report/summary.mjs`, `src/report/command.mjs`
  - Design section: CLI wiring
  - Check: `node --test test/report-cli.test.mjs`
  - _Requirements: 2.2, 2.5, 15.5, 16.1, 16.2, 16.3, 16.4, 16.5, 16.6, 16.7, 16.8, 6.7, 20.6_

- [x] 13. Checkpoint - report generation complete
  - Run `npm test` (runs `node --test`). Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 20.6, 20.7_

- [ ] 14. Add the pull request template and the report steering file
  - Create `.github/pull_request_template.md` as in the design: section "Completion evidence" with a place for commands run (with exit codes) and commands not run (with the reason), a slot for the line `Open items before merge: N` with the head hash and a note that the line is printed by `node src/cli.mjs report` and pasted unchanged; no Forbidden_State_Word as a status; no approval or completeness claim
  - Create `.kiro/steering/report-wording.md` with front matter `inclusion: fileMatch` and a non-empty `fileMatchPattern` that matches `src/report/**` and the flat report test files (`test/report-*.test.mjs`); content as in the design (wording rules, theme rules, escaping rule, color-pair rule, "contrast checked to the AA ratio"); under 60 lines; Forbidden_State_Words appear only in the sentence that lists them as forbidden
  - Smoke test in `test/report-docs.test.mjs`: template exists with the three required parts, steering front matter parses with mode `fileMatch` and a non-empty pattern, line count under 60, forbidden words only in the listing sentence
  - Reuses unchanged: nothing from `src/`
  - Design section: Pull request template, Report steering file
  - Check: `node --test test/report-docs.test.mjs`
  - _Requirements: 18.1, 18.2, 18.3, 18.4, 18.5, 19.1, 19.2, 19.3, 19.4, 19.5_

- [ ] 15. Add the demo: fixtures, `scripts/demo.mjs`, `docs/demo/` and the CI guard removal
  - Create `test/fixtures/report-ledger.source.json` (plain `{ type, payload, tsOffsetMs }` list: one claim per Verdict, one UNKNOWN per reason code, one task CONTRADICTED then PROVEN, one `finding` with `argv`, `exitCode`, `durationMs`, one `[REDACTED]` value; fake data only; no file name starting with `.env`), `scripts/build-fixture-ledger.mjs` (builds the chain with the real `buildEntry` and `serializeEntry`, fixed base time, LF) and the generated `test/fixtures/report-ledger.jsonl`; fixture files use `.jsonl` and `.json` so `node --test` does not run them
  - Create `scripts/demo.mjs` and add `"demo": "node scripts/demo.mjs"` to `package.json` (no dependency): resolves paths from `import.meta.url`, reads only the fixture, writes only `docs/demo/report.md` and `docs/demo/report.html` through `writeFilesAtomic`, prints both paths, copies the fixture to a temp folder, changes one byte at a fixed offset in the copy, runs `verifyChain` on the copy and prints `Ledger chain broken at seq N.`, prints the Open_Items_Line, prints the HTML path as the last line, removes the temp folder, leaves the fixture and `.toolmark/` untouched, finishes in under 10 seconds
  - Commit the generated `docs/demo/report.md` and `docs/demo/report.html`
  - Remove the `if: hashFiles('scripts/demo.mjs') != ''` guard from the demo check step in `.github/workflows/ci.yml` (see Overview)
  - Example and integration tests in `test/report-demo.test.mjs`: the builder output equals the checked-in fixture byte for byte, the fixture passes `verifyChain`, the fixture covers every case listed above, running the demo twice gives byte-identical Demo_Files with no CR, the Demo_Files equal the committed files, the output has the tamper line with the right sequence number and the last line is the HTML path, the fixture and `.toolmark/` are unchanged, `ci.yml` demo step has no `if:` line
  - Manual check, not a task: open `docs/demo/report.md` on GitHub with a fixture value containing each special character and confirm the escaping against the real renderer (design "Visible-text property")
  - Reuses unchanged: `src/ledger.mjs`, all `src/report/` modules
  - Design section: Demo script design, Fixture_Ledger source format, CI workflow
  - Check: `node --test test/report-demo.test.mjs`
  - _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 17.6, 17.7, 17.8, 17.9, 17.10, 17.11, 1.11, 1.12, 21.8_

- [ ] 16. Final checkpoint - demo complete
  - Run `npm test` (runs `node --test`). Ensure all tests pass, ask the user if questions arise.
  - _Requirements: 20.6, 20.7_

## Notes

- Property tests are required sub-tasks (no `*`), each placed right after the module it checks, using the design's Property numbers (1 to 16). Property 7 and Property 16 are split across two tasks as marked.
- Example and integration tests are part of each implementation task, as listed in the design Testing Strategy.
- Test files are flat under `test/` (`report-*.test.mjs`), matching the toolmark-core layout and the `fileMatchPattern` of the steering file. The design text mentions `test/report/`; this plan uses the flat form.
- Requirement 20.7 order: CI first (task 1), the `testsChanged` task (2) before the model task (8), a checkpoint after report generation (13) and again after the demo (16).

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3.1"] },
    { "id": 3, "tasks": ["3.2"] },
    { "id": 4, "tasks": ["4.1"] },
    { "id": 5, "tasks": ["4.2"] },
    { "id": 6, "tasks": ["5.1"] },
    { "id": 7, "tasks": ["5.2"] },
    { "id": 8, "tasks": ["5.3"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2"] },
    { "id": 11, "tasks": ["6.3"] },
    { "id": 12, "tasks": ["7"] },
    { "id": 13, "tasks": ["8.1"] },
    { "id": 14, "tasks": ["8.2"] },
    { "id": 15, "tasks": ["8.3"] },
    { "id": 16, "tasks": ["8.4"] },
    { "id": 17, "tasks": ["9"] },
    { "id": 18, "tasks": ["10.1"] },
    { "id": 19, "tasks": ["10.2"] },
    { "id": 20, "tasks": ["10.3"] },
    { "id": 21, "tasks": ["10.4"] },
    { "id": 22, "tasks": ["10.5"] },
    { "id": 23, "tasks": ["10.6"] },
    { "id": 24, "tasks": ["11.1"] },
    { "id": 25, "tasks": ["11.2"] },
    { "id": 26, "tasks": ["11.3"] },
    { "id": 27, "tasks": ["11.4"] },
    { "id": 28, "tasks": ["11.5"] },
    { "id": 29, "tasks": ["12"] },
    { "id": 30, "tasks": ["13"] },
    { "id": 31, "tasks": ["14"] },
    { "id": 32, "tasks": ["15"] },
    { "id": 33, "tasks": ["16"] }
  ]
}
```
