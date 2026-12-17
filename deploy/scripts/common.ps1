# Shared helpers for the scripts in this folder (Windows PowerShell 5.1 compatible).
$ErrorActionPreference = 'Stop'
$ClusterName = 'splitly'
$KubeContext = "kind-$ClusterName"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

function Write-Step([string]$Text) {
  Write-Host ''
  Write-Host "==> $Text" -ForegroundColor Cyan
}

# Puts docker, kind, kubectl and helm on PATH for this session when they are
# installed in their default per-user locations (Docker Desktop, winget).
function Initialize-Tools {
  $dirs = @(
    "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin",
    "$env:ProgramFiles\Docker\Docker\resources\bin",
    "$env:LOCALAPPDATA\Microsoft\WinGet\Links"
  )
  $packages = "$env:LOCALAPPDATA\Microsoft\WinGet\Packages"
  if (Test-Path $packages) {
    $dirs += Get-ChildItem $packages -Directory -Filter 'Kubernetes.kind_*' | ForEach-Object { $_.FullName }
    $dirs += Get-ChildItem $packages -Directory -Filter 'Helm.Helm_*' | ForEach-Object { Join-Path $_.FullName 'windows-amd64' }
  }
  $current = $env:Path -split ';'
  foreach ($dir in $dirs) {
    if ((Test-Path $dir) -and ($current -notcontains $dir)) { $env:Path = "$dir;$env:Path" }
  }
  foreach ($tool in 'docker', 'kind', 'kubectl', 'helm') {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
      throw "$tool was not found. See README.md > Prerequisites."
    }
  }
}

# Runs a native command, prints its output and stops the script when it fails.
# Usage: Invoke-Native kubectl apply -k some/dir
function Invoke-Native {
  $file = $args[0]
  $rest = @($args | Select-Object -Skip 1)
  $previous = $ErrorActionPreference
  # Native tools write progress to stderr; only the exit code decides failure.
  $ErrorActionPreference = 'Continue'
  try {
    & $file @rest 2>&1 | ForEach-Object { Write-Host "  $_" }
  } finally {
    $ErrorActionPreference = $previous
  }
  if ($LASTEXITCODE -ne 0) {
    throw "'$file $($rest -join ' ')' failed with exit code $LASTEXITCODE"
  }
}

# Runs a native command and returns its standard output. Standard error is
# discarded: Windows PowerShell 5.1 would otherwise turn it into a terminating
# error under $ErrorActionPreference = 'Stop'. Check $LASTEXITCODE afterwards.
function Get-NativeOutput {
  $file = $args[0]
  $rest = @($args | Select-Object -Skip 1)
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $file @rest 2>$null
  } finally {
    $ErrorActionPreference = $previous
  }
}

function Invoke-WithRetry([scriptblock]$Action, [int]$Attempts = 10, [int]$DelaySeconds = 6) {
  for ($i = 1; $i -le $Attempts; $i++) {
    try {
      & $Action
      return
    } catch {
      if ($i -eq $Attempts) { throw }
      Write-Host "  attempt $i/$Attempts failed, retrying in ${DelaySeconds}s: $($_.Exception.Message)"
      Start-Sleep -Seconds $DelaySeconds
    }
  }
}
