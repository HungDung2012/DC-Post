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
$adminEmail = (Read-Host 'Admin Gmail address').Trim().ToLowerInvariant()
if ($adminEmail -notmatch '^[^\s@]+@gmail\.com$') { throw 'Admin email must end with @gmail.com.' }
$adminName = Read-Host 'Admin display name [Đinh Viết Chiến]'
if ([string]::IsNullOrWhiteSpace($adminName)) { $adminName = 'Đinh Viết Chiến' }
$adminpass = Plain (Read-Host 'Choose NEW admin password (10-72 ASCII characters)' -AsSecureString)
if ($adminpass.Length -lt 10 -or $adminpass.Length -gt 72 -or $adminpass -match '[^ -~]' -or $adminpass.Contains("'") -or $dbpass.Contains("'")) {
    throw 'Use 10-72 printable ASCII characters for admin password. Apostrophes are not supported by this setup helper; edit .env manually if needed.'
}

$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$secret = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()

$integrationBytes = New-Object byte[] 32
$integrationRng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $integrationRng.GetBytes($integrationBytes) } finally { $integrationRng.Dispose() }
$integrationKey = [BitConverter]::ToString($integrationBytes).Replace('-', '').ToLowerInvariant()

$lines = Get-Content 'backend/.env.example' | ForEach-Object {
    if ($_ -eq 'DB_PASSWORD=') { "DB_PASSWORD='$dbpass'" }
    elseif ($_ -eq 'ADMIN_PASSWORD=') { "ADMIN_PASSWORD='$adminpass'" }
    elseif ($_ -eq 'JWT_SECRET=') { "JWT_SECRET=$secret" }
    elseif ($_ -like 'INTEGRATION_API_KEY=*') { "INTEGRATION_API_KEY=$integrationKey" }
    elseif ($_ -eq 'ADMIN_EMAIL=yourname@gmail.com') { "ADMIN_EMAIL=$adminEmail" }
    elseif ($_ -like 'ADMIN_NAME=*') { "ADMIN_NAME=$adminName" }
    else { $_ }
}
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'backend/.env'), [string[]]$lines, (New-Object Text.UTF8Encoding($false)))
Write-Host 'Created backend/.env. Create database shipment_admin in pgAdmin before starting backend.' -ForegroundColor Green
Write-Host "Admin email: $adminEmail"
Write-Host 'Admin password: the one you just chose.'
Write-Host 'A random integration key was saved in backend/.env. Copy it to the Customer Service backend environment; do not put it in frontend code.'
