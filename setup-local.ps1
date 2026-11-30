$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (Test-Path 'backend/.env') { Write-Host 'backend/.env already exists. Edit it manually; nothing overwritten.'; exit 0 }
function Plain($secure) { $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure); try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) } }
$dbpass=Plain (Read-Host 'PostgreSQL password (user postgres)' -AsSecureString)
$adminpass=Plain (Read-Host 'Choose NEW admin password (10-72 ASCII characters)' -AsSecureString)
if ($adminpass.Length -lt 10 -or $adminpass.Length -gt 72 -or $adminpass -match '[^\x20-\x7E]' -or $adminpass.Contains("'") -or $dbpass.Contains("'")) { throw 'Use 10-72 printable ASCII characters for admin password. Apostrophes are not supported by this setup helper; edit .env manually if needed.' }
$bytes=New-Object byte[] 32
$rng=[Security.Cryptography.RandomNumberGenerator]::Create(); try {$rng.GetBytes($bytes)} finally {$rng.Dispose()}
$secret=[BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
$lines=Get-Content 'backend/.env.example' | ForEach-Object { if ($_ -eq 'DB_PASSWORD=') {"DB_PASSWORD='$dbpass'"} elseif ($_ -eq 'ADMIN_PASSWORD=') {"ADMIN_PASSWORD='$adminpass'"} elseif ($_ -eq 'JWT_SECRET=') {"JWT_SECRET=$secret"} else {$_} }
[IO.File]::WriteAllLines((Join-Path $PSScriptRoot 'backend/.env'),[string[]]$lines,(New-Object Text.UTF8Encoding($false)))
Write-Host 'Created backend/.env. Create database shipment_admin_v2 in pgAdmin before starting backend.'
Write-Host 'Admin email: admin@shipment.local. Password: the one you just chose.'
