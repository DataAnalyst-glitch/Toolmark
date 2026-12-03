# Video script (target 2:15, hard limit under 3:00)

Real footage only. Record each shot separately; edit with cuts and speed-ups listed in edits.md.

| Time | Shot (what is on screen) | Narration / caption |
|---|---|---|
| 0:00-0:08 | Title card on dark background | "Every Kiro tick, backed by your own test." |
| 0:08-0:22 | Kiro spec chat says a task is complete; tasks.md shows [x] | "An agent's 'done' is a claim, not evidence. Kiro ticked this task. Did it really work?" |
| 0:22-0:35 | Agent Hooks panel: toolmark-collect, guard, gate | "Toolmark records every tick with Kiro hooks, into a hash-chained ledger." |
| 0:35-0:55 | Terminal: `node src/cli.mjs verify`, preview, owner types YES, verdict CONTRADICTED | "Only the owner can run the check. My test, outside the agent. CONTRADICTED." |
| 0:55-1:15 | Kiro tries to start the next task; the gate blocks it with the message | "While a claim is contradicted, Kiro can't move on. It can only fix this task." |
| 1:15-1:30 | Agent calls toolmark_verdicts through MCP, reads the failing output, fixes the code | "The agent reads why, through a read-only tool, and fixes the work." |
| 1:30-1:45 | Owner verify again: PROVEN; claim history shows CONTRADICTED then PROVEN; next task starts | "The owner's test decides PROVEN. The agent never certifies itself." |
| 1:45-1:55 | HTML case-file report: verdict tiles, case file with stamp | "Every claim becomes a case file, with its cause and evidence." |
| 1:55-2:05 | `npm run demo` tamper step: "Ledger chain broken at seq 5." | "Change one byte, and the ledger shows it." |
| 2:05-2:15 | `init` proposing verifiers from Kiro's Check lines; self-audit line PROVEN=65 | "Kiro writes the check. Toolmark holds Kiro to it. Toolmark verified its own build: 65 of 71 ticks PROVEN." |
| 2:15-2:20 | End card: hook line, repo URL | "Every Kiro tick, backed by your own test." |

Captions: English, burned in. Music: none, or royalty-free only. If narration is text-to-speech, say so in the description.

## Clips available
Real clips only. Do not invent footage.

| Script time | Shot | Clip |
|---|---|---|
| 0:08-0:22 | Spec chat and `tasks.md` tick | Game Bar, Run 2 (start of task 1) |
| 0:22-0:35 | Agent Hooks panel | Game Bar, Run 2 (setup check, if captured) |
| 0:35-0:55 | verify, YES, CONTRADICTED | Game Bar, Run 2 |
| 0:55-1:15 | Gate blocks task 2 | Game Bar, Run 2 |
| 1:15-1:30 | `toolmark_verdicts` through MCP | Game Bar, MCP clip |
| 1:30-1:45 | verify again, PROVEN | Game Bar, Run 2 |
| 1:45-1:55 | HTML case-file report | Claude-recorded scroll of the real Run 2 report.html (automated Playwright capture; page not modified); earlier report-scroll.mp4 on branch video-assets was the demo report |
| 2:05-2:15 | `init` proposing verifiers | Game Bar, part of Run 1, if it shows `init` |

No clip exists for these shots. Build them as text cards using only text from repo files:
- 0:00-0:08 title card, and 2:15-2:20 end card: the hook line and the repo URL.
- 1:55-2:05 tamper line: use the `npm run demo` output text quoted in the docs, or skip the shot.
- 2:05-2:15 self-audit numbers: text card from `docs/self-audit.md`.

