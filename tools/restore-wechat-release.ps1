param([string]$ReleaseBuild = "build/wechatgame-release")
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\")).Path
$releasePath = [IO.Path]::GetFullPath((Join-Path $root $ReleaseBuild))
$buildRoot = [IO.Path]::GetFullPath((Join-Path $root "build"))
if (-not $releasePath.StartsWith($buildRoot, [StringComparison]::OrdinalIgnoreCase)) { throw "Release path must stay under build/" }
if (Test-Path (Join-Path $releasePath "game.json")) { Remove-Item -LiteralPath $releasePath -Recurse -Force }
$manifest = Join-Path $root "build\wechatgame-release.manifest.json"
if (Test-Path $manifest) { Remove-Item -LiteralPath $manifest -Force }
Write-Output "Release staging removed; original build/wechatgame was not touched."
