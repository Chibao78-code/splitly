# Deletes the local cluster and everything in it, including the MongoDB data.
#   powershell -ExecutionPolicy Bypass -File .\scripts\down.ps1
. "$PSScriptRoot\common.ps1"
Initialize-Tools
Invoke-Native kind delete cluster --name $ClusterName
