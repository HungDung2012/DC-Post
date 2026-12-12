#requires -Version 5.1
# Starts an isolated DC-Post stack (project dcpost-verify) from an empty database.
# Ready = API /health 200 AND frontend serves the SPA AND frontend proxies /health to the API.
param([int]$TimeoutSec = 240)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\common.ps1"

Write-Host "[launch] project=$Project api=$ApiUrl web=$WebUrl"
foreach ($port in 13000, 18082, 15432) {
  $busy = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if ($busy -and -not (Test-OwnedPort $port)) { throw "Port $port is used by something that is not the $Project stack. Refusing to continue." }
}

Invoke-Compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose up failed' }

$deadline = (Get-Date).AddSeconds($TimeoutSec)
$ready = $false
while ((Get-Date) -lt $deadline) {
  try {
    $api = Invoke-WebRequest "$ApiUrl/health" -UseBasicParsing -TimeoutSec 3
    $web = Invoke-WebRequest "$WebUrl/" -UseBasicParsing -TimeoutSec 3
    $proxy = Invoke-WebRequest "$WebUrl/health" -UseBasicParsing -TimeoutSec 3
    if ($api.StatusCode -eq 200 -and $web.StatusCode -eq 200 -and $proxy.StatusCode -eq 200 -and $web.Content -match '<div id="root"') { $ready = $true; break }
  } catch { }
  Start-Sleep -Seconds 2
}
if (-not $ready) {
  Invoke-Compose ps -a
  Invoke-Compose logs --tail 40 api migrate
  throw "Stack not ready after $TimeoutSec s"
}
Write-Host "[launch] READY  web=$WebUrl  api=$ApiUrl"
exit 0
