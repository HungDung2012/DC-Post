$Project = 'dcpost-verify'
$SkillDir = Split-Path -Parent $PSScriptRoot
$RepoRoot = (Resolve-Path (Join-Path $SkillDir '..\..\..')).Path
$ServiceDir = Join-Path $RepoRoot 'manager-product-and-warehouse'
$ApiUrl = 'http://localhost:18082'
$WebUrl = 'http://localhost:13000'
$EvidenceRoot = Join-Path $ServiceDir '.verify\evidence'
$VerifyEnv = Join-Path $SkillDir 'verify.env'

function Invoke-Compose {
  # Compose gives shell values precedence over --env-file. Keep the stack on fixture settings.
  $saved = @{}
  foreach ($line in Get-Content -LiteralPath $VerifyEnv) {
    if ($line -match '^([A-Z_]+)=') {
      $key = $Matches[1]
      $saved[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
      [Environment]::SetEnvironmentVariable($key, $null, 'Process')
    }
  }
  try {
    & docker compose -p $Project --project-directory $ServiceDir `
      --env-file $VerifyEnv `
      -f (Join-Path $ServiceDir 'docker-compose.yml') `
      -f (Join-Path $SkillDir 'compose.verify.yml') @args
  } finally {
    foreach ($key in $saved.Keys) {
      [Environment]::SetEnvironmentVariable($key, $saved[$key], 'Process')
    }
  }
}

function Test-OwnedPort([int]$Port) {
  $names = & docker ps --filter "label=com.docker.compose.project=$Project" --format '{{.Ports}}' 2>$null
  return [bool]($names -match ":$Port->")
}

# Read-only SQL against the verification database. Returns trimmed text.
function Invoke-Sql([string]$Sql) {
  $out = Invoke-Compose exec -T postgres psql -U postgres -d dc_post -tAc $Sql 2>&1
  if ($LASTEXITCODE -ne 0) { throw "psql failed: $out" }
  return (($out | ForEach-Object { "$_" }) -join "`n").Trim()
}
