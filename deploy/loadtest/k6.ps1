# Helpers to run loadtest/splitly.js with k6 in Docker (dot-source after scripts/common.ps1).
#
# k6 joins the kind Docker network and calls the Envoy NodePort on the
# control-plane node: the hop behind https://splitly.localhost, minus Docker
# Desktop's port forwarding. It gets a fixed IP far from the node IPs, so a
# stopped and restarted node cannot lose its address to the k6 container.
$K6Image = 'grafana/k6:1.8.3@sha256:2cd9cd09e4119340a122aaf06f30cf3009c19db23b87954909fba0d3eda58e08'
$K6Ip = '172.19.250.10'
$LoadTestDir = Join-Path $RepoRoot 'loadtest'

function Start-K6 {
  param(
    [Parameter(Mandatory)] [string]$Name,
    [ValidateSet('baseline', 'steady', 'ramp')] [string]$LoadProfile = 'steady',
    [int]$Rate = 50,
    [string]$Duration = '4m'
  )
  $resultDir = Join-Path $LoadTestDir "results\$Name"
  New-Item -ItemType Directory -Force -Path $resultDir | Out-Null
  Remove-Item -Force -ErrorAction SilentlyContinue (Join-Path $resultDir 'k6.log'), (Join-Path $resultDir 'summary.json')

  # Go (k6) reads extra trusted roots from SSL_CERT_FILE: the local CA only.
  $ca = Join-Path $LoadTestDir '.local-ca.crt'
  & "$RepoRoot\scripts\export-ca.ps1" -OutFile $ca | Out-Null

  # No double quotes in the format string: Windows PowerShell 5.1 drops them from
  # native command arguments, and the template would no longer parse.
  $networks = (@(Get-NativeOutput docker inspect -f '{{json .NetworkSettings.Networks}}' "$ClusterName-control-plane") -join '')
  $target = if ($networks) { ($networks | ConvertFrom-Json).kind.IPAddress } else { $null }
  if (-not $target) { throw 'Cannot find the control-plane node on the kind network.' }
  $container = "k6-$Name"
  Get-NativeOutput docker rm -f $container | Out-Null

  $runId = (Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss')
  Invoke-Native docker run -d --name $container --network kind --ip $K6Ip `
    -v "${LoadTestDir}:/work" `
    -e SSL_CERT_FILE=/work/.local-ca.crt -e "TARGET=$($target.Trim()):30443" `
    -e "PROFILE=$LoadProfile" -e "RATE=$Rate" -e "DURATION=$Duration" `
    -e "RUN_ID=$runId" -e "RESULT_DIR=/work/results/$Name" `
    $K6Image run --quiet --log-format json --log-output "file=/work/results/$Name/k6.log" /work/splitly.js
  return $container
}

# Waits for the k6 container to exit and returns the summary (summary.json).
function Wait-K6([string]$Container, [string]$Name) {
  $code = (@(Get-NativeOutput docker wait $Container) | Select-Object -First 1)
  $resultDir = Join-Path $LoadTestDir "results\$Name"
  Get-NativeOutput docker logs $Container | Set-Content -Encoding utf8 (Join-Path $resultDir 'k6-stdout.txt')
  Get-NativeOutput docker rm $Container | Out-Null
  # 0: thresholds met, 99: some threshold failed (expected in failure scenarios).
  if ($code -ne '0' -and $code -ne '99') { throw "k6 exited with code $code, see $resultDir" }
  $summaryFile = Join-Path $resultDir 'summary.json'
  if (-not (Test-Path $summaryFile)) { throw "k6 wrote no summary, see $resultDir" }
  Get-Content $summaryFile -Raw | ConvertFrom-Json
}

# Failed and slow requests logged by splitly.js, oldest first.
function Get-K6Events([string]$Name) {
  $log = Join-Path $LoadTestDir "results\$Name\k6.log"
  if (-not (Test-Path $log)) { return @() }
  @(Get-Content $log | ForEach-Object {
      $line = $_ | ConvertFrom-Json
      if ($line.source -eq 'console' -and $line.msg.StartsWith('{')) { $line.msg | ConvertFrom-Json }
    })
}
