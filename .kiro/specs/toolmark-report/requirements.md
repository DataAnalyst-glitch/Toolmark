# Requirements Document

## Introduction

Toolmark is an evidence layer for Kiro agent sessions. An agent's "done" (`[x]` in `tasks.md`) is a claim, not evidence. The toolmark-core spec produces Claims, verifier runs, verdicts and a hash-chained Ledger. This spec turns that Ledger into a report an owner or a pull request reviewer can read in one page, and adds the CI workflow, the pull request template, the demo and the steering file that go with it.

Source of truth: `docs/PRD.md` v1.18 (FR-5, FR-6, FR-9, D1, D5, D6, P9, T4, and the "Presentation plan" and "UI/UX decisions" items), `docs/TODO.md`, `.kiro/steering/project-memory.md`, `.kiro/steering/evidence-policy.md` and the design of `toolmark-core`.

In scope:
- CI workflow (PRD T4), first task of this spec, including a check that the committed demo files match the Demo_Command output.
- `report` command: Markdown and HTML case file, termination status, coverage table, Open items, pull request line (FR-5, FR-6, FR-9).
- Evidence board (D6), forensic noir theme (D1), contrast test (D5).
- `verify` summary line and next-step hint (FR-9).
- One additive field `testsChanged` that `verify` records in each `finding` entry (Requirement 22).
- `npm run demo` with a tamper step.
- Pull request template (P9) and a `fileMatch` steering file.

Out of scope (separate specs or cut): the hook guard (FR-8), the evidence gate (FR-22), the MCP server (FR-13), `toolmark init` (FR-17), the Power (FR-14), the custom agent (FR-16), probes for Web and Crew (FR-15), fail-before/pass-after (FR-21), GitHub Pages publishing (D4, an owner action after this spec), the claims table (P8). Existing modules (`ledger`, `append`, `inputs`, `verdict`, `config`, `tree`, `redact`, `collector`, `extract`, `run`) keep their current behavior. The only change to an existing module is that `verify` in `src/cli.mjs` appends the additive field `testsChanged` to each `finding` entry (Requirement 22); the Verdict_Function ignores extra fields, so no Verdict changes, and the existing tests pass without change. No new dependencies.

Facts the report relies on, from the toolmark-core design:
- Ledger entry types: `hook_event`, `capture_error`, `tasks_snapshot`, `tree_snapshot`, `claim`, `claim_source`, `finding`, `verdict`, `run_not_approved`, `run_refused`. Later specs may add more types (for example a gate block or an owner allow).
- A `verdict` entry carries `claimId`, `taskId`, `verdict`, `reasonCode`, `reasonText` and `evidence`. A `finding` entry carries `evidenceId`, `source`, `argv`, `exitCode`, `durationMs`, `output` (redacted) and the claim id; since Requirement 22 it also carries `testsChanged`. A `claim` entry carries `claimId`, `specPath` (the path of the `tasks.md` file, relative to the repository root), `taskId`, `taskText` and `seqAtTick`.
- `verifyChain` reports the first broken sequence number. `ledger-verify` prints `Ledger chain broken at seq N.`.
- `task_success` is a hint and never proof.
- `.toolmark/gaps.jsonl` holds one unhashed JSON line `{ ts, event_name, reason }` for each collector failure (lock timeout or Ledger write failure); it is not part of the hash chain.

## Glossary

- **Toolmark**: The evidence layer described in the PRD.
- **Report_Command**: The owner command `node src/cli.mjs report`.
- **Report_Model**: The in-memory structure built from the Ledger (including the tree fingerprint data and the Tests_Changed_Field recorded in it) and from the optional read-only file `.toolmark/gaps.jsonl`, with no git call and no other input, from which both report files are rendered.
- **Gap_File**: The optional file `.toolmark/gaps.jsonl`, written by the collector outside the hash chain when the lock or the Ledger write fails. It is not hash-chained, so `ledger-verify` cannot detect a change to it.
- **Gap_Record**: One valid line of the Gap_File: a JSON object `{ "ts", "event_name", "reason" }` where `ts` is a UTC time in the form `YYYY-MM-DDTHH:mm:ss.sssZ` and `event_name` and `reason` are strings. A non-empty line that is not a Gap_Record is an unreadable gap line.
- **Markdown_Report**: The file `.toolmark/report.md`.
- **HTML_Report**: The file `.toolmark/report.html`.
- **Report_Files**: The Markdown_Report and the HTML_Report together. Both are always written with LF line endings.
- **Demo_Files**: The files `docs/demo/report.md` and `docs/demo/report.html` written by the Demo_Command and committed to the repository.
- **Ledger**: The append-only hash-chained JSONL file `.toolmark/ledger.jsonl` defined by toolmark-core.
- **Ledger_Head_Hash**: The `hash` of the last Ledger entry, or 64 zeros when the Ledger is empty.
- **Claim**: A record that a task was ticked `[x]`, as defined by toolmark-core.
- **Task_Key**: The pair of the `specPath` recorded in the Claim and the `taskId` of the Claim. The same `taskId` in two different specs gives two different Task_Keys.
- **Current_Claim**: For each Task_Key, the Claim with the highest sequence number. Earlier Claims with the same Task_Key are Superseded_Claims.
- **Superseded_Claim**: A Claim that has a later Claim with the same Task_Key.
- **Claim_Verdict**: The latest `verdict` entry for a Claim. A Claim without one is shown as UNKNOWN with the reason text "no verdict recorded yet".
- **Verdict**: One of PROVEN, NOT_PROVEN, CONTRADICTED, UNKNOWN.
- **Open_Item**: A Current_Claim whose Claim_Verdict is not PROVEN, or, WHEN the Ledger chain is broken, a Current_Claim whose Claim entry or Claim_Verdict entry has a sequence number greater than or equal to the first broken sequence number (Requirement 2 criterion 9). Open_Items are counted per Task_Key, so the same `taskId` in two specs gives two Current_Claims and can give two Open_Items.
- **Case_File_Card**: The block that presents one Current_Claim in the HTML_Report (and the equivalent section in the Markdown_Report).
- **Case_Number**: The text `Case N`, where N is the position of the Current_Claim in ascending order of Claim sequence number, starting at 1.
- **Verdict_Stamp**: The visible mark of a Verdict, made of the Verdict word and a color.
- **Cause_Of_Verdict**: The `reasonText` of the Claim_Verdict, shown under the heading "Cause of verdict".
- **Evidence_Trail**: The list of Ledger entries that relate to one Current_Claim, in ascending Ledger sequence number, each with its sequence number and UTC time.
- **Claim_History**: The list of Superseded_Claims with the same Task_Key, each with claim id, Verdict and date.
- **Dry_Run_Preview**: The output that `verify` prints before any run, as defined by toolmark-core; it includes the test and config paths changed since the Baseline_SHA, untracked files included.
- **Tests_Changed_Field**: The additive field `testsChanged` in a `finding` entry (Requirement 22). Its value is the list of `{ status, path }` objects printed in the Dry_Run_Preview (status is the git letter for a tracked file, `"untracked"` for an untracked file), or `null` together with a reason when git could not answer.
- **Coverage_Count**: The pair "N of M tasks": M is the number of Current_Claims, N is the number of Current_Claims whose Claim_Verdict exists and does not have the reason code NO_VERIFIER.
- **Surface_Row**: One row of the coverage table for one Kiro surface: IDE, CLI, sub-agent, Web, Crew.
- **Not_Tested_Label**: The exact text "Not tested in this project".
- **Termination_Status**: One of COMPLETED, FAILED, TERMINATED, PARTIAL, UNKNOWN (PRD FR-5).
- **Open_Items_Line**: The one-line text `Open items before merge: N`, followed by counts per Verdict and the Ledger_Head_Hash.
- **Evidence_Board**: The static inline SVG in the HTML_Report in which pinned cards are joined by labelled red-string lines in Ledger sequence order.
- **Board_Table**: The plain HTML table under the Evidence_Board that holds the same data as the board.
- **Palette**: The single data object that holds every color used by the HTML_Report, from which the inline CSS and the SVG colors are generated.
- **Contrast_Test**: The automated test that checks the Palette (Requirement 12).
- **Forbidden_State_Words**: The whole words `ready`, `safe`, `safely`, `pass` and `clear`, compared case-insensitively.
- **Fixed_Text**: All report text that Toolmark writes itself: headings, labels, notes, hints and templates. It excludes values copied from the Ledger (task text, command output, reasons from `verdict` entries).
- **Fixture_Ledger**: A Ledger under `test/fixtures/` that is built from valid entries with fixed timestamps and passes `verifyChain`.
- **Demo_Command**: The command `npm run demo`, which writes the Demo_Files.
- **Owner**: The human who starts Toolmark commands.
- **CI_Workflow**: The GitHub Actions workflow file `.github/workflows/ci.yml`.

## Requirements

### Requirement 1: CI workflow

**User Story:** As the owner, I want the tests to run on every push and pull request on Linux and Windows, so that reviewers see the test result next to each change and a README badge can show it.

#### Acceptance Criteria

1. THE CI_Workflow SHALL be stored at `.github/workflows/ci.yml`.
2. THE CI_Workflow SHALL start on every `push` event and on every `pull_request` event.
3. THE CI_Workflow SHALL run one job over a matrix that contains exactly the operating systems `ubuntu-latest` and `windows-latest`.
4. THE CI_Workflow SHALL set up Node.js version 24 on each matrix entry.
5. THE CI_Workflow SHALL run `npm ci` and then `npm test` on each matrix entry, in that order.
6. THE CI_Workflow SHALL declare `permissions` with `contents: read` and no other permission.
7. THE CI_Workflow SHALL reference no `secrets` context and SHALL contain no deploy, publish or release step.
8. THE CI_Workflow SHALL set a git `user.name` and a git `user.email` on each matrix entry before `npm test` starts, so that tests that create temporary git repositories can commit.
9. THE Toolmark SHALL include a smoke test that parses `.github/workflows/ci.yml` as text and checks criteria 2 to 8, 11 and 12, and that reads `.gitattributes` and checks criterion 13.
10. WHEN the repository README exists, THE README SHALL show a CI status badge that links to the CI_Workflow runs.
11. THE CI_Workflow SHALL run a demo check step on each matrix entry after the `npm test` step; the step runs `npm run demo`.
12. IF `git diff --exit-code -- docs/demo` reports a difference or `git ls-files --others --exclude-standard -- docs/demo` lists a file after `npm run demo`, THEN THE demo check step SHALL fail the job.
13. THE repository SHALL contain a `.gitattributes` file with the rule `docs/demo/** text eol=lf`.

### Requirement 2: Report command and read-only behavior

**User Story:** As the owner, I want one command that turns the Ledger into report files, so that I can read what was proven and what was not without running anything.

#### Acceptance Criteria

1. WHEN the Owner runs `node src/cli.mjs report`, THE Report_Command SHALL write the Markdown_Report to `.toolmark/report.md` and the HTML_Report to `.toolmark/report.html` under the repository root.
2. WHERE the `--root <path>` option is given, THE Report_Command SHALL use that path as the repository root, as the existing commands do.
3. THE Report_Command SHALL run no Verifier, SHALL run no command from the Verifier_Config, SHALL append no entry to the Ledger, and SHALL write nothing to the Gap_File.
4. THE Report_Command SHALL make no network connection.
5. WHEN the Report_Command finishes writing, THE Report_Command SHALL print the two file paths and the Open_Items_Line, and SHALL exit with code 0.
6. THE Report_Command SHALL derive the Report_Model only from the Ledger, including the tree fingerprint data and the Tests_Changed_Field recorded in it, and from the Gap_File, which it SHALL read and never modify, and SHALL run no git command.
7. THE Report_Command SHALL produce byte-identical Report_Files when run twice on the same Ledger and the same Gap_File; the report time shown SHALL be the UTC time of the last Ledger entry and SHALL NOT be the clock time.
8. IF the Ledger file is missing or empty, THEN THE Report_Command SHALL write both Report_Files stating "no claims recorded", with Coverage_Count "0 of 0", and SHALL exit with code 0.
9. IF `verifyChain` reports a broken chain, THEN THE Report_Command SHALL still write both Report_Files, SHALL show in the first section of each file the text `Ledger chain broken at seq N` with the first broken sequence number, SHALL show every entry with a sequence number greater than or equal to N with the text "after the break: not trusted", SHALL count each Current_Claim whose Claim entry or Claim_Verdict entry has a sequence number greater than or equal to N as an Open_Item regardless of its recorded Verdict (the displayed Verdict stays as recorded and is labelled "not trusted"), and SHALL exit with code 1.
10. IF a Report_File cannot be written, THEN THE Report_Command SHALL print what happened and what the Owner can do next, and SHALL exit with a non-zero code.
11. THE Report_Command SHALL write each Report_File completely or leave the previous file unchanged.
12. THE Report_Command and THE Demo_Command SHALL write every Report_File and every Demo_File with LF line endings and no CR character, regardless of the operating system.
13. IF a non-empty line of the Gap_File is not a Gap_Record, THEN THE Report_Command SHALL ignore that line, SHALL count it, SHALL show the count in both Report_Files as `n unreadable gap lines`, and SHALL NOT fail.
14. IF the Gap_File is missing, THEN THE Report_Command SHALL write Report_Files that state "no gaps.jsonl file found" and are otherwise the same as without the Gap_File; IF the Gap_File exists and cannot be read, THEN THE Report_Command SHALL state "gaps.jsonl could not be read", SHALL still write both Report_Files, and SHALL NOT treat the file as "no gaps"; each Gap_Record fact in the Report_Files SHALL be labelled "from gaps.jsonl (not chain-checked)".

### Requirement 3: Report model from the Ledger

**User Story:** As a reviewer, I want both report files to show the same facts, so that I can trust either file.

#### Acceptance Criteria

1. THE Report_Model SHALL contain one entry per Current_Claim.
2. WHEN several Claims have the same Task_Key, THE Report_Model SHALL mark the one with the highest sequence number as the Current_Claim and SHALL list the others in its Claim_History; Claims with the same `taskId` and different `specPath` values SHALL be separate Current_Claims.
3. THE Report_Model SHALL take each Verdict, reason code, reason text and evidence id list verbatim from the `verdict` entry and SHALL NOT recompute a Verdict.
4. THE Report_Model SHALL take the command, the exit code and the run duration of a Claim from the `finding` entries that carry the evidence ids of its Claim_Verdict.
5. THE Report_Model SHALL take the Baseline_SHA from the Claim and the tree fingerprint from the first `tree_snapshot` entry whose sequence number is greater than the Claim's `seqAtTick`, both from the Ledger; WHEN no such entry exists, THE Report_Model SHALL record "no snapshot recorded".
6. THE Report_Model SHALL take the test-change warning from the Tests_Changed_Field of the `finding` entries of the Claim_Verdict, from the Ledger only, and SHALL label the value "recorded at verify time".
7. IF a `finding` entry has no Tests_Changed_Field, THEN THE Report_Model SHALL record "not recorded (finding predates this field)"; IF the Tests_Changed_Field is `null`, THEN THE Report_Model SHALL record "not determined" with the recorded reason; in neither case SHALL THE Report_Model record "no test changes".
8. THE Report_Model SHALL treat the test-change warning as display data and SHALL NOT pass it to the Verdict_Function or change any Verdict.
9. THE Report_Model SHALL record for each displayed fact whether the Ledger marks it as observed or inferred, and SHALL carry the Claim's `surfaceBasis` so that an inferred Surface is shown as inferred.
10. WHEN the Ledger holds an entry type that this spec does not name, THE Report_Model SHALL include that entry in the Evidence_Trail under its type name and SHALL NOT fail.
11. THE Report_Model SHALL pass every string it takes from the Ledger through the `redact` function before rendering.

### Requirement 4: Report layout and order

**User Story:** As a pull request reviewer, I want the report to start with what could not be verified, so that I see the gaps before the successes.

#### Acceptance Criteria

1. THE Report_Files SHALL present these sections in this order: first line, case-file cards, coverage table, Open items, "What this report does not show", pull request line.
2. THE first line of each Report_File SHALL state what could not be verified and SHALL contain the text `verification coverage N of M tasks` with the Coverage_Count values.
3. WHEN every Current_Claim has a Claim_Verdict that is not UNKNOWN, THE first line SHALL still state the number of NOT_PROVEN and CONTRADICTED Current_Claims.
4. THE Report_Files SHALL show the Termination_Status for each Claim Surface group as required by Requirement 8.
5. THE Report_Files SHALL show the Ledger_Head_Hash and the Ledger entry count.
6. THE HTML_Report SHALL place the Evidence_Board and the Board_Table after the case-file cards and before the coverage table.
7. THE Markdown_Report SHALL use plain headings and tables only, so that it reads without rendering.
8. WHEN the Report_Model has no Current_Claims, THE Report_Files SHALL omit the case-file cards, the Evidence_Board and the Board_Table, and SHALL state "no claims recorded".

### Requirement 5: Case-file cards

**User Story:** As a reviewer, I want one card per claim with its verdict, its cause and its evidence, so that I can see why each claim got its verdict.

#### Acceptance Criteria

1. THE Report_Files SHALL contain exactly one Case_File_Card per Current_Claim, in ascending order of Claim sequence number.
2. THE Case_File_Card SHALL show the Case_Number, the claim id, the specPath recorded in the Claim, the task id and the task text.
3. THE Case_File_Card SHALL show a Verdict_Stamp that contains the Verdict word in text, and SHALL show the reason code next to the word WHEN the Verdict is UNKNOWN.
4. THE Case_File_Card SHALL show the Cause_Of_Verdict under the heading "Cause of verdict".
5. THE Case_File_Card SHALL show the evidence ids of the Claim_Verdict, or the text "no evidence exists" WHEN the list is empty.
6. THE Case_File_Card SHALL show, WHEN a verifier run exists, the command as an argument list, the exit code and the run duration in milliseconds, and SHALL show "no run recorded" otherwise.
7. THE Case_File_Card SHALL show the Baseline_SHA and the tree fingerprint, in a monospace style in the HTML_Report.
8. THE Case_File_Card SHALL show the Surface of the Claim, followed by "(inferred)" WHEN the `surfaceBasis` is inferred.
9. THE Case_File_Card SHALL show the test-change warning next to the Verdict_Stamp, labelled "recorded at verify time" and not "observed at report time": the recorded list of file paths with their status (a file with status `D` shown as "deleted") WHEN the Tests_Changed_Field is a list, the text "not recorded (finding predates this field)" WHEN the field is absent, and the text "not determined" with the recorded reason WHEN the field is `null`; THE Case_File_Card SHALL state that the warning does not change the Verdict.
10. THE Case_File_Card SHALL show the Evidence_Trail under the heading "Examination", each item with its Ledger sequence number and its UTC time, in ascending sequence number.
11. THE Evidence_Trail SHALL include the entry that carried the tick, every `claim_source`, `finding`, `verdict`, `run_not_approved` and `run_refused` entry that names the Claim, and the first `tree_snapshot` after the tick.
12. WHEN a Current_Claim has Superseded_Claims, THE Case_File_Card SHALL show the Claim_History with claim id, Verdict and date for each, and the text `claim N for task X in spec S`, where N is the position of the Current_Claim among the Claims with the same Task_Key in ascending sequence order, X is the `taskId` and S is the `specPath`.
13. THE Case_File_Card SHALL use the heading "Case file" for the card and SHALL NOT use the word "autopsy" anywhere.

### Requirement 6: Open items and pull request line

**User Story:** As a pull request author, I want a list of everything that is not proven and one line to paste into the pull request, so that reviewers see the open work.

#### Acceptance Criteria

1. THE Report_Files SHALL contain the section "Open items" with exactly one plain-text line per Open_Item.
2. THE line of an Open_Item SHALL contain the Verdict, the reason (the reason code and reason text), the evidence id or the text "no evidence exists", and a suggested next step.
3. THE suggested next step SHALL be "fix the failure and run verify" for CONTRADICTED, "add a verifier" for UNKNOWN with the reason code NO_VERIFIER, "run verify" for a Claim without a Claim_Verdict, and a fixed text per remaining Verdict and reason code.
4. THE Open items section SHALL contain no HTML markup in the Markdown_Report, so that the Owner can copy each line into an issue tracker.
5. THE number N in the Open_Items_Line SHALL equal the number of Open_Items, counted per Task_Key; WHEN the Ledger chain is valid, N SHALL equal the number of Current_Claims whose Claim_Verdict is not PROVEN, and WHEN the chain is broken, N SHALL equal the number of non-PROVEN Current_Claims plus the number of PROVEN Current_Claims whose Claim entry or Claim_Verdict entry lies at or after the first broken sequence number.
6. THE Open_Items_Line SHALL contain the count of Current_Claims for each of the four Verdicts and the Ledger_Head_Hash.
7. THE Report_Command SHALL print the Open_Items_Line on its own line so that the Owner can paste it unchanged.
8. WHEN there are no Open_Items, THE Report_Files SHALL show `Open items before merge: 0` and SHALL NOT use the words in the Forbidden_State_Words.

### Requirement 7: Coverage table (FR-6)

**User Story:** As a reviewer, I want to see which Kiro surfaces Toolmark could observe and which it never tested, so that a missing capture is never read as a good result.

#### Acceptance Criteria

1. THE Report_Files SHALL contain a coverage table with exactly one Surface_Row for each of IDE, CLI, sub-agent, Web and Crew.
2. THE Surface_Row for a surface that has no recorded probe result SHALL show the Not_Tested_Label.
3. THE Surface_Row for a probed surface SHALL classify each capture source (task hook, tool hook, git, sub-agent hooks) with one of Captured, Not supported on surface, Not configured, Not observed, Unknown, and SHALL cite the probe file that holds the result.
4. THE coverage table SHALL take the probe classifications from one data file in the repository, so that a later probe result changes data and not code.
5. THE coverage table SHALL show for each Surface_Row the number of Current_Claims recorded on that surface.
6. THE coverage table SHALL state that a listed row is not a claim of support for that surface.
7. THE Report_Files SHALL show the Coverage_Count as `verification coverage N of M tasks` and, in the HTML_Report, as a coverage bar whose label reads `N of M tasks`.
8. WHEN N is 0 and M is greater than 0 and no Current_Claim has a Claim_Verdict without the reason code NO_VERIFIER, THE Report_Files SHALL state `coverage 0 of M: no verifier configured`.
9. THE Report_Files SHALL list the count of each UNKNOWN reason code (NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED) among the Current_Claims.
10. THE coverage table SHALL NOT label any Surface_Row with a Forbidden_State_Word.

### Requirement 8: Termination status (FR-5)

**User Story:** As a reviewer, I want to know whether a session or sub-agent run ended normally, so that I can judge how much to rely on its claims.

#### Acceptance Criteria

1. THE Report_Files SHALL show one Termination_Status for each group of Current_Claims that share a Surface.
2. THE Termination_Status SHALL be derived only from Ledger entries and Gap_Records by a pure function with a documented rule per value.
3. THE Termination_Status SHALL be TERMINATED or FAILED only WHEN a Ledger entry records it, and SHALL be UNKNOWN WHEN the Ledger data does not allow another value.
4. THE Termination_Status function SHALL NOT use the `task_success` hint as the only basis for COMPLETED.
5. THE Report_Files SHALL show next to each Termination_Status the Ledger sequence numbers it was derived from, and SHALL show the text "no event recorded" next to every UNKNOWN.
6. WHEN a `capture_error` entry or a Gap_Record lies within the window of a group (from the earliest Claim of the group onward), THE Termination_Status function SHALL NOT return COMPLETED for that group.

### Requirement 9: HTML report format and safety

**User Story:** As a reviewer, I want one HTML file that opens offline and cannot run code, so that I can open it from an email or a pull request artifact.

#### Acceptance Criteria

1. THE HTML_Report SHALL be one self-contained file with its CSS inline in a `<style>` element.
2. THE HTML_Report SHALL contain no `<script` element, no `on*` event attribute, no `<link`, no `@import`, no `url(` reference and no external URL (no `http://`, no `https://` and no protocol-relative `//` reference).
3. THE HTML_Report SHALL use no web font and no animation or transition property.
4. THE HTML_Report SHALL escape every value taken from the Ledger (task text, command, output, reason text, paths) for HTML text and attribute contexts.
5. WHEN a task text, a reason text or a command output contains `<script>alert(1)</script>`, THE HTML_Report SHALL show the text as characters and SHALL NOT contain a `<script` element.
6. THE Markdown_Report SHALL escape values taken from the Ledger so that they cannot start a heading, close a table cell or inject a link, and SHALL escape `<` and `>` with a backslash so that no raw HTML renders on GitHub.
7. THE HTML_Report SHALL use the `lang` attribute, a `<title>` and heading elements in order, so that the document is readable without CSS.
8. THE HTML_Report SHALL include one `@media print` block with a light theme.
9. WHERE a hash or a commit SHA is shown, THE HTML_Report SHALL set it in a monospace font family.

### Requirement 10: Forensic noir theme (D1)

**User Story:** As a reviewer, I want the report to look like a case file and stay readable, so that the look supports the story and never hides a fact.

#### Acceptance Criteria

1. THE HTML_Report SHALL use a charcoal page background with restrained amber, green and red accents.
2. THE HTML_Report SHALL contain exactly one inline SVG header image (fog and moon) with no script, and the header image SHALL carry a text alternative.
3. THE HTML_Report SHALL contain exactly one amber evidence-tape strip made with CSS or inline SVG.
4. THE HTML_Report header SHALL contain the line "Every tick leaves a mark.".
5. THE HTML_Report SHALL use the headings "Case file", "Examination" and "Cause of verdict" for the elements defined in Requirement 5.
6. THE HTML_Report SHALL use no theme decoration that replaces or restyles a Verdict word, a reason text, a number or an evidence id; those SHALL appear as plain text.
7. THE HTML_Report SHALL show each Verdict_Stamp with the Verdict word in text and with a shape or border style that differs per Verdict, so that color is never the only signal.
8. THE HTML_Report SHALL show each Surface_Row status and each termination status as text.
9. THE HTML_Report, THE Markdown_Report and THE Fixed_Text SHALL NOT contain the word "autopsy", and THE report files SHALL contain no ghost, pumpkin or tombstone imagery.
10. THE HTML_Report SHALL keep all Palette colors in one data object and SHALL generate the inline CSS and the SVG fill and stroke colors from that object.

### Requirement 11: Evidence board (D6)

**User Story:** As a reviewer, I want one picture that shows the order of events for each claim, so that I see tick, test run, verdict and fix in one glance.

#### Acceptance Criteria

1. THE Evidence_Board SHALL be a static inline SVG with no script, no animation and no external reference.
2. THE Evidence_Board SHALL be built only from Ledger entries and SHALL contain no value that is not in the Ledger or in the Fixed_Text.
3. THE Evidence_Board SHALL show each Current_Claim as a pinned card, and SHALL show Ledger entries that name the Claim as pinned notes, in ascending Ledger sequence number.
4. THE Evidence_Board SHALL join consecutive pinned items with red-string lines, and each line SHALL carry a text label that names the step (for example tick, test run, verdict, gate block, fix, PROVEN) and the Ledger sequence numbers it joins.
5. WHEN a Claim_History exists for a task, THE Evidence_Board SHALL join the Superseded_Claim to the Current_Claim in sequence order with a labelled line.
6. THE Board_Table SHALL list, in the same order, every pinned item and every line of the Evidence_Board, with sequence number, UTC time, type, claim id and label.
7. THE Evidence_Board SHALL give the SVG a `<title>` and a `<desc>` that state how many items and lines it holds.
8. WHEN the number of Ledger entries named by Current_Claims exceeds 60, THE Evidence_Board SHALL show the first 60 in sequence order and SHALL state how many were left out, while the Board_Table SHALL list all of them.
9. THE Evidence_Board colors SHALL come from the Palette.

### Requirement 12: Accessibility checks (D5)

**User Story:** As a reviewer with low vision, I want text that I can read and links I can see when I tab to them, so that the report is usable.

#### Acceptance Criteria

1. THE Contrast_Test SHALL compute the WCAG relative-luminance contrast ratio with a function that uses no dependency.
2. THE Contrast_Test SHALL check every foreground and background color pair that the Palette declares for text, including text on the amber tape strip, text on the Verdict_Stamp, text on SVG shapes, and the print theme, and SHALL require a ratio of at least 4.5:1 for each pair.
3. THE Contrast_Test SHALL parse the generated HTML_Report and SHALL fail WHEN a color in the CSS or the SVG is not a Palette color.
4. THE Contrast_Test SHALL require that the body text size is at least 14px and that no CSS `font-size` declaration and no SVG `font-size` attribute in the HTML_Report is below 14px.
5. THE Contrast_Test SHALL require that every link has a focus rule (`:focus` or `:focus-visible`) with an outline whose width is at least 2px and whose color is a Palette color with a ratio of at least 4.5:1 against its background.
6. WHEN the HTML_Report contains no link, THE Contrast_Test SHALL still check the focus rule in the CSS.
7. THE documentation and the HTML_Report SHALL describe this check as "contrast checked to the AA ratio" and SHALL NOT claim WCAG compliance.

### Requirement 13: Wording rules

**User Story:** As the owner, I want the report to follow the evidence policy, so that it never turns a missing check into a good result.

#### Acceptance Criteria

1. THE Fixed_Text SHALL contain none of the Forbidden_State_Words.
2. THE Report_Files SHALL use no Forbidden_State_Word as a Verdict, a status, a chip label, a table cell value or a section name; WHEN a Forbidden_State_Word appears only inside a value copied from the Ledger, THE Report_Files SHALL keep the value unchanged.
3. THE Fixed_Text SHALL contain none of the words "compliant", "compliance", "admissible", "admissibility" and "tamper-proof", and SHALL describe the Ledger as tamper-evident.
4. THE Fixed_Text SHALL contain none of the words "first", "unique" and "unmatched", and SHALL name no other project.
5. THE Report_Files SHALL include the section "What this report does not show", which states that PROVEN means the owner's verifier ran and the recorded checks matched and does not mean the work is correct, that UNKNOWN means Toolmark did not have enough evidence, that a missing record is not a statement about the work, that the Ledger check is tamper-evident and not tamper-proof, and that the head hash should be stored outside the workspace.
6. THE section "What this report does not show" SHALL be written without any Forbidden_State_Word.
7. THE Report_Files SHALL label an inferred value as inferred and an observed value as observed WHERE the Ledger records the difference.
8. THE Report_Files SHALL contain no secret value; IF the Ledger holds the text `[REDACTED]`, THEN THE Report_Files SHALL show it unchanged.
9. THE Report_Files SHALL name the Verdict values only as PROVEN, NOT_PROVEN, CONTRADICTED and UNKNOWN.

### Requirement 14: Consistency of the two Report_Files

**User Story:** As a reviewer, I want the Markdown and the HTML to say the same, so that the choice of file does not change what I learn.

#### Acceptance Criteria

1. THE Report_Command SHALL render both Report_Files from one Report_Model instance.
2. THE Markdown_Report and THE HTML_Report SHALL contain the same set of facts: Case_Numbers, claim ids, specPaths, Verdicts, reason codes, reason texts, evidence ids, commands, exit codes, durations, Baseline_SHAs, tree fingerprints, test-change warnings (recorded value, "not recorded (finding predates this field)" or "not determined" with reason), the "after the break: not trusted" labels, Evidence_Trail items, Claim_History items, Surface_Row statuses, Termination_Statuses, Gap_Record fields with their label "from gaps.jsonl (not chain-checked)", the count of unreadable gap lines, Open_Items, the Open_Items_Line and the Ledger_Head_Hash.
3. THE Toolmark SHALL provide a function that extracts the fact set from each Report_File, so that a test can compare the two sets.
4. FOR ALL valid Ledgers, the fact set extracted from the Markdown_Report SHALL equal the fact set extracted from the HTML_Report.

### Requirement 15: Zero-config report

**User Story:** As a new user with no Verifier_Config, I want the report to work and to tell me why coverage is zero, so that I know the next step.

#### Acceptance Criteria

1. WHEN no Verifier_Config exists and the Ledger holds Claims, THE Report_Command SHALL render both Report_Files without error.
2. WHEN no Current_Claim has a verifier (every Claim_Verdict has the reason code NO_VERIFIER or no Claim_Verdict exists) and M is greater than 0, THE first line SHALL read `verification coverage 0 of M tasks` and the text `coverage 0 of M: no verifier configured` SHALL appear in the same section.
3. THE zero-config report SHALL show each such Claim with the Verdict UNKNOWN and the reason code NO_VERIFIER, and SHALL list it in Open items with the next step "add a verifier".
4. THE Report_Command SHALL NOT read the Verifier_Config to decide the Coverage_Count.
5. THE zero-config report SHALL mention `toolmark init` only WHEN that command exists in the CLI help of the same repository version.

### Requirement 16: `verify` summary line and hint

**User Story:** As the owner, I want `verify` to end with a short summary and the next step, so that I know the state without reading each line.

#### Acceptance Criteria

1. WHEN `node src/cli.mjs verify` finishes a run that produced Verdicts, THE `verify` command SHALL print as its last two lines one summary line and one next-step hint.
2. THE summary line SHALL contain the count of each of the four Verdicts and the text `Open items before merge: N`, where N is computed per Task_Key by the same function as in Requirement 6.
3. WHEN at least one Open_Item exists, THE next-step hint SHALL name the fix for the first Open_Item in ascending Case_Number order and the command `node src/cli.mjs report`; WHEN there are no Open_Items, THE next-step hint SHALL state that `node src/cli.mjs report` writes the report files.
4. WHEN the environment variable `NO_COLOR` is set to any non-empty value, THE `verify` command SHALL print no ANSI escape sequence.
5. WHEN stdout is not a terminal, THE `verify` command SHALL print no ANSI escape sequence.
6. IF the run is not approved or no Claim needs a Verdict, THEN THE `verify` command SHALL print the summary line for the current Ledger state and SHALL state that nothing was run.
7. THE `verify` command SHALL keep its existing Verdict lines, exit codes and approval behavior unchanged.
8. THE `verify` command SHALL use no Forbidden_State_Word in the summary line or the hint.

### Requirement 17: `npm run demo`

**User Story:** As a judge or a new user, I want to see the report and the tamper check in one minute without Kiro, so that I understand the product from a clean clone.

#### Acceptance Criteria

1. THE package.json SHALL define a `demo` script that runs a Node script from this repository, and SHALL add no dependency.
2. WHEN a user runs `npm run demo` on a clean clone that has had no `npm install`, THE Demo_Command SHALL succeed.
3. THE Demo_Command SHALL read a Fixture_Ledger and its related fixture files from `test/fixtures/`, and SHALL need no Kiro installation, no network and no Verifier_Config.
4. THE Demo_Command SHALL write the Markdown_Report to `docs/demo/report.md` and the HTML_Report to `docs/demo/report.html`, SHALL overwrite only those two files, SHALL NOT touch `.toolmark/`, and SHALL print the paths; both Demo_Files are committed to the repository so that GitHub Pages can serve the HTML_Report.
5. THE Fixture_Ledger SHALL contain at least one Current_Claim of each Verdict, one UNKNOWN for each of the three reason codes, one task with a Superseded_Claim that was CONTRADICTED and then PROVEN, one verifier run with a command, an exit code and a duration, and one value that shows `[REDACTED]`.
6. THE Fixture_Ledger SHALL pass `verifyChain` and SHALL use fake data only and file names that do not start with `.env`.
7. THE Demo_Command SHALL then copy the Fixture_Ledger to a temporary folder, change one byte in one entry of the copy, run the same chain check as `ledger-verify` on the copy, and print the line `Ledger chain broken at seq N.` with the first broken sequence number.
8. THE Demo_Command SHALL change only the copy and SHALL leave the Fixture_Ledger and the written Demo_Files unchanged.
9. THE Demo_Command SHALL print the Open_Items_Line of the demo report and SHALL print the path of the HTML_Report as the last line.
10. THE Demo_Command SHALL complete in under 10 seconds on the Owner's machine.
11. THE Demo_Files SHALL be byte-identical on every run and on every operating system, with LF line endings, so that the HTML_Report can be published as one static file and the CI check of Requirement 1 criterion 12 passes on `windows-latest`.

### Requirement 18: Pull request template (P9)

**User Story:** As a reviewer, I want every pull request to show the commands that were run and the Toolmark line, so that completion claims in pull requests come with evidence.

#### Acceptance Criteria

1. THE repository SHALL contain `.github/pull_request_template.md`.
2. THE template SHALL contain a section "Completion evidence" with a place to list commands run with their exit codes and a place to list commands not run with the reason.
3. THE template SHALL contain a slot for the line `Open items before merge: N` with the Ledger_Head_Hash, and a note that the line is printed by the Report_Command and pasted unchanged.
4. THE template SHALL contain no Forbidden_State_Word as a status and SHALL NOT claim that a pull request is approved or complete.
5. THE Toolmark SHALL include a smoke test that checks criteria 1 to 3.

### Requirement 19: Report steering file

**User Story:** As the owner, I want the report wording rules to load only when report source files are in context, so that the always-loaded steering stays short.

#### Acceptance Criteria

1. THE repository SHALL contain a steering file in `.kiro/steering/` with front matter `inclusion: fileMatch` and a `fileMatchPattern` that matches the report source files and the report test files.
2. THE steering file SHALL state the wording rules of Requirement 13, the theme rules of Requirement 10, the escaping rule of Requirement 9 criterion 4 and the color-pair rule of Requirement 12.
3. THE steering file SHALL be shorter than 60 lines.
4. THE Toolmark SHALL include a smoke test that parses the front matter and checks that the inclusion mode is `fileMatch` and that the pattern is non-empty.
5. THE steering file SHALL contain none of the Forbidden_State_Words except inside a sentence that lists them as forbidden.

### Requirement 20: Technology and cost constraints

**User Story:** As the owner, I want the report work to stay small and local, so that it costs no credits at run time and no new dependencies.

#### Acceptance Criteria

1. THE Toolmark SHALL add no runtime dependency and no new dev dependency for this feature.
2. THE report modules SHALL import only Node.js built-in modules and existing Toolmark modules.
3. THE report modules SHALL call `spawn` or `exec` with `shell: false` or not at all.
4. THE report modules SHALL make no model call and no network call.
5. THE Report_Command SHALL complete in under 2 seconds for a Ledger of 2,000 entries.
6. THE existing tests of the toolmark-core modules SHALL pass without change, and the only change to an existing module SHALL be the additive Tests_Changed_Field appended by `verify` (Requirement 22).
7. THE report spec tasks SHALL be ordered so that the CI_Workflow comes first, each following module is one task with its own tests, and a checkpoint task comes after the report generation and again after the demo; the task for Requirement 22 comes before the report model task.

### Requirement 21: Property-based and example tests

**User Story:** As the owner, I want tests that exercise the report on many inputs, so that wording, counts and consistency hold for any Ledger.

#### Acceptance Criteria

1. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers, the fact set of the Markdown_Report equals the fact set of the HTML_Report (Requirement 14).
2. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers, the Fixed_Text of both Report_Files contains no Forbidden_State_Word and no word listed in Requirement 13 criteria 3 and 4 (the Fixed_Text is tested through a Ledger with neutral values), and the Report_Files contain no "autopsy".
3. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers, including Ledgers where the same `taskId` occurs in two different `specPath` values, the number N in the Open_Items_Line equals the number of Current_Claims per Task_Key whose Claim_Verdict is not PROVEN, equals the number of lines in the Open items section, and the four Verdict counts sum to M; FOR ALL Ledgers with a broken chain, N equals the number of non-PROVEN Current_Claims plus the number of PROVEN Current_Claims whose Claim entry or Claim_Verdict entry has a sequence number greater than or equal to the first broken sequence number.
4. THE Toolmark SHALL include a property test: FOR ALL strings used as task text, reason text, command output and path, the HTML_Report contains no `<script` element and no `on*` attribute that is not in the Fixed_Text.
5. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers and all Gap_File contents, rendering the same Ledger and Gap_File twice gives byte-identical Report_Files.
6. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers and all Gap_File contents, the Report_Command appends no entry to the Ledger, leaves the Gap_File bytes unchanged, and `verifyChain` gives the same result before and after.
7. THE Toolmark SHALL include a property test: FOR ALL Palette pairs generated by the test, the contrast function is symmetric in luminance order and returns a ratio between 1 and 21.
8. THE Toolmark SHALL include example tests, among them one with a PROVEN Current_Claim after the break that is counted as an Open_Item and shown with "after the break: not trusted", for the Fixture_Ledger: each Verdict stamp appears with its word; the superseded-then-PROVEN claim shows its Claim_History; zero-config shows `coverage 0 of M: no verifier configured`; an empty Ledger shows "no claims recorded"; a broken chain shows `Ledger chain broken at seq N`; `NO_COLOR` removes ANSI sequences from `verify`; the demo prints the broken sequence number of the tampered copy.
9. THE property tests SHALL use `fast-check` with at least 100 runs each and SHALL use `node:test`, as the toolmark-core tests do.
10. THE Toolmark SHALL include a property test: FOR ALL strings used as ledger values (task text, reason text, command output, path, specPath), every `<` and `>` in the Markdown_Report that comes from a ledger value is preceded by a backslash or lies inside a code span, and the visible text of the escaped value (backslash escapes and code spans resolved by the GFM rules, no zero-width character present) equals the original value after each newline is replaced by a single space; the Fixed_Text of the Markdown_Report contains no `<` and no `>` outside code fences defined by the design.
11. THE Toolmark SHALL include a property test: FOR ALL valid Ledgers, the Report_Files contain no CR character.
12. THE Toolmark SHALL include a property test: FOR ALL lines of a Gap_File (valid records, malformed lines, empty lines), the Report_Command does not fail, shows every valid Gap_Record, and shows the exact count of unreadable gap lines.
13. THE Toolmark SHALL include a property test: FOR ALL generated Termination_Status inputs, the Termination_Status function never returns COMPLETED or PARTIAL when a `capture_error` entry or a Gap_Record lies in the window, and returns TERMINATED or FAILED only when a Ledger entry records it.

### Requirement 22: `verify` records the test-change warning

**User Story:** As a reviewer, I want the test-change warning stored in the Ledger when the verifier ran, so that the report shows what `verify` showed the Owner and never asks git later.

#### Acceptance Criteria

1. WHEN `node src/cli.mjs verify` appends a `finding` entry, THE `verify` command SHALL include the Tests_Changed_Field in that entry.
2. THE value of the Tests_Changed_Field SHALL equal the list of test and config files, untracked files included, that the Dry_Run_Preview of the same run printed, in the same order, each as an object `{ status, path }` where `status` is the git status letter (A, M, D, T, ...) for a tracked file and `"untracked"` for an untracked file.
3. IF git could not answer (git missing, unknown Baseline_SHA, not a repository), THEN THE value of the Tests_Changed_Field SHALL be `null` and the `finding` entry SHALL carry a reason text for it.
4. THE Verdict_Function SHALL ignore the Tests_Changed_Field, so that no Verdict changes because of it.
5. THE `verify` command SHALL keep its existing Verdict lines, exit codes and approval behavior, and the existing toolmark-core tests SHALL pass without change.
6. THE Toolmark SHALL include example tests: a `finding` with a list renders each path with its status, labelled "recorded at verify time", and a file with status `D` is shown as "deleted"; a `finding` without the field renders "not recorded (finding predates this field)"; a `finding` with `null` and a reason renders "not determined" with the reason.
7. THE Toolmark SHALL include a property test: FOR ALL `finding` entries with a generated Tests_Changed_Field (list of `{ status, path }` objects, `null` with reason, or absent), the Report_Model shows exactly one of the three renderings of criterion 6, and the Verdict of the Claim is the same as for the same `finding` without the field.
