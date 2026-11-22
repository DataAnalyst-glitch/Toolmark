# TODO (build plan)

Scope comes only from `docs/PRD.md`. Updated Nov 22, 2026.

## Done
- [x] S1 Setup: folder, git init, Trust, Supervised mode, versions (git 2.55, node 24.15, kiro-cli 3.3.0), user `.kiro` read, sandbox confirmed off
- [x] S2 Steering (project-memory, evidence-policy, credits-guard) visible in the Kiro panel; PRD v1.6 in `docs/`

## T1 Foundation and probes (Nov 23-25). Exit: Check A on Nov 26
- [ ] S2-j lean docs: credit-log, credit-plan, TODO
- [ ] S2-k preflight.md and rules-summary.md; first commit (the owner pushes by hand)
- [ ] `docs/kiro-journal.md` and `docs/friction-log.md` created; proof (screenshot or output) for every Kiro feature used
- [ ] Probe scripts written, then P1 to P8 run in the matrix: sandbox off/on x IDE/CLI (CLI: also --tui and --legacy-ui)
- [ ] Fixtures: synthetic `tasks.md` with 5 ticked tasks covering every verdict; one real recorded case from earlier work (data only, no code)
- [ ] Kiro spec for FR-1 to FR-4; `design.md` decides how a task maps to a verifier
- Check A passes when: probe results are recorded with proof, fixtures exist, the spec is approved, credits used are 100 or less.

## Probes
P1 do PreToolUse/PostToolUse hooks fire for sub-agent tool calls. P2 does PostToolUse carry the tool result or exit code. P3 which fields do PreTaskExec/PostTaskExec carry. P4 does a non-zero Stop or PostTaskExec hook make the agent act again. P5 does PreTaskExec block a task. P6 do hooks run inside or outside the sandbox, and can they write to the workspace. P7 does a read result show truncation. P8 do hooks run in CLI --tui as well as --legacy-ui. Also note: does a sub-agent run leave files under `~/.kiro/sessions` or `~/.kiro/tasks` (names only; contents are private). Probes write to workspace-relative paths.

## T2 Claim Check core (Nov 26-28). Demo-ready Nov 28
FR-1 to FR-4, FR-7, start FR-12. Cut rule: if not ready by Nov 28, simplify FR-9 and keep FR-8.

## T3 Coverage, report, guard, MCP (Nov 29-Dec 1). Check C
FR-5, FR-6, FR-8, FR-9, FR-12, FR-13.

## T4 Submission (Dec 1-3)
FR-14 (Power), video under 3 minutes, README, Kiro write-up, blog post and social post (#KiroweenHackathon26 first), license, final GO/NO-GO. Submit Dec 3.

## Parked ideas (not in the PRD; need "lock ok")
- I-32 Coverage row for the validation sub-agent ("not applicable" for Spec agents).
- I-33 Read on-disk session and task records as a capture source if sub-agent hooks do not fire.
- Autopsy-style HTML report as a Kiroween theme (COULD).