# Checks the Sprint 1 definition of done through the Gateway (see smoke-test.mjs),
# then removes the test user, group and expense. Exit code 1 on failure.
# Needs Node.js 20 or newer (also used by the app repo).
#   powershell -ExecutionPolicy Bypass -File .\scripts\smoke-test.ps1
. "$PSScriptRoot\common.ps1"
Initialize-Tools
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Node.js was not found. Install Node.js 20 or newer.' }

$work = Join-Path $env:TEMP 'splitly-smoke'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$ca = Join-Path $work 'ca.crt'
& "$PSScriptRoot\export-ca.ps1" -OutFile $ca | Out-Null

$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$env:SPLITLY_CA = $ca
$env:SMOKE_STAMP = $stamp
$previous = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
try {
  & node (Join-Path $PSScriptRoot 'smoke-test.mjs')
  $failed = $LASTEXITCODE -ne 0
} finally {
  $ErrorActionPreference = $previous
}

# Remove the test data, whatever the result. The replica set URI finds the
# primary, wherever it runs; mongo-0 may be a secondary.
$cleanup = "const g = db.groups.find({ name: 'Smoke $stamp' }).toArray().map(x => x._id); " +
  "const e = db.expenses.deleteMany({ groupId: { `$in: g.map(String).concat(g) } }).deletedCount; " +
  "const n = db.groups.deleteMany({ _id: { `$in: g } }).deletedCount; " +
  "const u = db.users.deleteMany({ email: 'smoke-$stamp@example.com' }).deletedCount; " +
  "print('users=' + u + ' groups=' + n + ' expenses=' + e)"
$mongoUri = 'mongodb://mongo-0.mongo:27017,mongo-1.mongo:27017,mongo-2.mongo:27017/Splitly?replicaSet=rs0'
# '--' is quoted on purpose: unquoted, PowerShell treats it as its own
# end-of-parameters marker and never passes it on to kubectl.
$removed = Get-NativeOutput kubectl --context $KubeContext -n splitly exec mongo-0 -c mongo '--' mongosh --quiet $mongoUri --eval $cleanup
Write-Host "cleanup removed: $removed"

if ($failed) { exit 1 }
