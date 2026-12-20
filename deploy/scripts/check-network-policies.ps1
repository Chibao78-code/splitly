# Checks that the NetworkPolicies in apps/splitly/base/network-policies.yaml
# allow the paths the app needs and block the others. Each check opens a TCP
# connection from inside a Pod and expects it to connect or to time out.
# Exit code 1 if any check gives the wrong result.
#   powershell -ExecutionPolicy Bypass -File .\scripts\check-network-policies.ps1
. "$PSScriptRoot\common.ps1"
Initialize-Tools
$ns = @('--context', $KubeContext, '-n', 'splitly')

# Node.js one-liner: prints CONNECTED, or TIMEOUT/ERROR. No double quotes:
# Windows PowerShell 5.1 drops them from native command arguments.
function Test-Tcp([string]$FromDeployment, [string]$TargetHost, [int]$Port) {
  $js = "const s=require('net').connect({host:'$TargetHost',port:$Port});s.setTimeout(3000);" +
    "s.on('connect',()=>{console.log('CONNECTED');process.exit(0)});" +
    "s.on('timeout',()=>{console.log('TIMEOUT');process.exit(1)});" +
    "s.on('error',(e)=>{console.log('ERROR '+e.code);process.exit(1)});"
  (@(Get-NativeOutput kubectl @ns exec "deployment/$FromDeployment" '--' node -e $js) -join ' ').Trim()
}

# The web image has no Node.js, so busybox nc does the check. nc exits 1 on a
# timeout, on a refused connection and on an unknown host alike. Only a timeout
# means NetworkPolicy dropped the packets: it takes the full 3s, while the other
# failures return at once. The time measured inside the Pod tells them apart.
function Test-TcpFromWeb([string]$TargetHost, [int]$Port) {
  $sh = "s=`$(date +%s); nc -z -w 3 $TargetHost $Port 2>&1; r=`$?; echo rc=`$r t=`$((`$(date +%s)-s))"
  $out = (@(Get-NativeOutput kubectl @ns exec deployment/web '--' sh -c $sh) -join ' ').Trim()
  if ($out -match '(^| )rc=0 ') { 'CONNECTED' }
  elseif ($out -match '(^| )rc=1 t=([2-9]|\d\d+)$') { 'TIMEOUT' }
  elseif ($out) { "ERROR $out" }
  else { 'ERROR kubectl exec failed' }
}

$checks = @(
  @{ name = 'api -> mongo-0:27017 (database)'; expect = 'allow'; run = { Test-Tcp api 'mongo-0.mongo' 27017 } },
  @{ name = 'api -> Internet 443 (S3, email, VNPay)'; expect = 'allow'; run = { Test-Tcp api 'sts.amazonaws.com' 443 } },
  @{ name = 'api -> web:8080'; expect = 'block'; run = { Test-Tcp api 'web' 8080 } },
  @{ name = 'api -> kubernetes API 10.96.0.1:443'; expect = 'block'; run = { Test-Tcp api '10.96.0.1' 443 } },
  @{ name = 'web -> api:5000'; expect = 'block'; run = { Test-TcpFromWeb 'api' 5000 } },
  @{ name = 'web -> mongo-0:27017'; expect = 'block'; run = { Test-TcpFromWeb 'mongo-0.mongo' 27017 } }
)

$failed = 0
foreach ($check in $checks) {
  $observed = & $check.run
  # A block counts only when the connection timed out, because NetworkPolicy
  # drops the packets. An error or no output (a failed kubectl exec) proves nothing.
  $ok = if ($check.expect -eq 'allow') { $observed -eq 'CONNECTED' } else { $observed -eq 'TIMEOUT' }
  if (-not $ok) { $failed++ }
  '{0}  {1,-42} expected {2,-5} observed {3}' -f $(if ($ok) { 'PASS' } else { 'FAIL' }), $check.name, $check.expect, $observed
}

# A Pod outside the namespace (not an Envoy proxy) must not reach the api.
# The probe Pod comes from a manifest on stdin: `kubectl run --overrides` with
# JSON fails here, because Windows PowerShell 5.1 drops the double quotes.
$image = (Get-NativeOutput kubectl @ns get deployment api -o 'jsonpath={.spec.template.spec.containers[0].image}')
$probe = @"
apiVersion: v1
kind: Pod
metadata:
  name: np-probe
  namespace: default
spec:
  restartPolicy: Never
  terminationGracePeriodSeconds: 1
  automountServiceAccountToken: false
  securityContext:
    runAsNonRoot: true
    runAsUser: 1000
    seccompProfile:
      type: RuntimeDefault
  containers:
    - name: probe
      image: $image
      imagePullPolicy: IfNotPresent
      command: ["sleep", "60"]
      securityContext:
        allowPrivilegeEscalation: false
        capabilities:
          drop: ["ALL"]
"@
Get-NativeOutput kubectl --context $KubeContext -n default delete pod np-probe --ignore-not-found --wait=true | Out-Null
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try { $probe | kubectl --context $KubeContext apply -f - 2>$null | Out-Null } finally { $ErrorActionPreference = $previous }
Get-NativeOutput kubectl --context $KubeContext -n default wait --for=condition=Ready pod/np-probe --timeout 60s | Out-Null
if ($LASTEXITCODE -eq 0) {
  $js = "const s=require('net').connect({host:'api.splitly.svc.cluster.local',port:5000});s.setTimeout(3000);" +
    "s.on('connect',()=>{console.log('CONNECTED');process.exit(0)});s.on('timeout',()=>{console.log('TIMEOUT');process.exit(1)});" +
    "s.on('error',(e)=>{console.log('ERROR '+e.code);process.exit(1)});"
  $observed = (@(Get-NativeOutput kubectl --context $KubeContext -n default exec np-probe '--' node -e $js) -join ' ').Trim()
} else {
  $observed = 'ERROR the probe Pod did not become ready'
}
Get-NativeOutput kubectl --context $KubeContext -n default delete pod np-probe --ignore-not-found --wait=false | Out-Null
$ok = $observed -eq 'TIMEOUT'
if (-not $ok) { $failed++ }
'{0}  {1,-42} expected {2,-5} observed {3}' -f $(if ($ok) { 'PASS' } else { 'FAIL' }), 'Pod in namespace default -> api:5000', 'block', $observed

if ($failed) { Write-Host "$failed check(s) failed"; exit 1 }
Write-Host 'All NetworkPolicy checks passed'
