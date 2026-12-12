#requires -Version 5.1
# Read-only: is the dcpost-verify stack worth driving? Exit 0 = yes, 1 = no.
$ErrorActionPreference = 'Continue'
. "$PSScriptRoot\common.ps1"
$bad = 0
function Check($name, $ok, $detail) {
  $mark = if ($ok) { 'OK  ' } else { 'FAIL' }
  Write-Host "[$mark] $name  $detail"
  if (-not $ok) { $script:bad++ }
}

$running = @(& docker ps --filter "label=com.docker.compose.project=$Project" --format '{{.Names}}' 2>$null)
foreach ($svc in 'postgres', 'api', 'frontend') { Check "container $svc" ($running -contains "$Project-$svc-1") '' }
Check 'ports owned by this project' ((Test-OwnedPort 13000) -and (Test-OwnedPort 18082) -and (Test-OwnedPort 15432)) '(13000, 18082, 15432)'
foreach ($svc in 'api', 'frontend') {
  $runningImage = & docker inspect --format '{{.Image}}' "$Project-$svc-1" 2>$null
  $builtImage = & docker image inspect --format '{{.Id}}' "$Project-$($svc):latest" 2>$null
  Check "current built image for $svc" ($runningImage -and $runningImage -eq $builtImage) ''
}

try { $h = Invoke-RestMethod "$ApiUrl/health" -TimeoutSec 3; Check 'api /health' $true ($h | ConvertTo-Json -Compress) } catch { Check 'api /health' $false $_.Exception.Message }
try { $r = Invoke-WebRequest "$WebUrl/health" -UseBasicParsing -TimeoutSec 3; Check 'frontend proxies /health' ($r.StatusCode -eq 200) '' } catch { Check 'frontend proxies /health' $false $_.Exception.Message }
try { $r = Invoke-WebRequest "$ApiUrl/api/v1/products" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop; Check 'auth enforced' $false 'expected 401 without token' } catch { Check 'auth enforced (401 without token)' ($_.Exception.Response.StatusCode.value__ -eq 401) '' }

if ($bad -eq 0) {
  try {
    $key = ((Get-Content -LiteralPath $VerifyEnv | Where-Object { $_ -like 'JWT_SECRET=*' }) -split '=', 2)[1]
    $sign = @'
const { createHmac } = require('node:crypto');
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const exp = Math.floor(Date.now() / 1000) + 60;
const token = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ user_id: 1, email: 'admin.1@dc-post.test', role: 'ADMIN', exp });
console.log(token + '.' + createHmac('sha256', process.argv[1]).update(token).digest('base64url'));
'@
    $token = & node -e $sign $key
    if ($LASTEXITCODE -ne 0 -or -not $token) { throw 'Fixture token signing failed' }
    $r = Invoke-WebRequest "$WebUrl/api/v1/products" -Headers @{ Authorization = "Bearer $token" } -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    Check 'fixture session through frontend proxy' ($r.StatusCode -eq 200) ''
  } catch { Check 'fixture session through frontend proxy' $false $_.Exception.Message }
}

try {
  $schema = Invoke-Sql 'select version || chr(58) || dirty from manager_product_warehouse_schema_migrations'
  Check 'schema migrated' ($schema -match '^\d+:false$') "version:dirty=$schema"
} catch { Check 'schema migrated' $false $_.Exception.Message }

if ($bad) { Write-Host "[doctor] $bad check(s) failed. Re-run scripts\cleanup.ps1 then scripts\launch.ps1."; exit 1 }
Write-Host '[doctor] healthy'

