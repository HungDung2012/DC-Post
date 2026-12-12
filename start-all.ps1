[CmdletBinding()]
param(
    [switch]$Rebuild,
    [switch]$SkipBuild,
    [ValidateRange(1, 2147483647)]
    [int]$TimeoutSeconds = 120
)

$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot
$runtimeDir = Join-Path $repoRoot '.dcpost-runtime'
$logDir = Join-Path $runtimeDir 'logs'
$pidsFile = Join-Path $runtimeDir 'pids.json'
$secretsFile = Join-Path $runtimeDir 'runtime.env'
$composeFile = Join-Path $repoRoot 'docker-compose.dev.yml'
$customerJar = Join-Path $repoRoot 'Customer-service/server/target/customer-service-0.1.0-SNAPSHOT-exec.jar'
$adminExe = Join-Path $repoRoot '.build/admin-api.exe'
$warehouseExe = Join-Path $repoRoot '.build/warehouse-api.exe'
$processes = [System.Collections.Generic.List[object]]::new()

function Invoke-StackCompose {
    param([string[]]$Arguments)

    & docker compose -f $composeFile --project-name dcpost-all @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose $($Arguments[0]) failed with exit code $LASTEXITCODE." }
}

function Get-RuntimeSecrets {
    $secretKeys = @('JWT_SECRET', 'CUSTOMER_JWT_SECRET', 'WAREHOUSE_INTERNAL_API_KEY',
        'ADMIN_INTERNAL_STAFF_API_KEY', 'CUSTOMER_READ_API_KEY', 'CUSTOMER_GPS_API_KEY')
    $defaults = [ordered]@{
        ADMIN_EMAIL = 'admin@gmail.com'
        ADMIN_NAME = 'Admin DC-Post'
        ADMIN_PASSWORD = 'AdminDcPost123!'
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

function Find-CustomerJava {
    $ErrorActionPreference = 'Continue'
    $candidates = @()
    if ($env:JAVA_HOME) { $candidates += Join-Path $env:JAVA_HOME 'bin\java.exe' }
    $candidates += Get-ChildItem -Path 'C:\Program Files\Java\jdk-2*' -Directory -ErrorAction SilentlyContinue |
        ForEach-Object { Join-Path $_.FullName 'bin\java.exe' }

    foreach ($candidate in $candidates) {
        if (Test-Path -LiteralPath $candidate -PathType Leaf) {
            $version = (& $candidate --version 2>$null) -join "`n"
            if ($LASTEXITCODE -eq 0 -and $version -match '(?m)^(?:java|openjdk)\s+(\d+)' -and [int]$Matches[1] -ge 21) {
                return $candidate
            }
        }
    }
    throw 'Customer API requires Java 21 or later. Set JAVA_HOME to a matching JDK.'
}

function Wait-WarehouseMigration {
    $id = Invoke-StackCompose @('ps', '--all', '--quiet', 'warehouse-migrate')
    if (-not $id) { throw 'Docker Compose did not create warehouse-migrate.' }

    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    do {
        $state = & docker inspect --format '{{.State.Status}} {{.State.ExitCode}}' $id
        if ($LASTEXITCODE -ne 0) { throw 'Failed to inspect warehouse-migrate.' }
        if ($state -eq 'exited 0') { return }
        if ($state -match '^(exited|dead) (\d+)$') {
            & docker compose -f $composeFile --project-name dcpost-all logs warehouse-migrate
            throw "warehouse-migrate finished with state $state."
        }
        Start-Sleep -Seconds 1
    } while ($timer.Elapsed.TotalSeconds -lt $TimeoutSeconds)
    throw "warehouse-migrate did not finish within $TimeoutSeconds seconds."
}

function Start-StackService {
    param(
        [string]$Name,
        [string]$FilePath,
        [string]$WorkingDirectory,
        [hashtable]$Environment,
        [string]$HealthUrl,
        [string]$Arguments
    )

    Write-Host "Starting $Name"
    $startOptions = @{
        FilePath = $FilePath
        WorkingDirectory = $WorkingDirectory
        WindowStyle = 'Hidden'
        RedirectStandardOutput = Join-Path $logDir "$Name.out.log"
        RedirectStandardError = Join-Path $logDir "$Name.err.log"
        PassThru = $true
    }
    if ($Arguments) { $startOptions.ArgumentList = $Arguments }

    $previous = @{}
    try {
        foreach ($key in $Environment.Keys) {
            $previous[$key] = [System.Environment]::GetEnvironmentVariable($key, 'Process')
            [System.Environment]::SetEnvironmentVariable($key, [string]$Environment[$key], 'Process')
        }
        $process = Start-Process @startOptions
    } finally {
        foreach ($key in $previous.Keys) {
            [System.Environment]::SetEnvironmentVariable($key, $previous[$key], 'Process')
        }
    }

    $startTime = $process.StartTime
    if (-not $startTime) { throw "$Name exited during startup. See $logDir\$Name.*.log." }
    $processes.Add([pscustomobject]@{
        Name = $Name
        Pid = $process.Id
        StartTime = [string]$startTime.ToFileTimeUtc()
    })
    ConvertTo-Json -InputObject ($processes.ToArray()) | Set-Content -LiteralPath $pidsFile -Encoding Ascii

    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    do {
        $process.Refresh()
        if ($process.HasExited) {
            throw "$Name exited with code $($process.ExitCode). See $logDir\$Name.*.log."
        }
        try {
            $response = Invoke-WebRequest -Uri $HealthUrl -UseBasicParsing -TimeoutSec 2
            if ($response.StatusCode -eq 200 -and -not $process.HasExited) { return }
        } catch {
            # The process may have started before its HTTP listener.
        }
        Start-Sleep -Milliseconds 500
    } while ($timer.Elapsed.TotalSeconds -lt $TimeoutSeconds)
    throw "$Name did not return HTTP 200 at $HealthUrl within $TimeoutSeconds seconds. See $logDir\$Name.*.log."
}

$infraAttempted = $false
$lifecycleLock = [System.Threading.Mutex]::new($false, 'Local\DCPostAllLifecycle')
$lockAcquired = $false
try {
    try {
        $lockAcquired = $lifecycleLock.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
        $lockAcquired = $true
    }
    if (-not $lockAcquired) { throw 'A DC-Post start or stop is already in progress.' }

    New-Item -ItemType Directory -Force -Path $runtimeDir, $logDir | Out-Null
    if (Test-Path -LiteralPath $pidsFile) {
        foreach ($record in (Get-Content -LiteralPath $pidsFile -Raw | ConvertFrom-Json)) {
            $existing = Get-Process -Id $record.Pid -ErrorAction SilentlyContinue
            $startTime = $existing.StartTime
            if ($startTime -and [string]$startTime.ToFileTimeUtc() -eq $record.StartTime) {
                Write-Warning "A recorded stack process is still running ($($record.Name)). Run .\stop-all.ps1 before starting again."
                return
            }
        }
        Remove-Item -LiteralPath $pidsFile
    }

    $portInUse = [System.Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners() |
        Where-Object { $_.Port -in 8080, 8082, 18080, 5174, 5173 } | Select-Object -First 1
    if ($portInUse) { throw "Application port $($portInUse.Port) is already in use." }

    $secrets = Get-RuntimeSecrets
    $infraAttempted = $true
    # Compose --wait expects these services to stay running. The migration must exit.
    Invoke-StackCompose @('up', '-d', '--wait', '--wait-timeout', $TimeoutSeconds,
        'admin-postgres', 'warehouse-postgres', 'customer-mysql', 'kafka')
    Invoke-StackCompose @('up', '-d', 'warehouse-migrate')
    Wait-WarehouseMigration

    $artifacts = @($adminExe, $warehouseExe, $customerJar,
        (Join-Path $repoRoot 'admin-service/frontend/dist'), (Join-Path $repoRoot 'Customer-service/client/dist'))
    $missing = $artifacts | Where-Object { -not (Test-Path -LiteralPath $_) }
    if (-not $SkipBuild -and ($Rebuild -or $missing)) {
        & (Join-Path $repoRoot 'build-all.ps1')
        if (-not $? -or $LASTEXITCODE -ne 0) { throw 'Build failed. See the build output above.' }
    }
    foreach ($artifact in $adminExe, $warehouseExe, $customerJar) {
        if (-not (Test-Path -LiteralPath $artifact -PathType Leaf)) { throw "Missing build artifact $artifact. Run .\build-all.ps1." }
    }

    $java = Find-CustomerJava
    $npm = (Get-Command npm.cmd -CommandType Application | Select-Object -First 1).Source
    $adminHealth = 'http://127.0.0.1:8080/health'
    $warehouseHealth = 'http://127.0.0.1:8082/health'
    $customerHealth = 'http://127.0.0.1:18080/api/v1/public/health'

    Start-StackService 'admin-api' $adminExe $runtimeDir @{
        APP_PORT = '8080'
        DB_HOST = '127.0.0.1'
        DB_PORT = '5433'
        DB_USER = 'postgres'
        DB_PASSWORD = 'dcpost_admin_dev'
        DB_NAME = 'shipment_admin'
        DB_SCHEMA_MODE = 'standalone'
        DB_SSLMODE = 'disable'
        JWT_SECRET = $secrets.JWT_SECRET
        CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174'
        ADMIN_NAME = $secrets.ADMIN_NAME
        ADMIN_EMAIL = $secrets.ADMIN_EMAIL
        ADMIN_PASSWORD = $secrets.ADMIN_PASSWORD
        KAFKA_BROKERS = '127.0.0.1:19092'
        KAFKA_TOPIC = 'shipper-gps'
        KAFKA_GROUP_ID = 'shipment-gps-tracking'
        KAFKA_INSTANCE_ID = 'local-single'
        INTERNAL_STAFF_API_KEY = $secrets.ADMIN_INTERNAL_STAFF_API_KEY
        WAREHOUSE_BASE_URL = 'http://127.0.0.1:8082'
        WAREHOUSE_API_KEY = $secrets.WAREHOUSE_INTERNAL_API_KEY
        CUSTOMER_GPS_API_KEY = $secrets.CUSTOMER_GPS_API_KEY
    } $adminHealth

    Start-StackService 'warehouse-api' $warehouseExe $runtimeDir @{
        HTTP_PORT = '8082'
        DB_DSN = 'postgres://postgres:dcpost_wh_dev@127.0.0.1:5434/dc_post?sslmode=disable'
        JWT_SECRET = $secrets.JWT_SECRET
        INTERNAL_API_KEY = $secrets.WAREHOUSE_INTERNAL_API_KEY
        CUSTOMER_BASE_URL = 'http://127.0.0.1:18080'
        CUSTOMER_READ_API_KEY = $secrets.CUSTOMER_READ_API_KEY
        ADMIN_BASE_URL = 'http://127.0.0.1:8080'
        ADMIN_API_KEY = $secrets.ADMIN_INTERNAL_STAFF_API_KEY
    } $warehouseHealth

    Start-StackService 'customer-api' $java $runtimeDir @{
        SERVER_PORT = '18080'
        DB_URL = 'jdbc:mysql://127.0.0.1:3307/customer_dev?connectionTimeZone=UTC'
        DB_USERNAME = 'customer'
        DB_PASSWORD = 'dcpost_cust_dev'
        CORS_ALLOWED_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'
        JWT_SECRET = $secrets.CUSTOMER_JWT_SECRET
        AUTH_COOKIE_SECURE = 'false'
        PRICING_MODE = 'LOCAL'
        PRICING_FIRST_KG_FEE = '20000'
        PRICING_ADDITIONAL_KG_FEE = '5000'
        WAREHOUSE_BASE_URL = 'http://127.0.0.1:8082'
        SHIPPING_BASE_URL = 'http://127.0.0.1:8082'
        WAREHOUSE_API_KEY = $secrets.WAREHOUSE_INTERNAL_API_KEY
        INTERNAL_WAREHOUSE_READ_API_KEY = $secrets.CUSTOMER_READ_API_KEY
        ADMIN_GPS_BASE_URL = 'http://127.0.0.1:8080'
        ADMIN_GPS_API_KEY = $secrets.CUSTOMER_GPS_API_KEY
        WEB_BASE_URL = 'http://localhost:5173'
        SHIPMENT_SYNC_ENABLED = 'true'
        SHIPMENT_SYNC_INTERVAL_MS = '5000'
        SHIPMENT_SYNC_INITIAL_DELAY_MS = '3000'
    } $customerHealth ('-Xms32m -Xmx256m -XX:+UseSerialGC -jar "{0}"' -f $customerJar)

    $npmDev = '/d /s /c ""{0}" run dev -- --port {1} --strictPort --host 127.0.0.1"'
    Start-StackService 'shipflow-ui' $env:ComSpec (Join-Path $repoRoot 'admin-service/frontend') @{
        VITE_API_URL = 'http://localhost:8080/api/v1'
        VITE_WAREHOUSE_API_URL = 'http://localhost:8082/api/v1'
    } 'http://127.0.0.1:5174' ($npmDev -f $npm, 5174)

    Start-StackService 'customer-ui' $env:ComSpec (Join-Path $repoRoot 'Customer-service/client') @{
        VITE_API_BASE_URL = 'http://localhost:18080'
    } 'http://127.0.0.1:5173' ($npmDev -f $npm, 5173)

    $summary = [ordered]@{
        'ShipFlow Portal' = 'http://localhost:5174'
        'Customer Portal' = 'http://localhost:5173'
        'Admin health' = $adminHealth
        'Warehouse health' = $warehouseHealth
        'Customer health' = $customerHealth
        'Admin PostgreSQL' = '127.0.0.1:5433'
        'Warehouse PostgreSQL' = '127.0.0.1:5434'
        'Customer MySQL' = '127.0.0.1:3307'
        'Kafka' = '127.0.0.1:19092'
        'Admin email' = $secrets.ADMIN_EMAIL
        'Admin password' = $secrets.ADMIN_PASSWORD
        'Stop stack' = '.\stop-all.ps1'
    }
    Write-Host "`nDC-Post development stack is ready."
    $summary.GetEnumerator() | Format-Table -AutoSize -Property Name, Value | Out-Host
} catch {
    Write-Error -ErrorAction Continue $_.Exception.Message
    if ($infraAttempted) {
        & (Join-Path $repoRoot 'stop-all.ps1')
        if ($LASTEXITCODE -ne 0) { Write-Warning 'Startup cleanup failed. Try .\stop-all.ps1 again.' }
    }
    exit 1
} finally {
    if ($lockAcquired) { $lifecycleLock.ReleaseMutex() }
    $lifecycleLock.Dispose()
}
