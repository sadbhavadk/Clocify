$ErrorActionPreference = 'Stop'

$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$scriptPath = Join-Path $PSScriptRoot 'Start-ClocifyRelay.ps1'
$command = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$scriptPath`""

New-Item -Path $runKey -Force | Out-Null
Set-ItemProperty -Path $runKey -Name 'ClocifyRelay' -Value $command

Write-Host 'Clocify relay will now start automatically when you sign in to Windows.'
