param(
  [string]$InputBuild = "build/wechatgame",
  [string]$OutputBuild = "build/wechatgame-release",
  [switch]$KeepPng
)
$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..\")).Path
$inputPath = [IO.Path]::GetFullPath((Join-Path $root $InputBuild))
$outputPath = [IO.Path]::GetFullPath((Join-Path $root $OutputBuild))
$buildRoot = [IO.Path]::GetFullPath((Join-Path $root "build"))
if (-not $inputPath.StartsWith($buildRoot, [StringComparison]::OrdinalIgnoreCase) -or -not $outputPath.StartsWith($buildRoot, [StringComparison]::OrdinalIgnoreCase)) { throw "Input/output must stay under build/" }
if (-not (Test-Path (Join-Path $inputPath "game.json"))) { throw "Missing input game.json: $inputPath" }
if (Test-Path $outputPath) { Remove-Item -LiteralPath $outputPath -Recurse -Force }
New-Item -ItemType Directory -Force $outputPath | Out-Null
Get-ChildItem -LiteralPath $inputPath -Force | Copy-Item -Destination $outputPath -Recurse -Force
$native = Join-Path $outputPath "assets\resources\native"
if (Test-Path $native) {
  $compressArgs = @((Join-Path $root "tools\compress-wechat-native.py"), $native)
  if ($KeepPng) { $compressArgs += "--keep-png" }
  & python @compressArgs
  if ($LASTEXITCODE -ne 0) { throw "Asset compression failed" }
}
$gamePath = Join-Path $outputPath "game.json"
$game = Get-Content -LiteralPath $gamePath -Raw | ConvertFrom-Json
$game | Add-Member -NotePropertyName subpackages -NotePropertyValue @(
  [ordered]@{ name = "runtime"; root = "src" },
  [ordered]@{ name = "main-assets"; root = "assets/main" },
  [ordered]@{ name = "internal-assets"; root = "assets/internal" },
  [ordered]@{ name = "game-assets"; root = "assets/resources" }
) -Force
$game | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $gamePath -Encoding UTF8
$gameJsPath = Join-Path $outputPath "game.js"
$gameJs = Get-Content -LiteralPath $gameJsPath -Raw
$loader = @"
function __loadReleaseSubpackages(done) {
    // wx.loadSubpackage() expects the manifest `name`, not the directory `root`.
    var names = ['runtime', 'main-assets', 'internal-assets', 'game-assets'];
    var index = 0;
    function next() {
        if (index >= names.length) { done(); return; }
        var name = names[index++];
        wx.loadSubpackage({ name: name, success: next, fail: function (err) {
            console.error('[ChickenCoop] subpackage load failed:', name, err);
            throw err;
        }});
    }
    next();
}

"@
if ($gameJs -notmatch "__loadReleaseSubpackages") {
  $gameJs = $gameJs.Replace("// NOTE: on WeChat Android end, we can only get the correct screen size at the second tick of game.", $loader + "// NOTE: on WeChat Android end, we can only get the correct screen size at the second tick of game.")
  $gameJs = $gameJs.Replace("} else {`r`n    __initApp();`r`n}", "} else {`r`n    __loadReleaseSubpackages(__initApp);`r`n}")
  $gameJs = $gameJs.Replace("} else {`n    __initApp();`n}", "} else {`n    __loadReleaseSubpackages(__initApp);`n}")
  $gameJs = $gameJs.Replace("GameGlobal.requestAnimationFrame (__initApp);", "GameGlobal.requestAnimationFrame (function () { __loadReleaseSubpackages(__initApp); });")
}
Set-Content -LiteralPath $gameJsPath -Value $gameJs -Encoding UTF8
& node (Join-Path $root "tools\verify-wechat-release.cjs") $outputPath --write-manifest
if ($LASTEXITCODE -ne 0) { throw "Release verification failed" }
Write-Output "Release build ready: $outputPath"


