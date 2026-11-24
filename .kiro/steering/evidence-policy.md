---
inclusion: always
---

# Evidence policy

These rules apply to the product (Toolmark) and to how we write about it.

## Findings
Every finding records: evidence id, source (hook, git, independent test run, file system metadata), timestamp (UTC), affected resource, whether it was **observed** or **inferred**, and an explanation.
- Never turn an inference into an observed fact.
- Never label missing evidence as safe, clear, or proven. Missing capture is UNKNOWN.
- Never hide conflicting evidence; show it next to the finding.
- NOT_PROVEN is allowed only when capture for that window is complete. Otherwise use UNKNOWN.

## Vocabulary
- Claims: PROVEN, NOT_PROVEN, CONTRADICTED, UNKNOWN.
- Exposure: OBSERVED, POSSIBLE, UNKNOWN. There is no "safe" state.
- Reads performed inside install scripts or other child processes are invisible to Kiro hooks. They can be POSSIBLE, never OBSERVED.

## Secrets and privacy
- Never store, print, or log secret values. For credential locations record only existence and permission metadata (path, kind), never contents.
- Redact tool inputs and outputs before they enter the ledger.
- Demos use fake packages and fake credentials only. Never run real malware.

## Ledger integrity
- The ledger is written only by hooks or the collector, never by the agent's own file tools.
- Describe it as tamper-evident, not tamper-proof. Anchor the head hash outside the workspace (for example in PR descriptions).

## Actions
- Recovery and any command Toolmark runs itself need explicit human approval, an allowlist, a timeout, and a dry-run preview first.
- Never auto-approve permission prompts with a PermissionRequest hook.
- Budget guard blocks with an explicit exit code 2 and a stderr message that names the budget.

## Wording
- Call usage numbers "usage" or "proxy". Do not call tool-call counts "cost" or "credits".
- Do not claim compliance with any regulation, or legal or forensic admissibility.
- Do not claim uniqueness ("first", "only"). Say what was found and what was not.
- Cite a source and date for every external number. Mark the ones that came from vendor blogs.
- When writing about Kiro behavior, be factual and complete: say "observed", "documented limitation", "sandbox protection by design", or "cause not determined". Do not say "bug" or "flaw" unless the cause is proven. Do not hide a failure, and say what worked. Redact personal data from examples.
## Framing (sponsor-aware, added Nov 24)
Toolmark adds owner-side evidence to Kiro specs. It is not a complaint about Kiro.
- Say: "`task_success` means the task run finished, not that the work was verified. For any agent, 'done' is a claim." Do not say "Kiro sets `task_success` wrongly".
- Say: "Toolmark adds owner-side evidence to each claim." Do not say that Kiro or its agents lie.
- Toolmark does not replace any Kiro verification feature. It adds an owner-defined, independent evidence layer next to them.
- Give Kiro credit where it is true: the check is possible because Kiro hooks expose the tick (`task_update`), task events and turn ends in detail.
- Kiro's own site says its agents "plan, build, review, and verify" (kiro.dev, read Nov 24, 2026). Present Toolmark as owner-side evidence for that verify step.
- The cell 6 moment is shown as recorded: what the agent said next to what the evidence shows. The narration stays on claim versus evidence, not on blame.
- Feedback sent to Kiro (T5) has three parts: observation, probe file, suggestion. Neutral tone.
- Never name, link or describe other projects or hackathon entries anywhere in the repo, the write-up, the video or posts (owner rule, Nov 24). Describe Toolmark on its own: what it captures, when, and how it decides.
