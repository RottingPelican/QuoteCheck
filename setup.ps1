# Optional. Run from a new checkout. No credentials or system installs.
param([switch]$Download,[string]$LocalAssets='')
if (!$Download -and !$LocalAssets) {
 Write-Output 'Model 1,768,720,512 bytes + Harness archive and Windows runtime 27,650,799 bytes (1.673 GiB in all).'
 Write-Output 'No files downloaded. For explicit opt-in: ./setup.ps1 -Download. Point -LocalAssets at previously verified files to reuse all three.'
 return
}
$ErrorActionPreference='Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Test-Path -LiteralPath runtime) {throw 'runtime/ already exists. Reuse the installed files.'}
New-Item -ItemType Directory -Path runtime,runtime/win,runtime/tmp | Out-Null
function Get-SparkFile([string]$Url,[string]$Name,[string]$Hash) {
    $file = Join-Path (Get-Location) "runtime/$Name"
    if ($LocalAssets) {
        Copy-Item -LiteralPath (Join-Path $LocalAssets $Name) -Destination $file
    } else {
    curl.exe -q -fsSL --proto '=https' --connect-timeout 20 --speed-time 60 --speed-limit 1024 --retry 2 -o $file $Url
    if ($LASTEXITCODE -ne 0) {throw "Download failed: $Name"}
    }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $Hash) {throw "Download or SHA256 mismatch: $Name"}
}
$rev = '241b2d51e9c5c8c6a12287e90ab6e1eddf0f18a6'
Get-SparkFile "https://codeload.github.com/XHToken/spark-ace-harness/zip/$rev" 'harness.zip' 'ddd67f3efaed03ce55b81c9d9ebc81d057d1dfcc5baeb823dd86996bed6413fc'
tar.exe -xf runtime/harness.zip -C runtime
if ($LASTEXITCODE -ne 0) {throw 'Harness extraction failed'}
Rename-Item -LiteralPath "runtime/spark-ace-harness-$rev" -NewName harness
Get-SparkFile 'https://github.com/XHToken/spark-ace-harness/releases/download/runtime-v1/sparkaceharness-runtime-win32-x64.zip' 'win.zip' 'ffee0456cdedf496a567ec07362069dc31032588b11d207207915b26d38159cf'
tar.exe -xf runtime/win.zip -C runtime/win
if ($LASTEXITCODE -ne 0) {throw 'Runtime extraction failed'}
Get-SparkFile 'https://huggingface.co/XHToken/Spark-X2.6-1.7B-GGUF/resolve/547ea7e236a6021ff027eab8e393f1bc38b6de81/Spark-X2.6-1.7B-Q4_K_M.gguf' 'Spark-X2.6-1.7B-Q4_K_M.gguf' '7abd9859c10924be3c583945456fa9b25d0569484876105a7b7376f7938fffb7'

