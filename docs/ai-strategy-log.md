# AI development log

What human review caught in Kiro-generated documents, and what Kiro did well. Each entry names the document, the problem, the fix and where the evidence is. Add an entry whenever review catches an error or Kiro does something well. Wording rule: "observed", not "bug", unless the cause is proven.

| # | Date | Document | What happened | Fix or outcome |
|---|---|---|---|---|
| 1 | Nov 23 | requirements | The precedence put NOT_PROVEN above UNKNOWN(NO_VERIFIER), so NO_VERIFIER could never be returned (the PRD says no verifier always means NO_VERIFIER) | Order changed: NO_VERIFIER and SURFACE_UNSUPPORTED before NOT_PROVEN; NOT_PROVEN redefined as verifier configured, capture complete, no result yet |
| 2 | Nov 23 | requirements 4.3 | One switch let the default test command cover every unmapped task, which could mark a task PROVEN that the suite does not test | Default is now per task: only task ids listed as covered use it |
| 3 | Nov 23 | requirements | Requirement 12.5 (hook guard behavior) and Requirement 13 (wording rules) went beyond the scope of the spec | Both removed; the wording rules stay in the always-on steering file |
| 4 | Nov 23 | design | A fingerprint per tick would make every claim except the last one UNKNOWN once later tasks changed files | Fingerprint is taken at each Stop event instead (tree_snapshot) |
| 5 | Nov 23 | design | captureComplete was used but not defined, and NOT_PROVEN depends on it | Defined with three conditions, each with an example test |
| 6 | Nov 23 | design | No hook registration file for the collector, so the collector would never run | Added `.kiro/hooks/toolmark-collect.json` with four triggers |
| 7 | Nov 23 | design | A sentence said non-2 hook exit codes are silent, which contradicts the Kiro hooks docs (stderr reaches the agent) | Sentence corrected |
| 8 | Nov 23 | requirements (Kiro did well) | Kiro asked whether NO_VERIFIER or SURFACE_UNSUPPORTED wins when both apply, instead of guessing | Owner answered: NO_VERIFIER first |
| 9 | Nov 23 | design (Kiro did well) | Kiro added a null check so two failed fingerprints (null equals null) cannot count as a match | Kept |
| 10 | Nov 23 | own process | An old pasted PowerShell block overwrote docs/PRD.md twice | Restored from git; PRD file set read-only; later changes applied by a script that checks anchors |
| 11 | Nov 24 | tasks.md task 1 and package.json | The generated test script `node --test test/` fails on Node 24 (owner PC) and Node 22 (assistant sandbox) with "Cannot find module .../test"; single-file runs passed, so it went unnoticed until `npm test` was run | Script changed to `node --test`, which finds every `*.test.mjs`; design and tasks updated |
| 12 | Nov 24 | design (Redaction) | Review with fake values found secrets the listed patterns miss: `Authorization: Basic` header form, JSON-style `"password": "..."` text, `key = value` with spaces, URL user info, token prefixes such as `ghp_` | Fix requested in Kiro within Requirement 11.1 (owner decides) |
| 13 | Nov 24 | src/tasks.mjs (task 4) | The design says an optional `*` after the box is accepted, but the parser regex needs a space right after `]`, so Kiro-style optional tasks (`- [ ]* 3.2 ...`) are skipped and their ticks would be missed. Our own tasks.md has no `*`, so the tests passed | Fix requested in Kiro to match the design (owner decides) |
