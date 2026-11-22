if (-not (Test-Path .toolmark-probe\events.jsonl)) { "NO EVENTS FILE: hooks wrote nothing (or no prompt was sent)"; exit }
$ev = Get-Content .toolmark-probe\events.jsonl | ForEach-Object { $_ | ConvertFrom-Json }
"--- events per hook ---"
$ev | Group-Object label | Select-Object Name, Count | Format-Table -AutoSize | Out-String
"--- fields per hook (first event) ---"
$ev | Select-Object -ExpandProperty label -Unique | ForEach-Object { $l = $_; "{0}: {1}" -f $l, (($ev | Where-Object { $_.label -eq $l } | Select-Object -First 1).keys -join ',') }
"--- timeline (time, hook, tool, session) ---"
$ev | ForEach-Object { $sid = [string]$_.data.session_id; if ($sid.Length -gt 8) { $sid = $sid.Substring(0,8) }; "{0} {1} {2} {3}" -f $_.ts.Substring(11,8), $_.label, $_.data.tool_name, $sid }
"--- shell commands and responses ---"
$ev | Where-Object { $_.label -eq 'PostToolUse' -and $_.data.tool_name -like '*shell*' -or $_.data.tool_name -eq 'execute_pwsh' -and $_.label -eq 'PostToolUse' } | ForEach-Object {
  $cmd = ($_.data.tool_input | ConvertTo-Json -Compress -Depth 5)
  $resp = ($_.data.tool_response | ConvertTo-Json -Compress -Depth 5)
  "{0} CMD:  {1}" -f $_.ts.Substring(11,8), $cmd.Substring(0, [Math]::Min(300, $cmd.Length))
  "         RESP: {0}" -f $resp.Substring(0, [Math]::Min(500, $resp.Length))
}
"--- env names seen inside hooks ---"
$ev | ForEach-Object { $_.env_names } | Sort-Object -Unique