[CmdletBinding()]
param([switch]$CleanVolumes)

$ErrorActionPreference = 'Stop'
$pidsFile = Join-Path $PSScriptRoot '.dcpost-runtime/pids.json'
$composeFile = Join-Path $PSScriptRoot 'docker-compose.dev.yml'

function Stop-StackProcessTree {
    param($Record)

    $process = Get-Process -Id $Record.Pid -ErrorAction SilentlyContinue
    if (-not $process) { return $true }
    $startTime = $process.StartTime
    if (-not $startTime) { return $process.HasExited }
    if ([string]$startTime.ToFileTimeUtc() -ne $Record.StartTime) { return $true }

    $ErrorActionPreference = 'Continue'
    & taskkill.exe /PID $Record.Pid /T /F 2>&1 | Out-Null
    $process.Refresh()
    return ($LASTEXITCODE -eq 0 -or $process.HasExited)
}

$lifecycleLock = [System.Threading.Mutex]::new($false, 'Local\DCPostAllLifecycle')
$lockAcquired = $false
try {
    try {
        $lockAcquired = $lifecycleLock.WaitOne(0)
    } catch [System.Threading.AbandonedMutexException] {
        $lockAcquired = $true
    }
    if (-not $lockAcquired) { throw 'A DC-Post start or stop is already in progress.' }

    $processError = $false
    try {
        if (Test-Path -LiteralPath $pidsFile) {
            $records = Get-Content -LiteralPath $pidsFile -Raw | ConvertFrom-Json
            $remaining = @($records | Where-Object { $_ -and -not (Stop-StackProcessTree $_) })
            if ($remaining.Count) {
                ConvertTo-Json -InputObject $remaining | Set-Content -LiteralPath $pidsFile -Encoding Ascii
                throw "Could not stop process trees for $($remaining.Name -join ', ')."
            }
            Remove-Item -LiteralPath $pidsFile
        }
    } catch {
        $processError = $true
        Write-Error -ErrorAction Continue $_.Exception.Message
    }

    $downArgs = @('down')
    if ($CleanVolumes) { $downArgs += '-v' }
    & docker compose -f $composeFile --project-name dcpost-all @downArgs
    if ($LASTEXITCODE -ne 0) { throw "Docker Compose down failed with exit code $LASTEXITCODE." }
    if ($processError) { exit 1 }

    if ($CleanVolumes) { Write-Host 'DC-Post development stack stopped and volumes removed.' }
    else { Write-Host 'DC-Post development stack stopped.' }
} catch {
    Write-Error -ErrorAction Continue $_.Exception.Message
    exit 1
} finally {
    if ($lockAcquired) { $lifecycleLock.ReleaseMutex() }
    $lifecycleLock.Dispose()
}
