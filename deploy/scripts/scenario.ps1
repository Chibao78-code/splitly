# Runs one operational scenario under load and records the evidence.
#   1. k6 sends -Rate requests/s through the Gateway (loadtest/splitly.js).
#   2. After a warm-up, the scenario's action runs (drain a node, kill a Pod...).
#   3. A sampler records ready Pods, HPA replicas and Ready nodes every 3s.
#   4. Afterwards: smoke test, cleanup of the k6 users, and a result with the
#      failed requests, the failure window and the latency.
# Results: loadtest/results/<scenario>[-<tag>]/ (result.json, timeline.log, samples.csv, ...)
#   powershell -ExecutionPolicy Bypass -File .\scripts\scenario.ps1 -Scenario node-drain
param(
  [Parameter(Mandatory)]
  [ValidateSet('deploy', 'config-change', 'bad-release', 'pod-kill', 'node-drain', 'node-loss', 'zone-loss', 'oom', 'db-down', 'hpa-ramp')]
  [string]$Scenario,
  [string]$Tag = '',
  [int]$Rate = 50,
  [string]$Duration = '5m',
  [int]$WarmupSeconds = 45
)
. "$PSScriptRoot\common.ps1"
. "$RepoRoot\loadtest\k6.ps1"
Initialize-Tools

$name = if ($Tag) { "$Scenario-$Tag" } else { $Scenario }
$dir = Join-Path $LoadTestDir "results\$name"
if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$ns = @('--context', $KubeContext, '-n', 'splitly')
$RsUri = 'mongodb://mongo-0.mongo:27017,mongo-1.mongo:27017,mongo-2.mongo:27017/Splitly?replicaSet=rs0'

function Note([string]$Text) {
  $line = '{0}  {1}' -f (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ'), $Text
  Write-Host "  $line"
  Add-Content -Path (Join-Path $dir 'timeline.log') -Value $line
}

function Get-Json { (@(Get-NativeOutput @args) -join "`n") | ConvertFrom-Json }

function Get-SplitlyPods { @((Get-Json kubectl @ns get pods -o json --request-timeout=10s).items) }

function Get-MongoPrimary {
  # Ask each member directly (works on secondaries and during an election).
  foreach ($i in 0..2) {
    $out = Get-NativeOutput kubectl @ns exec "mongo-$i" -c mongo --request-timeout=15s '--' mongosh --quiet --eval 'db.hello().primary'
    $line = (@($out) | Select-Object -Last 1)
    if ($LASTEXITCODE -eq 0 -and $line -match '^mongo-\d') { return $line.Split('.')[0] }
  }
  return $null
}

# Runs another PowerShell script; its stderr must not stop this one.
function Invoke-Script([string]$Path) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $output = & powershell -NoProfile -ExecutionPolicy Bypass -File $Path 2>&1 | Out-String
    return @{ ok = ($LASTEXITCODE -eq 0); output = $output }
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Get-NodeOf([string]$Pod) {
  (@(Get-NativeOutput kubectl @ns get pod $Pod -o 'jsonpath={.spec.nodeName}') -join '').Trim()
}

function Wait-Healthy([int]$TimeoutSeconds = 300) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    $nodes = @((Get-Json kubectl --context $KubeContext get nodes -o json).items)
    $nodesReady = @($nodes | Where-Object { ($_.status.conditions | Where-Object type -eq 'Ready').status -eq 'True' }).Count
    $pods = Get-SplitlyPods
    $ready = { param($app) @($pods | Where-Object { $_.metadata.labels.'app.kubernetes.io/name' -eq $app -and -not $_.metadata.deletionTimestamp -and (($_.status.conditions | Where-Object type -eq 'Ready').status -eq 'True') }).Count }
    $api = Get-Json kubectl @ns get deployment api -o json
    if ($nodesReady -eq $nodes.Count -and (& $ready 'mongo') -eq 3 -and (& $ready 'web') -ge 2 -and
        (& $ready 'api') -ge $api.spec.replicas -and $api.status.updatedReplicas -eq $api.spec.replicas) { return }
    Start-Sleep -Seconds 5
  }
  throw "The cluster did not become healthy within $TimeoutSeconds s"
}

# --- before -------------------------------------------------------------------
Write-Step "Scenario $name"
Wait-Healthy
$startedAt = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
Get-NativeOutput kubectl --context $KubeContext get nodes -L topology.kubernetes.io/zone | Set-Content (Join-Path $dir 'nodes-before.txt')
Get-NativeOutput kubectl @ns get pods -o wide | Set-Content (Join-Path $dir 'pods-before.txt')
$primaryBefore = Get-MongoPrimary
Note "start: MongoDB primary is $primaryBefore on $(Get-NodeOf $primaryBefore)"

$sampler = Start-Job -ArgumentList $env:Path, $KubeContext, (Join-Path $dir 'samples.csv') -ScriptBlock {
  param($path, $ctx, $file)
  $env:Path = $path
  $ErrorActionPreference = 'Continue'
  'time,api_ready,api_pods,web_ready,mongo_ready,hpa_desired,hpa_cpu_percent,nodes_ready' | Set-Content $file
  while ($true) {
    $t = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
    try {
      $pods = @(((kubectl --context $ctx -n splitly get pods -o json --request-timeout=5s 2>$null) -join "`n" | ConvertFrom-Json).items)
      $count = {
        param($app, [bool]$readyOnly)
        @($pods | Where-Object {
            $_.metadata.labels.'app.kubernetes.io/name' -eq $app -and -not $_.metadata.deletionTimestamp -and
            (-not $readyOnly -or (($_.status.conditions | Where-Object type -eq 'Ready').status -eq 'True'))
          }).Count
      }
      $hpa = (kubectl --context $ctx -n splitly get hpa api -o json --request-timeout=5s 2>$null) -join "`n" | ConvertFrom-Json
      $cpu = @($hpa.status.currentMetrics | ForEach-Object { $_.resource.current.averageUtilization }) | Select-Object -First 1
      $nodes = @(((kubectl --context $ctx get nodes -o json --request-timeout=5s 2>$null) -join "`n" | ConvertFrom-Json).items)
      $nodesReady = @($nodes | Where-Object { ($_.status.conditions | Where-Object type -eq 'Ready').status -eq 'True' }).Count
      "$t,$(& $count 'api' $true),$(& $count 'api' $false),$(& $count 'web' $true),$(& $count 'mongo' $true),$($hpa.status.desiredReplicas),$cpu,$nodesReady" | Add-Content $file
    } catch {
      "$t,,,,,,," | Add-Content $file
    }
    Start-Sleep -Seconds 3
  }
}

$k6Profile = if ($Scenario -eq 'hpa-ramp') { 'ramp' } else { 'steady' }
$container = Start-K6 -Name $name -LoadProfile $k6Profile -Rate $Rate -Duration $Duration
Note "k6 started ($k6Profile, $Rate requests/s, $Duration)"
Start-Sleep -Seconds $WarmupSeconds

# --- action -------------------------------------------------------------------
switch ($Scenario) {
  'deploy' {
    Note 'action: kubectl rollout restart deployment/api deployment/web'
    Invoke-Native kubectl @ns rollout restart deployment/api deployment/web
    Invoke-Native kubectl @ns rollout status deployment/api --timeout 5m
    Invoke-Native kubectl @ns rollout status deployment/web --timeout 5m
    Note 'api and web rolled out'
  }
  'config-change' {
    # An overlay on top of overlays/local that adds one key to api-config.
    # Kustomize gives the ConfigMap a new name (content hash), so the api
    # Deployment changes and rolls out. Then back to overlays/local.
    $overlay = Join-Path $RepoRoot 'apps\splitly\overlays\scenario-config'
    New-Item -ItemType Directory -Force -Path $overlay | Out-Null
    $marker = (Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss')
    $kustomization = "apiVersion: kustomize.config.k8s.io/v1beta1`nkind: Kustomization`nresources:`n  - ../local`n" +
      "configMapGenerator:`n  - name: api-config`n    behavior: merge`n    literals:`n      - SCENARIO_CONFIG_MARKER=$marker`n"
    [IO.File]::WriteAllText((Join-Path $overlay 'kustomization.yaml'), $kustomization, (New-Object Text.UTF8Encoding($false)))
    try {
      Note "action: apply a config change (SCENARIO_CONFIG_MARKER=$marker in api-config)"
      Invoke-Native kubectl --context $KubeContext apply -k $overlay
      Invoke-Native kubectl @ns rollout status deployment/api --timeout 5m
      $seen = (@(Get-NativeOutput kubectl @ns exec deployment/api '--' printenv SCENARIO_CONFIG_MARKER) -join '').Trim()
      Note "rolled out; a new api Pod sees SCENARIO_CONFIG_MARKER=$seen"
      Start-Sleep -Seconds 30
      Note 'action: revert the config (apply overlays/local)'
      Invoke-Native kubectl --context $KubeContext apply -k (Join-Path $RepoRoot 'apps\splitly\overlays\local')
      Invoke-Native kubectl @ns rollout status deployment/api --timeout 5m
      Note 'reverted and rolled out'
    } finally {
      Remove-Item -Recurse -Force $overlay
    }
  }
  'bad-release' {
    Note 'action: release an api version that never becomes ready (MONGODB_URI points to a missing host)'
    Invoke-Native kubectl @ns set env deployment/api 'MONGODB_URI=mongodb://mongo-missing.splitly.svc.cluster.local:27017/?replicaSet=rs0'
    Start-Sleep -Seconds 75
    Get-NativeOutput kubectl @ns get rs -l app.kubernetes.io/name=api -o wide | Set-Content (Join-Path $dir 'replicasets-during.txt')
    Get-NativeOutput kubectl @ns get pods -l app.kubernetes.io/name=api -o wide | Set-Content (Join-Path $dir 'pods-during.txt')
    $state = Get-Json kubectl @ns get deployment api -o json
    Note "rollout stuck: $($state.status.updatedReplicas) new Pod(s), $($state.status.availableReplicas) available, $($state.status.unavailableReplicas) unavailable"
    Note 'action: kubectl rollout undo deployment/api'
    Invoke-Native kubectl @ns rollout undo deployment/api
    Invoke-Native kubectl @ns rollout status deployment/api --timeout 5m
    Note 'rollback finished'
  }
  'pod-kill' {
    $api = @(Get-SplitlyPods | Where-Object { $_.metadata.labels.'app.kubernetes.io/name' -eq 'api' -and -not $_.metadata.deletionTimestamp })
    $victim = $api[0].metadata.name
    Note "action: kubectl delete pod $victim (graceful: preStop, SIGTERM, drain)"
    Invoke-Native kubectl @ns delete pod $victim --wait=false
    Start-Sleep -Seconds 40

    $crash = $api[1].metadata.name
    $node = Get-NodeOf $crash
    $cid = ((Get-Json kubectl @ns get pod $crash -o json).status.containerStatuses | Where-Object name -eq 'api').containerID -replace '^containerd://', ''
    $procId = (@(Get-NativeOutput docker exec $node crictl inspect --output go-template --template '{{.info.pid}}' $cid) -join '').Trim()
    Note "action: kill -9 the api process of $crash on $node (crash, no graceful shutdown)"
    Invoke-Native docker exec $node kill -9 $procId
    Start-Sleep -Seconds 40

    $primary = Get-MongoPrimary
    Note "action: kubectl delete pod $primary (the MongoDB primary)"
    Invoke-Native kubectl @ns delete pod $primary --wait=false
    Start-Sleep -Seconds 20
    Note "new MongoDB primary: $(Get-MongoPrimary)"
  }
  'node-drain' {
    $node = Get-NodeOf $primaryBefore
    Note "action: kubectl drain $node (holds the MongoDB primary)"
    Invoke-Native kubectl --context $KubeContext drain $node --ignore-daemonsets --delete-emptydir-data --timeout 5m
    Note "drained $node; new MongoDB primary: $(Get-MongoPrimary)"
    Start-Sleep -Seconds 30
    Note "action: kubectl uncordon $node"
    Invoke-Native kubectl --context $KubeContext uncordon $node
  }
  { $_ -in 'node-loss', 'zone-loss' } {
    $primaryNode = Get-NodeOf $primaryBefore
    if ($Scenario -eq 'zone-loss') {
      $node = $primaryNode
    } else {
      $node = @(Get-Json kubectl --context $KubeContext get nodes -o json).items |
        Where-Object { $_.metadata.labels.'node-role.kubernetes.io/control-plane' -eq $null -and $_.metadata.name -ne $primaryNode } |
        Select-Object -First 1 | ForEach-Object { $_.metadata.name }
    }
    $zone = (Get-Json kubectl --context $KubeContext get node $node -o json).metadata.labels.'topology.kubernetes.io/zone'
    Note "action: docker kill $node ($zone): the node stops at once, like a power failure"
    Invoke-Native docker kill $node
    Start-Sleep -Seconds 120
    Note "action: docker start $node"
    Invoke-Native docker start $node
    Invoke-Native kubectl --context $KubeContext wait --for=condition=Ready "node/$node" --timeout 5m
    Note "$node Ready again"
  }
  'oom' {
    $victim = @(Get-SplitlyPods | Where-Object { $_.metadata.labels.'app.kubernetes.io/name' -eq 'api' -and -not $_.metadata.deletionTimestamp })[0].metadata.name
    Note "action: allocate memory inside $victim until it passes the 256Mi limit"
    $hog = Start-Job -ArgumentList $env:Path, $KubeContext, $victim -ScriptBlock {
      param($path, $ctx, $pod)
      $env:Path = $path
      kubectl --context $ctx -n splitly exec $pod -c api -- node -e "const a=[];setInterval(()=>a.push(Buffer.alloc(16*1024*1024,1)),100)" 2>&1
    }
    Wait-Job $hog -Timeout 90 | Out-Null
    Receive-Job $hog -ErrorAction SilentlyContinue | Out-String | Set-Content (Join-Path $dir 'oom-exec.txt')
    Remove-Job $hog -Force
    $last = ((Get-Json kubectl @ns get pod $victim -o json).status.containerStatuses | Where-Object name -eq 'api')
    Note "container restarts=$($last.restartCount), last termination reason=$($last.lastState.terminated.reason), exit code=$($last.lastState.terminated.exitCode)"
  }
  'db-down' {
    Note 'action: kubectl scale statefulset/mongo --replicas=0 (all MongoDB members stop)'
    Invoke-Native kubectl @ns scale statefulset/mongo --replicas=0
    Invoke-Native kubectl @ns wait --for=delete pod -l app.kubernetes.io/name=mongo --timeout 2m
    Note 'all MongoDB members are gone'
    Start-Sleep -Seconds 60
    Note 'action: kubectl scale statefulset/mongo --replicas=3'
    Invoke-Native kubectl @ns scale statefulset/mongo --replicas=3
    Invoke-Native kubectl @ns rollout status statefulset/mongo --timeout 5m
    Note 'MongoDB back: 3 members ready'
  }
  'hpa-ramp' {
    Note 'action: none; k6 ramps 10 -> 50 -> 250 -> 20 requests/s and the HPA reacts'
  }
}

# --- after --------------------------------------------------------------------
$summary = Wait-K6 $container $name
Note 'k6 finished'
if ($Scenario -eq 'hpa-ramp') {
  # Keep sampling until the HPA is back at its minimum (scale-down waits 5 minutes).
  $deadline = (Get-Date).AddMinutes(15)
  while ((Get-Date) -lt $deadline -and (Get-Json kubectl @ns get hpa api -o json).status.currentReplicas -gt 3) { Start-Sleep -Seconds 15 }
  Note "HPA replicas back to $((Get-Json kubectl @ns get hpa api -o json).status.currentReplicas)"
}
Wait-Healthy 600
Note 'cluster healthy again: all nodes Ready, 3 mongo, web and api Pods Ready'
Stop-Job $sampler; Remove-Job $sampler -Force

$primaryAfter = Get-MongoPrimary
Note "end: MongoDB primary is $primaryAfter"
Get-NativeOutput kubectl @ns get pods -o wide | Set-Content (Join-Path $dir 'pods-after.txt')
Get-NativeOutput kubectl @ns get events --sort-by=.lastTimestamp | Set-Content (Join-Path $dir 'events.txt')
# Elections seen during the run. Only the member that changes its own state logs
# id 21358 ("Replica set state transition"); the others log "Member is in new state".
$elections = foreach ($i in 0..2) {
  Get-NativeOutput kubectl @ns logs "mongo-$i" -c mongo --since-time=$startedAt | Where-Object { $_ -match '"id":21358,' -and $_ -match '"newState":"PRIMARY"' } |
    ForEach-Object { $j = $_ | ConvertFrom-Json; "mongo-$i became PRIMARY at $($j.t.'$date')" }
}
@($elections) | Set-Content (Join-Path $dir 'elections.txt')

$smoke = Invoke-Script (Join-Path $PSScriptRoot 'smoke-test.ps1')
$smokeOk = $smoke.ok
$smoke.output | Set-Content (Join-Path $dir 'smoke-after.txt')
Note "smoke test after the scenario: $(if ($smokeOk) { 'PASS' } else { 'FAIL' })"

# Remove the users and groups that k6 created (emails k6-*, groups "k6 *").
$cleanup = "const u = db.users.find({ email: /^k6-/ }, { _id: 1 }).toArray().map(x => x._id); " +
  "const g = db.groups.deleteMany({ name: /^k6 / }).deletedCount; " +
  "const n = db.users.deleteMany({ _id: { `$in: u } }).deletedCount; print('users=' + n + ' groups=' + g)"
Note "cleanup: $(Get-NativeOutput kubectl @ns exec mongo-0 -c mongo '--' mongosh --quiet $RsUri --eval $cleanup)"

# --- result -------------------------------------------------------------------
$events = @(Get-K6Events $name)
$failures = @($events | Where-Object { $_.status -lt 200 -or $_.status -ge 400 })
$slow = @($events | Where-Object { $_.slow_ms })
$actionLine = Get-Content (Join-Path $dir 'timeline.log') | Where-Object { $_ -match '  action: ' } | Select-Object -First 1
$actionAt = if ($actionLine) { [datetime]::Parse($actionLine.Substring(0, 24)).ToUniversalTime() } else { $null }
function Offset($t) { if ($actionAt) { [math]::Round(([datetime]::Parse($t).ToUniversalTime() - $actionAt).TotalSeconds, 1) } else { $null } }

$result = [ordered]@{
  scenario          = $name
  rate_per_second   = $Rate
  action_at         = if ($actionAt) { $actionAt.ToString('o') } else { $null }
  requests          = $summary.requests
  failed            = $summary.failed
  failed_percent    = if ($summary.requests) { [math]::Round(100 * $summary.failed / $summary.requests, 3) } else { $null }
  dropped           = $summary.dropped_iterations
  latency_ms        = $summary.latency_ms
  first_failure_s   = if ($failures.Count) { Offset $failures[0].t } else { $null }
  last_failure_s    = if ($failures.Count) { Offset $failures[-1].t } else { $null }
  failures_by_cause = @($failures | Group-Object { "$($_.status) $($_.error)".Trim() } | Sort-Object Count -Descending |
      ForEach-Object { [ordered]@{ cause = $_.Name; count = $_.Count } })
  failures_by_route = @($failures | Group-Object name | Sort-Object Count -Descending |
      ForEach-Object { [ordered]@{ route = $_.Name; count = $_.Count } })
  slow_over_1s      = $slow.Count
  slow_window_s     = if ($slow.Count) { "$(Offset $slow[0].t) .. $(Offset $slow[-1].t)" } else { $null }
  mongo_primary     = "$primaryBefore -> $primaryAfter"
  smoke_after       = if ($smokeOk) { 'PASS' } else { 'FAIL' }
}
$result | ConvertTo-Json -Depth 5 | Set-Content (Join-Path $dir 'result.json')
Write-Step "Result: $name"
$result | ConvertTo-Json -Depth 5
