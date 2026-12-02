# Blog post and social post (drafts; the owner publishes)

## Blog (third-party platform, published during the submission period)
Title: Every Kiro tick, backed by your own test: building Toolmark for Kiroween 2026

This post was written as part of Kiroween 2026.

When a Kiro spec agent ticks a task, the tick is a claim. I built Toolmark to back each claim with evidence I control: Kiro hooks record the tick into a hash-chained ledger, my own test runs outside the agent only after I type YES, and the next task is gated while a claim is contradicted.

What surprised me while probing Kiro's hooks: ticks come from the `task_update` tool, a sandboxed network failure can still exit 0, and a `PreToolUse` hook that exits 2 stops the agent on the IDE and the CLI, for sub-agents too.

The most useful number: Toolmark verified its own build tick by tick. 71 ticks, 65 PROVEN, 6 UNKNOWN with the reason. Repo: https://github.com/DataAnalyst-glitch/Toolmark

Video (under 3 minutes): https://youtu.be/GIMPoXVlsr8

## Social post (must start with the hashtag)
#KiroweenHackathon26 Kiro specs let an agent finish a whole task list in an afternoon. Before I merge, I still want one answer: did it pass my tests? So I built Toolmark for Kiroween 2026. Kiro hooks record every tick in a hash-chained ledger, my own test runs outside the agent when I type YES, and a pre-task hook pauses Kiro while a claim is contradicted. Kiro respected that: it stopped, explained why, and offered to fix the task. Kiro built Toolmark too, and Toolmark checked that build: 65 of 71 ticks PROVEN, none contradicted. Any Kiro user can add it as a custom Power. Video (2:55): https://youtu.be/GIMPoXVlsr8 Repo (MIT): https://github.com/DataAnalyst-glitch/Toolmark
