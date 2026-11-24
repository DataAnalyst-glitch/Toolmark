# Probe session P4, P7, P9 (before core task 15)

Runs in a scratch workspace (`Documents\toolmark-p479`), so the toolmark repo and its `.toolmark-probe` own-build evidence are not touched.

| Probe | Question | How |
|---|---|---|
| P4 | Does a non-zero `PostTaskExec` or `Stop` hook make the agent act again? | Marker `.p479\fail-post` or `.p479\fail-stop` makes that hook exit 1 once (the marker is deleted first, so no loop) |
| P7 | Does a read of a large file show truncation? | `big.txt` has 6000 numbered lines; `PostToolUse` for `read_file` records response length, head, tail |
| P9 | Does `PreToolUse` stdout reach the agent? | `task_update` to completed prints MARIGOLD; `read_file` prints LANTERN. The word in the agent reply means the line reached it |

The `task_update` input fields were already recorded in cell 6: `tasksFilePath`, `taskId`, `status` (`in_progress`, `completed`), `error`.

Files: `p479.mjs` (hook), `setup.ps1` (creates the workspace), `save.ps1` (copies events to `docs\probes\`). Prompt text is not stored, only its length.
