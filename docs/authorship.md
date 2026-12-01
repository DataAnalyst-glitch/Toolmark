# Authorship

Kiro (IDE spec mode and Default chats, Kiro CLI for probes) wrote the product code and its tests: everything under `src/`, `test/`, `power/server/` (generated), `.kiro/specs/*/`, `.kiro/hooks/toolmark-*.json`, `.kiro/agents/`, `.kiro/steering/report-wording.md`, `scripts/demo.mjs`, `scripts/build-fixture-ledger.mjs`, `scripts/build-power.mjs`.

The Kiro Web planning assistant (this project's reviewer) wrote, as pull requests the owner merged:

| Files | Kiro reviewed |
|---|---|
| `docs/PRD.md` and its versions, `docs/TODO.md`, `docs/write-up-notes.md`, `docs/self-audit.md`, `docs/problems-solved.md`, `docs/probes/README.md` (cells 7 to 11), `docs/probes/p10-*.md`, `docs/probes/p11-*.md`, `docs/privacy-review.md`, `docs/kiro-usage.md`, `docs/claims.md`, this file, `README.md` (draft) | read as inputs by every spec; final review pending (Dec 3 task) |
| `.kiro/steering/project-memory.md`, `evidence-policy.md` (framing section) | loaded by Kiro on every turn |
| `scripts/sync.ps1`, `scripts/dogfood-config.mjs`, `scripts/p479/*`, the `Credits` check in `scripts/task-done.ps1` | review pending (Dec 3 task) |
| AI log, friction log and credit log rows | — |

The owner made every decision (scope, locks, cuts), ran every verify with YES, wrote the verifier config, and created `.kiro/settings/mcp.json` where the workspace deny rule stopped the agent. One task (loop task 3) was first written in a Kiro Default chat by mistake and then ticked from the spec; that is recorded in `docs/credit-log.md`.
