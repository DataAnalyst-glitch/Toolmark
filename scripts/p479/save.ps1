# Copies the scratch workspace events into docs\probes and starts a fresh events file. Run from the toolmark repo root.
param([string]$Name, [string]$Target = "$env:USERPROFILE\Documents\toolmark-p479")
if (-not $Name) { "usage: save.ps1 -Name cell7-p479-ide"; exit 1 }
$src = Join-Path $Target ".p479\events.jsonl"
if (-not (Test-Path $src)) { "NO EVENTS FILE: $src (hooks wrote nothing)"; exit 1 }
Copy-Item $src ("docs\probes\" + $Name + ".events.jsonl")
Remove-Item $src
"saved docs\probes\" + $Name + ".events.jsonl (" + (Get-Content ("docs\probes\" + $Name + ".events.jsonl")).Count + " events)"
