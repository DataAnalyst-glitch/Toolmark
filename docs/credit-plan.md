# Credit plan (start balance 780 on Nov 22; the owner buys more if needed)

| Bucket | Credits (plan) |
|---|---|
| Reserve: video, write-up, fixes | 120 |
| T1 Foundation and probes | about 100 |
| T2 Claim Check core | about 230 |
| T3 Coverage, report, guard, MCP | about 165 |
| T4 Submission | about 100 |
| Buffer | about 65 |

Allocations, not predictions. Review points by remaining balance: at 240 or fewer, pause and decide with the owner whether to buy more; at 120 or fewer, no new feature work until credits are bought or the owner chooses fixes, tests, video and write-up only. Nothing is cut for credits.
Known data point: one small IDE turn (about 4 tool calls, 1 min 24 s) showed Est. Credits Used 1.93.
After the first five tasks, let m be the median credits per task. Affordable tasks are about 660 / (1.5 x m). Re-plan then.
Cut ladder (applies to TIME only, never to credits; the owner decides; first cut first; order from PRD v1.18): FR-21, FR-15 (Crew, then Web), FR-16, FR-14, FR-22 with FR-13, the test-change warning (FR-18 cut in PRD v1.12 on probe evidence), the HTML report detail. Never cut: FR-1 to FR-4, FR-7, the Markdown report, probes, honest wording, video, write-up.
Ways to spend less: deterministic work in scripts and shell hooks (no credits); small tasks with named files and clear acceptance; run tests locally; keep always-loaded steering short; write README and blog by hand.