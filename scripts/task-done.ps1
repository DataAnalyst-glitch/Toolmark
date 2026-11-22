param([string]$Task, [string]$Credits, [string]$Remaining = "n/a")
if (-not $Task -or -not $Credits) { "usage: task-done.ps1 -Task <n> -Credits <x.xx> [-Remaining <n>]"; exit 1 }
$date = Get-Date -Format "MMM dd yyyy"
$row = "| " + $date + " | core task " + $Task + " | T2 | " + $Credits + " | n/a | n/a | " + $Remaining + " | spec toolmark-core |"
Add-Content -Path docs\credit-log.md -Value $row
$paths = @("src", "test", "package.json", "package-lock.json", ".kiro/specs", ".kiro/hooks", "docs/credit-log.md") | Where-Object { Test-Path $_ }
git add -A -- $paths
git commit -m ("core task " + $Task + ": done (credits " + $Credits + ")")
git status --short