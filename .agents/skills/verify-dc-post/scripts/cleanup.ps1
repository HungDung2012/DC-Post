#requires -Version 5.1
# Tears down ONLY the dcpost-verify project: containers, its network, its own volume.
# Evidence under manager-product-and-warehouse\.verify\evidence is never touched.
$ErrorActionPreference = 'Continue'
. "$PSScriptRoot\common.ps1"
Invoke-Compose down -v --remove-orphans
if ($LASTEXITCODE -ne 0) { throw "docker compose down failed for $Project" }
Write-Host "[cleanup] project $Project removed. Evidence kept at $EvidenceRoot"
