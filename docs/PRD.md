# Toolmark: Product Requirements Document

| Field | Value |
|---|---|
| Version | 1.6 |
| Status | LOCKED (owner-requested lock, Nov 19, 2026). Changes only through the Change Control section |
| Owner | Pathuri Venkateswara Rao |
| Event | Kiroween 2026. Submit by Dec 3, 2026. Hard deadline Dec 4, 2026, 2:00 PM PT |
| Build environment | Owner's Windows PC, Kiro IDE and Kiro CLI, Kiro-native |
| Budget | Start balance 780 Kiro credits on Nov 22 (owner-reported, was 800 earlier) = the real remaining supply (not a soft target). Thresholds by remaining balance: stop stretch at 240, freeze at 120. Hard ceiling, see `docs/credit-plan.md`. To be confirmed on the usage page |
| Rule | Only what is written in this PRD is built |

Provenance: this PRD was drafted in a chat with an external assistant (Kiro Web), then adopted and revised by the owner. Specs, hooks, agents, and code are generated and reviewed in Kiro on the PC. State this in the write-up.

---

## 1. Summary

Toolmark is an evidence layer for Kiro agent sessions. An agent's "done" is a claim. Toolmark checks each claim against evidence the agent cannot write, and reports what it could and could not verify.

Headline: **"The lockfile is clean. The damage isn't."**
Principle: **Unknown is not Safe.** Toolmark never says "safe".

## 2. Problem

Kiro agents mark spec tasks complete (`[x]` in `tasks.md`) and report success. Several public reports and the owner's own build show that this marker is not proof.

| # | Observation | Source | Verification status |
|---|---|---|---|
| E1 | Spec sub-agent killed at the 300-iteration limit, reported as succeeded, task ticked `[x]`, last test run failing (issue #11786) | GitHub issue, search snippet | Page not readable (403). Snippet only |
| E2 | Tasks marked `[x]` even when the file modification failed (issue #3901) | GitHub issue, search snippet | Snippet only |
| E3 | "Kiro says files are updated but they really aren't" (issue #5731) | GitHub issue, search snippet | Snippet only |
| E4 | Checkpoints do not track changes from bash or MCP tools | Kiro docs | Read and verified |
| E5 | Hooks skipped in CLI `--tui` mode, run in `--legacy-ui` (issue #7828) | GitHub issue, search snippet | Snippet only. Probe P8 decides |
| E6 | Hook triggers and spec state are listed as "isolated per sub-agent" (steering, MCP, workspace access, permissions are shared) | Kiro docs, sub-agents page (read Nov 19; table read by column order). Owner-quoted sentence "hooks will not trigger in subagents" not found verbatim | Isolation CONFIRMED (owner pasted the page markdown, Nov 19: Spec state and Hook triggers are in the "Isolated per sub-agent" column). Whether hooks fire inside sub-agents: probe P1 decides |
| E7 | Silent 300-iteration ceiling (issue #10848) | Named in a gist only | Not read |
| E8 | Owner's build: 28 tasks ticked while the sandboxed agent shell could not run tests. A real run then showed 40 unit and 11 e2e failures | Owner first-hand, CI run PR #61 | Owner evidence. Causes are documented design plus the owner's opt-in sandbox. None is a proven Kiro defect |

Honest framing: "A completion claim is not evidence." Do not say "Kiro is broken". Do not say "nobody does this".

## 3. Existing work and positioning

| Existing | What it does | Overlap | Toolmark difference |
|---|---|---|---|
| Kiro built-in **validation sub-agent** (docs read Nov 19, page updated Nov 13, 2026) | After the default agent finishes a substantial change (3+ files, new module, or several requirements), it checks up to 5 claims from your request using focused evidence. Pass or fail with a one-line reason. One correction pass, then stops | Same goal: request vs evidence | Docs say: Plan, Spec, Quick Spec and Bug Fix agents do NOT use it. It inherits the session policy (cannot do more than the agent). It reuses the agent's test results and avoids the full suite. It may use its own judgment for qualitative claims. IDE and CLI V3 only, gradual rollout, not Web or CLI 2.x. A pass "means the checks it chose found no gap, not that the change is correct". No persistent ledger, no coverage map, not per `tasks.md` tick |
| Kiro Crew Task Runner reviewer | LLM reads the git diff. Review exceptions are non-fatal and count as passed | Status of work | Deterministic, owner-side verifier. An unverifiable claim is UNKNOWN, never passed |
| `kiro-verify-completion` skill (listing page, unread) | Instructs the agent to show fresh evidence | Same goal | It runs inside the agent's own session, so it relies on the agent. Toolmark verifies outside it (D1) |
| `ckpt` (GitHub, unread) | Git-based checkpoints for AI sessions, works with Kiro | Side-effect undo | Journal (optional) is not core. Reuse ideas, do not rebuild |
| session-inspector-for-kiro, Kiro Credit Tracker | Credit and usage tracking | Credits | Not built here |
| Spec Doctor (Kiroween entry) | Spec linting and drift | Spec quality | Not built here |
| AgentMon Live (Codenotary) | Live monitoring of agents including Kiro (news snippet) | Monitoring | Monitoring shows activity. Toolmark issues per-claim verdicts and coverage |
| Karate Labs pages | Vendor pages on trust and governance, Kiro | Possible overlap | Unread (403). Do not claim novelty |

Novelty claim allowed in the write-up: "claim-by-claim verdicts from an owner-side verifier, plus an explicit coverage map of what Toolmark could not see." No claim of being first.

## 4. Goals and non-goals

### Goals
- G-1. For every checked task claim, produce exactly one verdict with a reason and evidence reference.
- G-2. Show how much of a session Toolmark could actually observe (Capture Coverage), per Kiro surface.
- G-3. Keep the ledger and verifier out of the agent's reach.
- G-4. Demonstrate the above in a 3-minute video using recorded or synthetic data.
- G-5. Stay within the 780-credit balance (see Budget). Never spend the last 120 on features.

### Non-goals (not built, even if good ideas)
Dashboard. Cross-platform support beyond Kiro. Kiro Crew app. Credit tracking. Full spec linting or drift detection. Automatic fixing of failing work. LLM-based judging. Network services or accounts.

## 5. Users

| Persona | Need |
|---|---|
| P-A: Solo developer using Kiro specs (the owner) | Know which ticked tasks are real before merging |
| P-B: Reviewer or judge | See in one page what was proven and what was not |
