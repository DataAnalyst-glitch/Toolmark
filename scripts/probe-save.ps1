param([string]$Name)
if (-not $Name) { "usage: probe-save.ps1 -Name <cell-name>"; exit 1 }
if (-not (Test-Path .toolmark-probe\events.jsonl)) { "NO EVENTS FILE"; exit 1 }
New-Item -ItemType Directory -Force -Path docs\probes | Out-Null
Copy-Item .toolmark-probe\events.jsonl ("docs\probes\" + $Name + ".events.jsonl")
& powershell -NoProfile -ExecutionPolicy Bypass -File scripts\probe-read.ps1 | Out-File ("docs\probes\" + $Name + ".summary.txt") -Encoding utf8
Remove-Item -Recurse -Force .toolmark-probe
if (Test-Path probe) { Remove-Item -Recurse -Force probe }
"saved docs\probes\" + $Name + ".*"