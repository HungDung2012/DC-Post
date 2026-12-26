$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (Test-Path 'backend/.env') {
    Write-Host 'backend/.env already exists. Edit it manually; nothing overwritten.'
    exit 0
}

function Plain($secure) {
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}

$dbpass = Plain (Read-Host 'PostgreSQL password (user postgres)' -AsSecureString)
$adminEmail = (Read-Host 'Admin Gmail address [admin@gmail.com]').Trim().ToLowerInvariant()
if ([string]::IsNullOrWhiteSpace($adminEmail)) { $adminEmail = 'admin@gmail.com' }
if ($adminEmail -notmatch '^[^\s@]+@gmail\.com$') { throw 'Admin email must end with @gmail.com.' }
$adminName = Read-Host 'Admin display name [Đinh Viết Chiến]'
if ([string]::IsNullOrWhiteSpace($adminName)) { $adminName = 'Đinh Viết Chiến' }
$adminpass = Plain (Read-Host 'Choose NEW admin password (8-72 ASCII characters, empty for 12345678)' -AsSecureString)
if ([string]::IsNullOrEmpty($adminpass)) { $adminpass = '12345678' }
if ($adminpass.Length -lt 8 -or $adminpass.Length -gt 72 -or $adminpass -match '[^ -~]' -or $adminpass.Contains("'") -or $dbpass.Contains("'")) {
    throw 'Use 8-72 printable ASCII characters for admin password. Apostrophes are not supported by this setup helper; edit .env manually if needed.'
}

$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$secret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()

$lines = Get-Content 'backend/.env.example' | ForEach-Object {
    if ($_ -eq 'DB_PASSWORD=') { "DB_PASSWORD='$dbpass'" }
    elseif ($_ -like 'ADMIN_PASSWORD=*') { "ADMIN_PASSWORD='$adminpass'" }
    elseif ($_ -eq 'JWT_SECRET=') { "JWT_SECRET=$secret" }
    elseif ($_ -like 'ADMIN_EMAIL=*') { "ADMIN_EMAIL=$adminEmail" }
    elseif ($_ -like 'ADMIN_NAME=*') { "ADMIN_NAME=$adminName" }
    else { $_ }
}
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'backend/.env'), [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
Write-Host 'Created backend/.env. Create database shipment_admin in pgAdmin before starting backend.' -ForegroundColor Green
Write-Host "Admin email: $adminEmail"
Write-Host 'Admin password: the one you just chose.'
