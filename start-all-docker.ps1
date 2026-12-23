[CmdletBinding()]
param(
    [switch]$Rebuild,
    [switch]$SkipBuild,
    [ValidateRange(1, 2147483647)]
    [int]$TimeoutSeconds = 300
)

$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot
$runtimeDir = Join-Path $repoRoot '.dcpost-runtime'
$pidsFile = Join-Path $runtimeDir 'pids.json'
$secretsFile = Join-Path $runtimeDir 'runtime.env'
$composeFile = Join-Path $repoRoot 'docker-compose.all.yml'

function Get-RuntimeSecrets {
    $secretKeys = @('JWT_SECRET', 'CUSTOMER_JWT_SECRET', 'WAREHOUSE_INTERNAL_API_KEY',
        'ADMIN_INTERNAL_STAFF_API_KEY', 'CUSTOMER_READ_API_KEY', 'CUSTOMER_GPS_API_KEY')
    $defaults = [ordered]@{
        ADMIN_EMAIL = 'admin@gmail.com'
        ADMIN_NAME = 'Admin DC-Post'
        ADMIN_PASSWORD = '12345678'
    }
    $values = [ordered]@{}
    if (Test-Path -LiteralPath $secretsFile) {
        foreach ($line in Get-Content -LiteralPath $secretsFile) {
            if ($line -match '^([A-Z_]+)=(.*)$') { $values[$Matches[1]] = $Matches[2] }
        }
    }

    $changed = $false
    foreach ($key in $defaults.Keys) {
        if (-not $values[$key]) {
            $values[$key] = $defaults[$key]
            $changed = $true
        }
    }

    $usedSecrets = @{}
    $generator = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        foreach ($key in $secretKeys) {
            while ($values[$key] -notmatch '^[0-9a-f]{64}$' -or $usedSecrets.ContainsKey($values[$key])) {
                $bytes = [byte[]]::new(32)
                $generator.GetBytes($bytes)
                $values[$key] = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
                $changed = $true
            }
            $usedSecrets[$values[$key]] = $true
        }
    } finally {
        $generator.Dispose()
    }

    if ($changed) {
        $values.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" } |
            Set-Content -LiteralPath $secretsFile -Encoding Ascii
    }
    return $values
}

New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null

if (Test-Path -LiteralPath $pidsFile) {
    foreach ($record in (Get-Content -LiteralPath $pidsFile -Raw | ConvertFrom-Json)) {
        $existing = Get-Process -Id $record.Pid -ErrorAction SilentlyContinue
        $startTime = $existing.StartTime
        if ($startTime -and [string]$startTime.ToFileTimeUtc() -eq $record.StartTime) {
            throw "Native stack process ($($record.Name)) is still running. Run .\stop-all.ps1 before starting the full-Docker stack."
        }
    }
    Remove-Item -LiteralPath $pidsFile
}

$secrets = Get-RuntimeSecrets

$composeBaseArgs = @('compose', '-f', $composeFile, '--project-name', 'dcpost-all', '--env-file', $secretsFile)

if (-not $SkipBuild) {
    $buildArgs = $composeBaseArgs + @('build')
    if ($Rebuild) { $buildArgs += '--no-cache' }
    Write-Host 'Building DC-Post Docker images...'
    & docker @buildArgs
    if ($LASTEXITCODE -ne 0) { throw "Docker build failed with exit code $LASTEXITCODE." }
}

$upArgs = $composeBaseArgs + @('up', '-d', '--wait', '--wait-timeout', $TimeoutSeconds,
    'admin-postgres', 'warehouse-postgres', 'customer-mysql', 'kafka',
    'admin-api', 'warehouse-api', 'customer-api', 'shipflow-ui', 'customer-ui')
Write-Host 'Starting full-Docker DC-Post stack...'
& docker @upArgs
if ($LASTEXITCODE -ne 0) { throw "Docker Compose up failed with exit code $LASTEXITCODE." }

$summary = [ordered]@{
    'ShipFlow Portal (UI)' = 'http://localhost:5174'
    'Customer Portal (UI)' = 'http://localhost:5173'
    'Admin API health'     = 'http://localhost:8080/health'
    'Warehouse API health' = 'http://localhost:8082/health'
    'Customer API health'  = 'http://localhost:18080/api/v1/public/health'
    'Admin PostgreSQL'     = '127.0.0.1:5433'
    'Warehouse PostgreSQL' = '127.0.0.1:5434'
    'Customer MySQL'       = '127.0.0.1:3307'
    'Kafka'                = '127.0.0.1:19092'
    'Admin email'          = $secrets.ADMIN_EMAIL
    'Admin password'       = $secrets.ADMIN_PASSWORD
    'Stop stack'           = '.\stop-all-docker.ps1'
}
Write-Host "`nDC-Post full-Docker stack is ready."
$summary.GetEnumerator() | Format-Table -AutoSize -Property Name, Value | Out-Host
