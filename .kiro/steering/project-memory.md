---
inclusion: always
---

# Project memory: Toolmark (short on purpose: loaded every turn, costs credits)

Source of truth: `docs/PRD.md` (v1.6). Build ONLY what the PRD says; changes need the owner's "lock ok" plus a PRD version row. Plan and steps: `docs/TODO.md`. Rules facts: `docs/rules-summary.md`. Kiro facts: `/kiro-facts` (manual). Run `/preflight` before every task.

## What
Toolmark = evidence layer for Kiro agent sessions. An agent's "done" (`[x]` in tasks.md) is a claim. Toolmark checks each claim with an owner-side, deterministic verifier and reports coverage (what it could not see). Verdicts: PROVEN, NOT_PROVEN (only when capture is complete), CONTRADICTED, UNKNOWN (NO_VERIFIER, CAPTURE_INCOMPLETE, SURFACE_UNSUPPORTED). No "safe" state. Never say "Kiro is broken" or "nobody does this".

## Hard facts
- Event: Kiroween 2026. Submit by Dec 3, 2026 (hard deadline Dec 4, 2:00 PM PT = Dec 5, 3:30 AM IST). New work only. Public GitHub repo, license visible, `/.kiro` committed and never in `.gitignore`. Video under 3 min on YouTube. Write-up must cover IDE/CLI/Web/Crew, custom agents, hooks, specs, steering, MCP, PBT, powers. Disclose any pre-existing work.
- Credits: start 780 on Nov 22, no more coming. Stop stretch work at 240 left; feature freeze at 120 left; never spend the last 120 on features. One task at a time, Supervised mode, never "Run all tasks". Log every task in `docs/credit-log.md`.
- Env: Windows, PowerShell, git 2.55, node v24.15, kiro-cli 3.3.0. Sandbox OFF for building; ON only for probes (DEFAULT_BLOCKED). User deny rules exist (no push to main, no `.env*`): never name fixtures `.env*`.
- Design: D1 verifier owner-side; D2 no verifier = UNKNOWN; D3 do not rely on PostTaskExec alone; D4 ledger in `.toolmark/`, agent writes denied; D5 snapshots include untracked files; D6 OWNER_DECISION ticks need a user prompt; D7 never auto-run agent code outside the sandbox; D8 probes as a sandbox on/off x IDE/CLI matrix.

## Now
Tier T1 (Nov 23-25): finish setup, probes P1-P8, fixtures, specs for FR-1 to FR-4. Check A on Nov 26. Dates and priorities are in PRD section 11.

## Style
Reply in Telugu with English technical terms; concise; one step at a time; honest critique with sources; ratings are estimates, never guarantees.