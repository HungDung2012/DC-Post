[CmdletBinding()]
param([switch]$CleanVolumes)

$ErrorActionPreference = 'Stop'
$composeFile = Join-Path $PSScriptRoot 'docker-compose.all.yml'
$secretsFile = Join-Path $PSScriptRoot '.dcpost-runtime/runtime.env'

$argsList = @('compose', '-f', $composeFile, '--project-name', 'dcpost-all')
if (Test-Path -LiteralPath $secretsFile) {
    $argsList += @('--env-file', $secretsFile)
}
$argsList += 'down'
if ($CleanVolumes) { $argsList += '-v' }

& docker @argsList
if ($LASTEXITCODE -ne 0) { throw "Docker Compose down failed with exit code $LASTEXITCODE." }

if ($CleanVolumes) { Write-Host 'DC-Post full-Docker stack stopped and volumes removed.' }
else { Write-Host 'DC-Post full-Docker stack stopped.' }
