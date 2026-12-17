# Creates the local cluster, installs the platform add-ons and deploys Splitly.
# Safe to run again: every step skips or updates what already exists.
# Run from the deploy folder; the app is the repository root, one level up:
#   powershell -ExecutionPolicy Bypass -File .\scripts\up.ps1
param([string]$AppRepo = (Join-Path $PSScriptRoot '..\..'))

. "$PSScriptRoot\common.ps1"
. "$RepoRoot\platform\versions.ps1"
Initialize-Tools

Push-Location $RepoRoot
try {
  Write-Step "Cluster '$ClusterName' (kind)"
  $clusters = @(Get-NativeOutput kind get clusters)
  if ($clusters -contains $ClusterName) {
    Write-Host '  already exists'
  } else {
    Invoke-Native kind create cluster --config cluster/kind-config.yaml --wait 120s
  }

  Write-Step 'metrics-server'
  Invoke-Native kubectl --context $KubeContext apply -k platform/metrics-server

  Write-Step 'PriorityClasses'
  # Before the edge and the apps: Pods that name a missing PriorityClass are rejected.
  Invoke-Native kubectl --context $KubeContext apply -k platform/scheduling

  Write-Step "Envoy Gateway $EnvoyGatewayVersion"
  Invoke-Native helm upgrade --install eg oci://docker.io/envoyproxy/gateway-helm `
    --version $EnvoyGatewayVersion --namespace envoy-gateway-system --create-namespace `
    --kube-context $KubeContext --wait --timeout 5m

  Write-Step "cert-manager $CertManagerVersion"
  Invoke-Native helm upgrade --install cert-manager oci://quay.io/jetstack/charts/cert-manager `
    --version $CertManagerVersion --namespace cert-manager --create-namespace `
    --set crds.enabled=true --kube-context $KubeContext --wait --timeout 5m

  Write-Step 'Gateway, HTTP->HTTPS redirect and TLS'
  # The cert-manager webhook can need a few more seconds after the chart reports ready.
  Invoke-WithRetry { Invoke-Native kubectl --context $KubeContext apply -k platform/edge }

  Write-Step 'Images'
  & "$PSScriptRoot\build-images.ps1" -AppRepo $AppRepo

  Write-Step 'Secrets'
  $secrets = Join-Path $RepoRoot 'apps\splitly\overlays\local\secrets.env'
  if (Test-Path $secrets) {
    Write-Host '  using the existing secrets.env'
  } else {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $template = [IO.File]::ReadAllText((Join-Path $RepoRoot 'apps\splitly\overlays\local\secrets.env.example'))
    $content = [regex]::Replace($template, '(?m)^JWT_SECRET=[^\r\n]*', ('JWT_SECRET=' + [Convert]::ToBase64String($bytes)))
    [IO.File]::WriteAllText($secrets, $content, (New-Object Text.UTF8Encoding($false)))
    Write-Host '  created secrets.env with a random JWT_SECRET (gitignored)'
  }

  Write-Step 'Splitly'
  # A Job's Pod template cannot change after creation. The init Job is
  # idempotent, so recreate it on every run instead of failing on apply.
  Invoke-Native kubectl --context $KubeContext -n splitly delete job mongo-rs-init --ignore-not-found
  Invoke-Native kubectl --context $KubeContext apply -k apps/splitly/overlays/local
  # The Job finishes once all 3 members joined the replica set and copied the data.
  Invoke-Native kubectl --context $KubeContext -n splitly wait --for=condition=complete job/mongo-rs-init --timeout 10m
  Invoke-Native kubectl --context $KubeContext -n splitly rollout status statefulset/mongo --timeout 5m
  Invoke-Native kubectl --context $KubeContext -n splitly rollout status deployment/api --timeout 5m
  Invoke-Native kubectl --context $KubeContext -n splitly rollout status deployment/web --timeout 3m

  Write-Step 'Ready: https://splitly.localhost'
  Write-Host '  Verify: powershell -ExecutionPolicy Bypass -File .\scripts\smoke-test.ps1'
} finally {
  Pop-Location
}
