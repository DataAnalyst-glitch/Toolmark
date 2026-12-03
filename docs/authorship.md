# Authorship

Kiro (IDE spec mode and Default chats, Kiro CLI for probes) wrote the product code and its tests: everything under `src/`, `test/`, `power/server/` (generated), `.kiro/specs/*/`, `.kiro/hooks/toolmark-*.json`, `.kiro/agents/`, `.kiro/steering/report-wording.md`, `scripts/demo.mjs`, `scripts/build-fixture-ledger.mjs`, `scripts/build-power.mjs`.

The Kiro Web planning assistant (this project's reviewer) wrote, as pull requests the owner merged:

| Files | Kiro reviewed |
|---|---|
| `docs/PRD.md` and its versions, `docs/TODO.md`, `docs/write-up-notes.md`, `docs/self-audit.md`, `docs/problems-solved.md`, `docs/probes/README.md` (cells 7 to 11), `docs/probes/p10-*.md`, `docs/probes/p11-*.md`, `docs/privacy-review.md`, `docs/kiro-usage.md`, `docs/claims.md`, this file, `README.md` (draft) | not reviewed; minor scripts outside the main build |
| `.kiro/steering/project-memory.md`, `evidence-policy.md` (framing section) | loaded by Kiro on every turn |
| `scripts/sync.ps1`, `scripts/dogfood-config.mjs`, `scripts/p479/*`, the `Credits` check in `scripts/task-done.ps1` | not reviewed; minor scripts outside the main build |
| AI log, friction log and credit log rows | — |
| `docs/submission/handoff.md`, `docs/kiro-journal.md` (Run 1 and Run 2 sections) and the other drafts in `docs/submission/` | owner reviews and merges |

D1b report polish: Kiro (Vibe mode) wrote it (`src/` report code). The Kiro Web assistant then fixed whitespace and refreshed `docs/demo/report.png`.

The report scroll in the final video is an automated capture (headless Chromium) of the real Run 2 `report.html`, made by Claude; the page was not modified. An earlier scroll capture of the committed demo report (`report-scroll.mp4`, by the Kiro Web assistant) was not used, and its `video-assets` branch was deleted.

The final video (https://youtu.be/GIMPoXVlsr8) is edited by the owner with Claude (Anthropic), from the owner's real screen recordings. Narration is text-to-speech (Gemini). Every edit is listed in the video description.

The owner made every decision (scope, locks, cuts), ran every verify with YES, wrote the verifier config, and created `.kiro/settings/mcp.json` where the workspace deny rule stopped the agent. One task (loop task 3) was first written in a Kiro Default chat by mistake and then ticked from the spec; that is recorded in `docs/credit-log.md`.
