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