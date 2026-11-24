# Pull merged pull requests, then push local commits. Run from the toolmark repo root.
# Handles the read-only PRD and stops with a clear message on any git error.
if (-not (Test-Path docs\PRD.md)) { "Run this from C:\Users\ADMIN\Documents\toolmark (docs\PRD.md not found here)"; exit 1 }
attrib -r docs\PRD.md
git pull --no-rebase --no-edit
$pullCode = $LASTEXITCODE
attrib +r docs\PRD.md
if ($pullCode -ne 0) { "STOP: git pull failed (exit $pullCode). Send this output to the assistant; do not run other git commands."; git status --short; exit 1 }
git push
if ($LASTEXITCODE -ne 0) { "STOP: git push failed. Send this output to the assistant."; exit 1 }
"OK: pulled and pushed. Latest commit:"
git log --oneline -1
