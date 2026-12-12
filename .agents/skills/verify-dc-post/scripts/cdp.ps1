# Helper library for driving the DC-Post UI through the chrome-devtools CLI.
# Dot-source it:  . "$PSScriptRoot\cdp.ps1"
# Everything for one journey must run inside ONE PowerShell process: some agent shells kill
# background processes (including the chrome-devtools daemon) when a command returns.
# Elements are found by role + accessible name from a fresh snapshot, never by remembered uid.

$script:CliJs = Join-Path (& npm root -g).Trim() 'chrome-devtools-mcp\out\Default\gen\src\bin\chrome-devtools.js'
$script:Page = 1
$script:Snapshot = ''
$script:Evidence = $null
$script:Step = 0
$script:JourneySessionId = $null

function Invoke-Cdp {
  if (-not $script:JourneySessionId) { throw 'Start a journey before calling Chrome DevTools' }
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = (& node $script:CliJs @args --sessionId $script:JourneySessionId 2>&1 | ForEach-Object { "$_" }) -join "`n"
    $exitCode = $LASTEXITCODE
  } finally { $ErrorActionPreference = $prev }
  if ($exitCode -ne 0 -or $out -match '(?m)^Error:') { throw "chrome-devtools $($args -join ' ') failed:`n$out" }
  return $out
}

function Start-Journey([string]$Name) {
  $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
  $script:Evidence = Join-Path $EvidenceRoot "$stamp-$Name"
  New-Item -ItemType Directory -Force $script:Evidence | Out-Null
  $script:Step = 0
  $script:JourneySessionId = [guid]::NewGuid().ToString()
  [void](Invoke-Cdp start --headless)
  [void](Invoke-Cdp resize_page $script:Page 1440 900)
  Write-Host "[journey] evidence -> $script:Evidence"
  return $script:Evidence
}

function Stop-Journey {
  if ($script:JourneySessionId) {
    [void](Invoke-Cdp stop)
    $script:JourneySessionId = $null
  }
}

function Open-Url([string]$Url) {
  [void](Invoke-Cdp navigate_page $script:Page --url $Url)
  Update-Snapshot | Out-Null
}

function Update-Snapshot([switch]$VerboseTree) {
  $options = @()
  if ($VerboseTree) { $options = @('--verbose', 'true') }
  $script:Snapshot = Invoke-Cdp take_snapshot $script:Page @options
  return $script:Snapshot
}

# Returns the uid of the Nth element whose line matches role and (substring) name.
function Get-Uid([string]$Role, [string]$Name, [int]$Index = 0, [switch]$Refresh) {
  if ($Refresh -or -not $script:Snapshot) { Update-Snapshot | Out-Null }
  $pattern = '(?m)^\s*uid=(\S+) ' + [regex]::Escape($Role) + ' "([^"]*)"'
  $hits = @([regex]::Matches($script:Snapshot, $pattern) | Where-Object { $_.Groups[2].Value -like "*$Name*" })
  if ($hits.Count -le $Index) {
    $path = Save-Text 'snapshot-on-failure' $script:Snapshot
    throw "No $Role named '*$Name*' (index $Index). Snapshot saved: $path"
  }
  return $hits[$Index].Groups[1].Value
}

function Test-Present([string]$Role, [string]$Name) {
  $pattern = '(?m)^\s*uid=(\S+) ' + [regex]::Escape($Role) + ' "([^"]*)"'
  return @([regex]::Matches($script:Snapshot, $pattern) | Where-Object { $_.Groups[2].Value -like "*$Name*" }).Count -gt 0
}

function Test-Text([string]$Text) { return $script:Snapshot.Contains($Text) }

function Invoke-Click([string]$Role, [string]$Name, [int]$Index = 0) {
  $uid = Get-Uid $Role $Name $Index -Refresh
  try { [void](Invoke-Cdp click $script:Page $uid) } catch {
    Save-Text 'snapshot-on-failure' $script:Snapshot | Out-Null; Save-Shot 'click-failed' | Out-Null
    throw "Click on $Role '$Name' failed (element not interactive?). See evidence folder. $_"
  }
  Start-Sleep -Milliseconds 400
  Update-Snapshot | Out-Null
}

function Set-Field([string]$Role, [string]$Name, [string]$Value, [int]$Index = 0) {
  $uid = Get-Uid $Role $Name $Index -Refresh
  [void](Invoke-Cdp fill $script:Page $uid $Value)
}

function Select-Option([string]$Name, [string]$OptionLabel) {
  Set-Field 'combobox' $Name $OptionLabel
  Update-Snapshot | Out-Null
}

function Save-Text([string]$Label, [string]$Text) {
  $script:Step++
  $path = Join-Path $script:Evidence ('{0:00}-{1}.txt' -f $script:Step, $Label)
  Set-Content -Path $path -Value $Text -Encoding UTF8
  return $path
}

function Save-Shot([string]$Label) {
  $script:Step++
  $path = Join-Path $script:Evidence ('{0:00}-{1}.png' -f $script:Step, $Label)
  [void](Invoke-Cdp take_screenshot $script:Page --filePath $path)
  return $path
}

function Get-ConsoleErrors { return Invoke-Cdp list_console_messages $script:Page --types error --includePreservedMessages true }
function Get-Network { return Invoke-Cdp list_network_requests $script:Page --includePreservedRequests true }

# Fail loudly: proofs must assert, not just print.
function Assert-That([bool]$Condition, [string]$Message) {
  if (-not $Condition) { Save-Shot 'assertion-failed' | Out-Null; Save-Text 'snapshot-on-failure' $script:Snapshot | Out-Null; throw "ASSERT FAILED: $Message" }
  Write-Host "[pass] $Message"
}
