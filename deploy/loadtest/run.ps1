# Runs one load test and prints its summary. Results: loadtest/results/<Name>/.
#   powershell -ExecutionPolicy Bypass -File .\loadtest\run.ps1 -Name baseline -LoadProfile baseline
#   powershell -ExecutionPolicy Bypass -File .\loadtest\run.ps1 -Name soak -LoadProfile steady -Rate 50 -Duration 20m
param(
  [Parameter(Mandatory)] [string]$Name,
  [ValidateSet('baseline', 'steady', 'ramp')] [string]$LoadProfile = 'steady',
  [int]$Rate = 50,
  [string]$Duration = '4m'
)
. "$PSScriptRoot\..\scripts\common.ps1"
. "$PSScriptRoot\k6.ps1"
Initialize-Tools

$container = Start-K6 -Name $Name -LoadProfile $LoadProfile -Rate $Rate -Duration $Duration
Write-Host "k6 running in container $container"
$summary = Wait-K6 $container $Name
$summary | ConvertTo-Json -Depth 5
