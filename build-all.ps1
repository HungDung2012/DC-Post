[CmdletBinding()]
param(
    [switch]$WithTests,
    [switch]$SkipFrontendInstall
)

$ErrorActionPreference = 'Stop'
$repoRoot = $PSScriptRoot
$timings = [System.Collections.Generic.List[object]]::new()

function Invoke-BuildCommand {
    param([string]$Program, [string[]]$Arguments)

    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program $($Arguments -join ' ') exited with code $LASTEXITCODE."
    }
}

function Invoke-BuildStep {
    param([string]$Name, [string]$Directory, [scriptblock]$Action)

    Write-Host "`n[$($timings.Count + 1)/5] $Name"
    $timer = [System.Diagnostics.Stopwatch]::StartNew()
    $status = 'Failed'
    Push-Location -LiteralPath (Join-Path $repoRoot $Directory)
    try {
        & $Action
        $status = 'Passed'
    } finally {
        Pop-Location
        $timings.Add([pscustomobject]@{ Step = $Name; Status = $status; Seconds = [math]::Round($timer.Elapsed.TotalSeconds, 1) })
    }
}

function Invoke-FrontendBuild {
    if (-not $SkipFrontendInstall -and -not (Test-Path -LiteralPath 'node_modules' -PathType Container)) {
        $install = 'install'
        if (Test-Path -LiteralPath 'package-lock.json' -PathType Leaf) { $install = 'ci' }
        Invoke-BuildCommand 'npm.cmd' @($install)
    }
    Invoke-BuildCommand 'npm.cmd' @('run', 'build')
    if ($WithTests) { Invoke-BuildCommand 'npm.cmd' @('test') }
}

try {
    Invoke-BuildStep 'Customer Backend' 'Customer-service' {
        $mvn = (Get-Command mvn -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
        if (-not $mvn -and $env:MAVEN_HOME) {
            $candidate = Join-Path $env:MAVEN_HOME 'bin\mvn.cmd'
            if (Test-Path -LiteralPath $candidate -PathType Leaf) { $mvn = $candidate }
        }

        $mavenPrefix = @()
        $previousPath = $env:PATH
        try {
            if ($mvn) {
                if ($env:JAVA_HOME) { $env:PATH = "$(Join-Path $env:JAVA_HOME 'bin');$previousPath" }
                $java = Get-Command java.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
                if (-not $java) { throw 'Local Maven requires Java 21 or later. Set JAVA_HOME to a matching JDK.' }
                try {
                    $ErrorActionPreference = 'Continue'
                    $version = (& $java.Source --version 2>$null) -join "`n"
                } finally {
                    $ErrorActionPreference = 'Stop'
                }
                if ($LASTEXITCODE -ne 0 -or $version -notmatch '(?m)^(?:java|openjdk)\s+(\d+)' -or [int]$Matches[1] -lt 21) {
                    throw 'Local Maven requires Java 21 or later. Set JAVA_HOME to a matching JDK.'
                }
            } else {
                Write-Host 'Using Docker for Maven.'
                $mvn = 'docker'
                $source = Join-Path $repoRoot 'Customer-service'
                $mavenPrefix = @('run', '--rm', '-v', "${source}:/workspace", '-w', '/workspace',
                    'maven:3.9.12-eclipse-temurin-21@sha256:c3c9d3ac4ce8431a3995c0318b8d390f448e693dd4fabc16e9b68d2e1f3d7b46',
                    'mvn', '-Dmaven.repo.local=/workspace/.cache/maven')
            }

            $mavenOptions = $mavenPrefix + @('--batch-mode', '--no-transfer-progress')
            Invoke-BuildCommand $mvn ($mavenOptions + @('-f', 'server/pom.xml', '-DskipTests', 'clean', 'install'))
            if ($WithTests) {
                Invoke-BuildCommand $mvn ($mavenOptions + @('-f', 'test/backend/pom.xml', 'test'))
            }
        } finally {
            $env:PATH = $previousPath
        }
    }

    Invoke-BuildStep 'Warehouse Backend' 'manager-product-and-warehouse' {
        New-Item -ItemType Directory -Force -Path (Join-Path $repoRoot '.build') | Out-Null
        Invoke-BuildCommand 'go' @('build', '-o', '../.build/warehouse-api.exe', './cmd/api')
        if ($WithTests) { Invoke-BuildCommand 'go' @('test', '-count=1', './...') }
    }

    Invoke-BuildStep 'Admin Backend' 'admin-service/backend' {
        Invoke-BuildCommand 'go' @('build', '-o', '../../.build/admin-api.exe', './cmd/server')
        if ($WithTests) { Invoke-BuildCommand 'go' @('test', '-count=1', './...') }
    }

    Invoke-BuildStep 'ShipFlow Unified Portal' 'admin-service/frontend' { Invoke-FrontendBuild }
    Invoke-BuildStep 'Customer Portal' 'Customer-service/client' { Invoke-FrontendBuild }
} catch {
    Write-Error -ErrorAction Continue $_.Exception.Message
    exit 1
} finally {
    if ($timings.Count) { $timings | Format-Table -AutoSize | Out-Host }
}
