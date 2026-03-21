$ErrorActionPreference = 'Stop'

$relayScript = Join-Path $PSScriptRoot 'relay-server.js'
$pidPath = Join-Path $PSScriptRoot 'relay.pid'
$nodePath = (Get-Command node -ErrorAction Stop).Source

if (Test-Path $pidPath) {
  $existingPid = (Get-Content $pidPath -ErrorAction SilentlyContinue | Select-Object -First 1).Trim()
  if ($existingPid) {
    $existingProcess = Get-Process -Id $existingPid -ErrorAction SilentlyContinue
    if ($existingProcess -and $existingProcess.ProcessName -eq 'node') {
      Write-Host 'Clocify relay is already running.'
      exit 0
    }
  }

  Remove-Item $pidPath -ErrorAction SilentlyContinue
}

$processInfo = [System.Diagnostics.ProcessStartInfo]::new()
$processInfo.FileName = $nodePath
$processInfo.Arguments = "`"$relayScript`""
$processInfo.WorkingDirectory = $PSScriptRoot
$processInfo.UseShellExecute = $false
$processInfo.CreateNoWindow = $true

$process = [System.Diagnostics.Process]::Start($processInfo)
Start-Sleep -Milliseconds 700
$process.Refresh()

if ($process.HasExited) {
  Write-Host 'Clocify relay did not start. It may already be running or port 8085 is busy.'
  exit 0
}

Set-Content -Path $pidPath -Value $process.Id

Write-Host 'Started Clocify relay.'
