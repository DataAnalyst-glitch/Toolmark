param([string]$Task, [string]$Credits, [string]$Remaining = "n/a", [string]$Spec = "toolmark-core")
if (-not $Task -or -not $Credits) { "usage: task-done.ps1 -Task <n> -Credits <x.xx> [-Remaining <n>] [-Spec <name>] (default Spec: toolmark-core)"; exit 1 }
if ($Credits -notmatch '^\d+(\.\d+)?$') { "Credits must be the number Kiro showed, for example 3.25 (got: " + $Credits + ")"; exit 1 }
$date = Get-Date -Format "MMM dd yyyy"
$row = "| " + $date + " | " + $Spec + " task " + $Task + " | T2 | " + $Credits + " | n/a | n/a | " + $Remaining + " | spec " + $Spec + " |"
Add-Content -Path docs\credit-log.md -Value $row
$paths = @(
  "src", "test", "package.json", "package-lock.json",
  ".kiro/specs", ".kiro/hooks", ".kiro/steering",
  "docs/credit-log.md", "docs/demo",
  ".github", ".gitattributes", "README.md", "scripts"
) | Where-Object { Test-Path $_ }
git add -A -- $paths
git commit -m ($Spec + " task " + $Task + ": done (credits " + $Credits + ")")
git status --short
