# Builds the api and web images from the app repo, loads them into the kind
# cluster and points the local overlay at the new tag (the app commit SHA).
#   powershell -ExecutionPolicy Bypass -File .\scripts\build-images.ps1 [-AppRepo ..\splitly]
param([string]$AppRepo = (Join-Path $PSScriptRoot '..\..\splitly'))

. "$PSScriptRoot\common.ps1"
Initialize-Tools

$AppRepo = (Resolve-Path $AppRepo).Path
$tag = (@(Get-NativeOutput git -C $AppRepo rev-parse --short=7 HEAD) | Select-Object -First 1)
if ($LASTEXITCODE -ne 0 -or -not $tag) { throw "Cannot read the current commit of $AppRepo" }
$tag = $tag.Trim()
if (Get-NativeOutput git -C $AppRepo status --porcelain --untracked-files=no) {
  Write-Warning "The app repo has uncommitted changes, so images tagged $tag will not match that commit."
}
Write-Host "  app repo: $AppRepo (commit $tag)"

Write-Host "  building splitly-api:$tag"
Invoke-Native docker build --quiet --tag "splitly-api:$tag" (Join-Path $AppRepo 'be')
Write-Host "  building splitly-web:$tag"
Invoke-Native docker build --quiet --tag "splitly-web:$tag" $AppRepo
Invoke-Native kind load docker-image "splitly-api:$tag" "splitly-web:$tag" --name $ClusterName

$file = Join-Path $RepoRoot 'apps\splitly\overlays\local\kustomization.yaml'
$yaml = [IO.File]::ReadAllText($file)
$pattern = '(?m)(-\s+name:\s+splitly-(?:api|web)[ \t]*\r?\n\s+newTag:[ \t]+)[^\s]+'
$updated = [regex]::Replace($yaml, $pattern, ('${1}' + $tag))
if ($updated -ne $yaml) {
  [IO.File]::WriteAllText($file, $updated, (New-Object Text.UTF8Encoding($false)))
  Write-Host "  overlay now deploys tag $tag (commit this change)"
}
