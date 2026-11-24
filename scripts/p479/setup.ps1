# Creates the scratch workspace for probes P4, P7, P9. Run from the toolmark repo root.
# It never touches the toolmark repo or its .toolmark-probe folder.
param([string]$Target = "$env:USERPROFILE\Documents\toolmark-p479")
$ErrorActionPreference = "Stop"
if (Test-Path $Target) { "Folder already exists: $Target (delete it or pass -Target)"; exit 1 }
$enc = New-Object System.Text.UTF8Encoding($false)
function W($rel, $text) {
  $p = Join-Path $Target $rel
  New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null
  [System.IO.File]::WriteAllText($p, $text, $enc)
}
New-Item -ItemType Directory -Force -Path $Target | Out-Null
Copy-Item scripts\p479\p479.mjs (Join-Path $Target "p479.mjs")

$labels = @("UserPromptSubmit", "PreToolUse", "PostToolUse", "PreTaskExec", "PostTaskExec", "Stop")
$hooks = ($labels | ForEach-Object { '    { "name": "p479 ' + $_ + '", "trigger": "' + $_ + '", "action": { "type": "command", "command": "node p479.mjs ' + $_ + '" }, "timeout": 10 }' }) -join ",`n"
W ".kiro\hooks\p479.json" ("{`n  ""version"": ""v1"",`n  ""hooks"": [`n" + $hooks + "`n  ]`n}`n")
W ".kiro\settings\sandbox.json" "{""enabled"": false}`n"

W ".kiro\specs\p479\requirements.md" "# Requirements`n`n1. A file a.txt exists with the text A.`n2. A file b.txt exists with the text B.`n"
W ".kiro\specs\p479\design.md" "# Design`n`nWrite each file with the file write tool. No other changes.`n"
W ".kiro\specs\p479\tasks.md" "# Tasks`n`n- [ ] 1. Create a.txt with the text A`n  - _Requirements: 1_`n`n- [ ] 2. Create b.txt with the text B`n  - _Requirements: 2_`n"

$lines = 1..6000 | ForEach-Object { "line {0:D4} of 6000 probe text for P7 read truncation" -f $_ }
W "big.txt" (($lines -join "`n") + "`n")

New-Item -ItemType Directory -Force -Path (Join-Path $Target ".p479") | Out-Null
"created $Target"
