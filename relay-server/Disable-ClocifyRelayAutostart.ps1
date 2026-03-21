$ErrorActionPreference = 'Stop'

$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'

if (Get-ItemProperty -Path $runKey -Name 'ClocifyRelay' -ErrorAction SilentlyContinue) {
  Remove-ItemProperty -Path $runKey -Name 'ClocifyRelay'
  Write-Host 'Clocify relay autostart has been disabled.'
} else {
  Write-Host 'Clocify relay autostart was not enabled.'
}
