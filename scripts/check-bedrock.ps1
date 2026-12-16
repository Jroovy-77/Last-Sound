# Lists WHERE Claude Code may be pointed at Bedrock. Prints names only, never values.
$out = @()
foreach ($scope in 'Process','User','Machine') {
  foreach ($n in [Environment]::GetEnvironmentVariables($scope).Keys) {
    if ($n -match 'BEDROCK|^AWS_|ANTHROPIC|CLAUDE_CODE') { $out += "env[$scope] $n" }
  }
}
$uh = $env:USERPROFILE
$files = @("$uh\.claude\settings.json","$uh\.claude\settings.local.json","$PSScriptRoot\..\.claude\settings.json","$PSScriptRoot\..\.claude\settings.local.json")
foreach ($f in $files) {
  if (Test-Path $f) {
    $out += "file exists: $f"
    foreach ($x in (Select-String -Path $f -Pattern 'BEDROCK|apiKeyHelper|awsAuthRefresh|awsCredentialExport|ANTHROPIC_')) {
      $k = ($x.Line -replace '^\s*"?([A-Za-z0-9_]+)"?.*$','$1')
      $out += "   line $($x.LineNumber): $k"
    }
  } else { $out += "not found: $f" }
}
if (-not $out) { $out = @('nothing found') }
$out | Set-Content -Encoding UTF8 "$PSScriptRoot\bedrock-check.txt"
