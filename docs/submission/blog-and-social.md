# Blog post and social post (drafts; the owner publishes)

## Blog (third-party platform, published during the submission period)
Title: Every Kiro tick, backed by your own test: building Toolmark for Kiroween 2026

This post was written as part of Kiroween 2026.

When a Kiro spec agent ticks a task, the tick is a claim. I built Toolmark to back each claim with evidence I control: Kiro hooks record the tick into a hash-chained ledger, my own test runs outside the agent only after I type YES, and the next task is gated while a claim is contradicted.

What surprised me while probing Kiro's hooks: ticks come from the `task_update` tool, a sandboxed network failure can still exit 0, and a `PreToolUse` hook that exits 2 stops the agent on the IDE and the CLI, for sub-agents too.

The most useful number: Toolmark verified its own build tick by tick. 71 ticks, 65 PROVEN, 6 UNKNOWN with the reason. Repo: https://github.com/DataAnalyst-glitch/Toolmark

Video (under 3 minutes): https://youtu.be/GIMPoXVlsr8

## Social post (must start with the hashtag)
#KiroweenHackathon26 My favorite thing about Kiro: specs give every task a test it can be held to. I built Toolmark, which backs every Kiro tick with my own test and blocks the next task while one is contradicted. It changed how I trust agent work: a tick is a claim until my test says PROVEN. https://github.com/DataAnalyst-glitch/Toolmark Video: VIDEO_URL
