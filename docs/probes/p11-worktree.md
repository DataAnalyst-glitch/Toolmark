# Probe P11: git worktree on the owner's Windows PC (Nov 30, 2026)

Purpose: FR-21 runs the verifier a second time in a temporary git worktree of the Baseline_SHA. This probe checks that the steps work on Windows before the feature is built.

Run by the owner in the toolmark repository (PowerShell, Windows, Node 24), commands given by the planning assistant:

| Step | Command (paths built from `$env:TEMP`) | Result |
|---|---|---|
| 1 | `git worktree add --detach <TEMP>\tm-p11 HEAD~1` | worktree created at commit 4ea05be (detached) |
| 2 | copy `test\report-demo.test.mjs` from the current tree into the worktree | done |
| 3 | `New-Item -ItemType Junction <worktree>\node_modules -Target <repo>\node_modules` | junction created, no admin rights needed |
| 4 | `node --test test/report-demo.test.mjs` inside the worktree | completed, duration_ms 569.98 (pass and fail counts not captured in the owner's paste) |
| 5 | `cmd /c rmdir <worktree>\node_modules` | first attempt failed: the pasted path broke at `\n` into two lines, so rmdir targeted the worktree folder and refused ("The directory is not empty"); nothing was deleted. Second attempt with the path built by `Join-Path` removed only the junction |
| 6 | `git worktree remove --force <worktree>` | removed; `git worktree list` shows only `main` |
| 7 | `(Get-ChildItem node_modules).Count` in the repo | 3 before and after: the real `node_modules` was not touched |

## What this means for FR-21
- A detached worktree, copied test files and a `node_modules` junction work on Windows without admin rights.
- Order matters: remove the junction first with a non-recursive directory delete (`rmdir` on the link, or `fs.rmSync` with `recursive: false` on the link itself), then remove the worktree. A recursive delete that follows the junction could delete the real `node_modules`; the implementation must never follow the link.
- Build paths in code with `path.join`, never from pasted strings.
- Not tested: the worktree on Linux or macOS (CI covers those), a worktree of a commit with a different `package.json`, and timing on a large repository.
