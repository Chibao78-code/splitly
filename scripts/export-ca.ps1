# Exports the local CA certificate that signed https://splitly.localhost.
# To make browsers trust it, import it once (Windows asks for confirmation):
#   Import-Certificate -FilePath .\splitly-local-ca.crt -CertStoreLocation Cert:\CurrentUser\Root
# To remove it later: certmgr.msc > Trusted Root Certification Authorities > "Splitly Local CA".
param([string]$OutFile = (Join-Path (Get-Location) 'splitly-local-ca.crt'))

. "$PSScriptRoot\common.ps1"
Initialize-Tools

$encoded = Get-NativeOutput kubectl --context $KubeContext -n cert-manager get secret local-ca -o 'jsonpath={.data.ca\.crt}'
if (-not $encoded) { throw 'Secret cert-manager/local-ca not found. Run scripts/up.ps1 first.' }
[IO.File]::WriteAllBytes($OutFile, [Convert]::FromBase64String($encoded))
Write-Host "CA certificate written to $OutFile"
