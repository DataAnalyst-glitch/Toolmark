# Not verified: 5 of 7 claims are open items. Verification coverage 6 of 7 tasks.

## Summary

| Field | Value |
| --- | --- |
| Report time (UTC) | 2026-01-01T00\:00:20.000Z |
| Ledger chain | intact |
| Ledger entries | 20 |
| Ledger head hash | `2a517e010b77b7fe90427084fa9d5e22c9400780ad23761e2c60485b4cbc011e` |
| Verification coverage | verification coverage 6 of 7 tasks |
| Coverage note | none |
| Unknown reasons | NO_VERIFIER 1, CAPTURE_INCOMPLETE 1, SURFACE_UNSUPPORTED 1, no verdict yet 0 |
| Claims | 7 |

## Case file 1

| Field | Value |
| --- | --- |
| Case number | Case 1 |
| Claim id | c1 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 1 |
| Task text | Add the parser |
| Verdict | PROVEN |
| Reason code | none recorded |
| Evidence ids | e-c1 |
| Command | node --test test/demo.test.mjs |
| Exit code | 0 |
| Duration (ms) | 120 |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | IDE |
| Tests changed | recorded at verify time: none |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

Owner test exited 0.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 1 | 2026-01-01T00\:00:01.000Z | claim | chain intact |
| 2 | 2026-01-01T00\:00:02.000Z | finding | chain intact |
| 3 | 2026-01-01T00\:00:03.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 2

| Field | Value |
| --- | --- |
| Case number | Case 2 |
| Claim id | c2 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 2 |
| Task text | Add the formatter |
| Verdict | NOT_PROVEN |
| Reason code | none recorded |
| Evidence ids |  |
| Command | no run recorded |
| Exit code | no run recorded |
| Duration (ms) | no run recorded |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | IDE |
| Tests changed | no run recorded |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

Capture was complete and no verifier result exists.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 4 | 2026-01-01T00\:00:04.000Z | claim | chain intact |
| 5 | 2026-01-01T00\:00:05.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 3

| Field | Value |
| --- | --- |
| Case number | Case 3 |
| Claim id | c3 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 3 |
| Task text | Add the exporter |
| Verdict | CONTRADICTED |
| Reason code | none recorded |
| Evidence ids | e-c3 |
| Command | node --test test/demo.test.mjs |
| Exit code | 1 |
| Duration (ms) | 127 |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | CLI |
| Tests changed | recorded at verify time: none |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

Owner test exited 1 after the task was ticked.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 6 | 2026-01-01T00\:00:06.000Z | claim | chain intact |
| 7 | 2026-01-01T00\:00:07.000Z | finding | chain intact |
| 8 | 2026-01-01T00\:00:08.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 4

| Field | Value |
| --- | --- |
| Case number | Case 4 |
| Claim id | c4 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 4 |
| Task text | Add the logger |
| Verdict | UNKNOWN |
| Reason code | NO\_VERIFIER |
| Evidence ids |  |
| Command | no run recorded |
| Exit code | no run recorded |
| Duration (ms) | no run recorded |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | IDE |
| Tests changed | no run recorded |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

No verifier is configured for this task.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 9 | 2026-01-01T00\:00:09.000Z | claim | chain intact |
| 10 | 2026-01-01T00\:00:10.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 5

| Field | Value |
| --- | --- |
| Case number | Case 5 |
| Claim id | c5 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 5 |
| Task text | Add the cache |
| Verdict | UNKNOWN |
| Reason code | CAPTURE\_INCOMPLETE |
| Evidence ids |  |
| Command | no run recorded |
| Exit code | no run recorded |
| Duration (ms) | no run recorded |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | IDE |
| Tests changed | no run recorded |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

Capture for this window is incomplete.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 11 | 2026-01-01T00\:00:11.000Z | claim | chain intact |
| 12 | 2026-01-01T00\:00:12.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 6

| Field | Value |
| --- | --- |
| Case number | Case 6 |
| Claim id | c6 |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 6 |
| Task text | Add the web view |
| Verdict | UNKNOWN |
| Reason code | SURFACE\_UNSUPPORTED |
| Evidence ids |  |
| Command | no run recorded |
| Exit code | no run recorded |
| Duration (ms) | no run recorded |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | Web |
| Tests changed | no run recorded |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

This surface is not supported.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 13 | 2026-01-01T00\:00:13.000Z | claim | chain intact |
| 14 | 2026-01-01T00\:00:14.000Z | verdict | chain intact |

### Claim history

no earlier claims

## Case file 7

| Field | Value |
| --- | --- |
| Case number | Case 7 |
| Claim id | c7b |
| Spec path | .kiro/specs/demo/tasks.md |
| Task id | 7 |
| Task text | Add the scheduler |
| Verdict | PROVEN |
| Reason code | none recorded |
| Evidence ids | e-c7b |
| Command | node --test test/demo.test.mjs |
| Exit code | 0 |
| Duration (ms) | 120 |
| Baseline SHA | `1111111111111111111111111111111111111111` |
| Tree fingerprint | no snapshot recorded |
| Surface | IDE |
| Tests changed | recorded at verify time: none |
| Before and after | not applicable |
| Test held by | not applicable |
| Chain check | chain intact |

### Cause of verdict

Owner test exited 0.

### Examination

| Seq | UTC time | Type | Chain check |
| --- | --- | --- | --- |
| 18 | 2026-01-01T00\:00:18.000Z | claim | chain intact |
| 19 | 2026-01-01T00\:00:19.000Z | finding | chain intact |
| 20 | 2026-01-01T00\:00:20.000Z | verdict | chain intact |

### Claim history

claim 2 for task 7 in spec .kiro/specs/demo/tasks.md

| Claim id | Verdict | Date | Order |
| --- | --- | --- | --- |
| c7a | CONTRADICTED | 2026-01-01T00\:00:15.000Z | 1 |

## Coverage

| Surface | Task hook | Tool hook | Git | Sub-agent hooks | Probe file | Claims |
| --- | --- | --- | --- | --- | --- | --- |
| IDE | Captured | Captured | Captured | Captured | docs/probes/README.md | 5 |
| CLI | Unknown | Captured | Captured | Captured | docs/probes/README.md | 1 |
| sub-agent | Captured | Captured | Captured | Captured | docs/probes/README.md | 0 |
| Web | Not tested in this project | Not tested in this project | Not tested in this project | Not tested in this project | none | 1 |
| Crew | Not tested in this project | Not tested in this project | Not tested in this project | Not tested in this project | none | 0 |

A listed row is a record of what a probe observed, not a claim that the surface is supported.

### Termination status

| Surface | Status | Ledger positions |
| --- | --- | --- |
| IDE | UNKNOWN | no event recorded |
| CLI | UNKNOWN | no event recorded |
| Web | UNKNOWN | no event recorded |

### Capture gaps

no gaps.jsonl file found

## Open items

- Case 2; NOT_PROVEN; reason none recorded: Capture was complete and no verifier result exists.; evidence ; next step: run verify
- Case 3; CONTRADICTED; reason none recorded: Owner test exited 1 after the task was ticked.; evidence e-c3; next step: fix the failure and run verify
- Case 4; UNKNOWN; reason NO\_VERIFIER: No verifier is configured for this task.; evidence ; next step: add a verifier
- Case 5; UNKNOWN; reason CAPTURE\_INCOMPLETE: Capture for this window is incomplete.; evidence ; next step: re-run verify after the next turn ends
- Case 6; UNKNOWN; reason SURFACE\_UNSUPPORTED: This surface is not supported.; evidence ; next step: capture this surface or add a T-file verifier

## What this report does not show

- PROVEN means the owner's verifier ran and the recorded checks matched. It does not mean the work is correct.
- UNKNOWN means Toolmark did not have enough evidence to decide.
- A missing record is not a statement about the work.
- The Ledger check is tamper-evident only: a changed line breaks the chain, but a rewrite of the whole file with a new head hash is not detected.
- Store the head hash outside the workspace, for example in the pull request description.

## Pull request line

Paste this line unchanged. It is printed by `node src/cli.mjs report`.

```text
Open items before merge: 5  PROVEN=2 NOT_PROVEN=1 CONTRADICTED=1 UNKNOWN=3  head 2a517e010b77b7fe90427084fa9d5e22c9400780ad23761e2c60485b4cbc011e
```
