# WebMacro updater: downloads the latest extension/ folder from GitHub and mirrors it
# into <install dir>\extension. Chrome reloads the extension by itself within ~1 minute.
# Exit codes: 0 = already up to date, 10 = updated, 1 = error
param([switch]$Force)
$ErrorActionPreference = 'Stop'
$Repo = 'superdrummer111-droid/web-macro'
$Branch = 'main'
$Dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Ext = Join-Path $Dir 'extension'
$Log = Join-Path $Dir 'update.log'
$Lock = Join-Path $Dir 'update.lock'

function Write-Log($m) { Add-Content -Path $Log -Value ("{0:yyyy-MM-dd HH:mm:ss} {1}" -f (Get-Date), $m) -Encoding UTF8 }

if ((Test-Path $Lock) -and ((Get-Date) - (Get-Item $Lock).LastWriteTime).TotalMinutes -lt 10) { exit 0 }
Set-Content -Path $Lock -Value $PID
$tmp = Join-Path $env:TEMP ("webmacro_" + [guid]::NewGuid().ToString('N'))
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $stamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
  $remote = Invoke-RestMethod -UseBasicParsing -Uri "https://raw.githubusercontent.com/$Repo/$Branch/extension/manifest.json?t=$stamp"
  $localVer = '0.0.0'
  $lm = Join-Path $Ext 'manifest.json'
  if (Test-Path $lm) { $localVer = (Get-Content $lm -Raw -Encoding UTF8 | ConvertFrom-Json).version }
  if (-not $Force -and [version]$remote.version -le [version]$localVer) { Write-Log "up to date ($localVer)"; exit 0 }

  New-Item -ItemType Directory -Path $tmp | Out-Null
  $zip = "$tmp.zip"
  Invoke-WebRequest -UseBasicParsing -Uri "https://codeload.github.com/$Repo/zip/refs/heads/$Branch" -OutFile $zip
  Expand-Archive -Path $zip -DestinationPath $tmp -Force
  $root = Get-ChildItem $tmp -Directory | Select-Object -First 1
  $src = Join-Path $root.FullName 'extension'
  if (-not (Test-Path (Join-Path $src 'manifest.json'))) { throw 'downloaded archive has no extension/manifest.json' }

  robocopy $src $Ext /MIR /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "robocopy failed ($LASTEXITCODE)" }
  # keep this updater script itself up to date
  $newScript = Join-Path $root.FullName 'tools\update.ps1'
  if (Test-Path $newScript) { Copy-Item $newScript (Join-Path $Dir 'update.ps1.new') -Force }
  Write-Log "updated $localVer -> $($remote.version)"
  Set-Content -Path (Join-Path $Dir 'last-update.txt') -Value $remote.version
  exit 10
} catch {
  Write-Log ("error: " + $_.Exception.Message)
  exit 1
} finally {
  Remove-Item $Lock -Force -ErrorAction SilentlyContinue
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path "$tmp.zip") { Remove-Item "$tmp.zip" -Force -ErrorAction SilentlyContinue }
}
