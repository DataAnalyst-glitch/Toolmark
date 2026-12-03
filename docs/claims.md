# Claims table (P8)

Every number in the README and the write-up, with where it comes from. Checked by hand on Dec 1, 2026; an automated check is a roadmap item.

| Claim | Value | Evidence | Check |
|---|---|---|---|
| Self-audit line | PROVEN=65, UNKNOWN=6, CONTRADICTED=0 | owner `verify` output, Dec 1 (`docs/self-audit.md`) | manual: rerun `node src/cli.mjs verify` |
| Tests | 461 passing | owner `node --test` run, Dec 1; CI run on 2e0243e | CI badge |
| Spec tasks | 44 (19 + 16 + 9) | `.kiro/specs/*/tasks.md` | count top-level tasks |
| Core tasks that needed a fix after the tick | 10 of 19 | `docs/self-audit.md` Number C | each row links a commit |
| PBT-found defects | 2 (`-0` payload, CR in HTML) | `docs/friction-log.md` 10, `docs/ai-strategy-log.md` | manual |
| Probe cells | 9 cells plus P10 and P11 | `docs/probes/` | list the files |
| Tests after D1b | 464 passing | owner `npm.cmd test` run, Dec 2; CI on PR #31 | CI badge |
| D1b credits | 5.82 | Kiro vibe chat, `docs/credit-log-fixes.md` | manual: Kiro credits display |
| Power import time | 4:10 | phone stopwatch, Run 1, `docs/kiro-journal.md` | manual: single run, repeated in Run 2 |
| Time to first verdict | 25:00 | phone stopwatch, Run 1, includes one failed attempt and the manual gate and guard step (`docs/kiro-journal.md`) | manual: single run, repeated in Run 2 |
| Run 1 ledger length | 59 entries, chain intact | owner `report`, Run 1 (`docs/kiro-journal.md`); demo report not committed | manual |
| Run 2 claims | c-3-1 CONTRADICTED, then c-23-1 PROVEN (task 1); c-35-2 PROVEN (task 2) | owner `verify` and MCP output, Run 2, Dec 2 (`docs/kiro-journal.md`) | manual: video clips; demo report not committed |
| Run 2 final count | PROVEN=2, Open items 0 | owner `verify`, Run 2 | manual |
| Run 2 ledger length | 46 entries, chain intact | owner `report`, Run 2 (`docs/kiro-journal.md`); demo report not committed | manual |
| Run 2 MCP output | exit code 1, `add(2, 3)` got -1 | `toolmark_verdicts` from `toolmark-ws`, Run 2 | manual: MCP clip |
| Video clips | 8 Game Bar clips; `report-scroll.mp4` 28.8 s, 1280x720 | owner PC; `video-assets` branch | manual: file properties |
| Frankenstein parts | five parts: hooks, hash-chained ledger, owner-held tests outside the agent, MCP server, Power | `docs/PRD.md` section 10.1 score item S3 | "Frankenstein" in PRD S3 |
