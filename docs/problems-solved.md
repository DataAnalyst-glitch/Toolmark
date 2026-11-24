# Problems Toolmark addresses, and how strong the evidence is

Checked on Nov 24, 2026 against the Kiro docs (Specs, Hooks and Hook triggers, Local command sandbox, Sub-agents, Built-in agents and the validation sub-agent, Checkpoints, Create powers) and against this project's own probe records in `docs/probes/`. GitHub issue pages could not be read (HTTP 403); issue numbers come from search snippets only. Wording follows the evidence policy: "observed", "documented", "cause not determined"; nothing here is called a bug.

## Strongly supported (lead with these)
| # | Problem | Evidence | Toolmark answer |
|---|---|---|---|
| 1 | A ticked task (`[x]`) is not evidence that the work was checked | Specs docs: tasks are updated as in progress or completed; nothing about verification. Built-in agents docs: the validation sub-agent is not used by the Plan, Spec, Quick Spec and Bug Fix agents. Probe cell 6: the agent said it had not checked the file and ran no tests, yet `task_success` was true and the box was ticked | FR-1 to FR-4: every tick becomes a claim with a verdict from an owner-side verifier |
| 2 | Exit code 0 can hide a blocked action | Probe cells 2 and 5: inside the sandbox a network call printed `net blocked: fetch failed` with Exit Code 0; outside it printed `net ok 200` | Exit codes reported inside an agent session are never used as evidence (Requirement 6.4, 8.17) |
| 3 | No record of what was not checked | Validation sub-agent docs: a pass means the checks it chose found no gap, not that the change is correct | Capture Coverage (FR-6), "coverage N of M", Open items (FR-9); Unknown is not Safe |
| 4 | Task hook payloads and the tick path are not documented | Hook triggers docs give no payload for Pre/Post Task Execution. Probes found `task_success` in PostTaskExec and that ticks are written by the `task_update` tool, with no PostFileSave for `tasks.md` | The collector listens to `task_update` and PostTaskExec; the field guide and hook recorder (FR-19) share the observations |
| 5b | An agent's "I read the output" may cover only part of it | Probe cells 7 and 9 (IDE and CLI): one `read_file` of a 6000-line file returned 30000 characters (line 577); the tool said so and suggested an offset | The owner-side verifier reads the exit code itself; nothing depends on what the agent read |
| 5 | With the sandbox on, the agent may be unable to run the checks it claims | Sandbox docs: DEFAULT_BLOCKED blocks outbound network; COMMON_DEPENDENCIES needs a one-time Windows admin setup. The owner's earlier build: 28 tasks ticked while the sandboxed shell could not run tests; a real run then failed 40 unit and 11 e2e tests. This follows from the owner's opt-in sandbox, by design | `could_not_run` gives UNKNOWN, never PROVEN; the verifier runs outside the agent sandbox (D1) |

## Partly supported
| # | Problem | Evidence | Toolmark answer |
|---|---|---|---|
| 6 | A task says a file was created, but the file is missing | Issue snippets #3901 and #5731 (pages not read). Checkpoints docs say file changes made by bash or MCP tools are not tracked (related, not the same) | T-file evidence (FR-3) |
| 7 | An agent can edit a test so that it passes | A general risk of AI coding; no Kiro-specific record found | Test-change warning (FR-9); fail-before/pass-after (FR-21, stretch) |
| 8 | An agent can edit the records Toolmark relies on | Permissions docs: without a deny rule the agent can write workspace files | Hash-chained ledger (FR-7), guard (FR-8), head hash anchored outside the workspace |

## Not Kiro problems (present as Toolmark features or observations only)
| # | Item | Why it is not a Kiro problem |
|---|---|---|
| 9 | Sub-agent work being invisible | The sub-agents docs list hook triggers as isolated per sub-agent, but the probes observed workspace hooks firing for sub-agent tool calls. This is a documentation ambiguity that the probes resolved, not a demonstrated gap |
| 10 | Verifier setup effort | A Toolmark adoption issue; `toolmark init` (FR-17) addresses it |
| 11 | Unknown share of real ticks in old repositories | An idea without evidence; audit mode (FR-20) would measure it |

## What Toolmark does not solve
PROVEN means the owner's verifier passed on the recorded tree, not that the code is correct. Toolmark does not stop runaway sessions or credit use, does not fix failing work, and does not change Kiro's own behavior. The advisory tick nudge (FR-18) was cut in PRD v1.12: probe P9 showed no sign that `PreToolUse` stdout reaches the agent.
