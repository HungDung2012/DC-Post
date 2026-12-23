[CmdletBinding()]
param(
    [string]$Email = 'shipper1@gmail.com',
    [string]$Password = '12345678',
    [string]$ApiBase = 'http://localhost:8080/api/v1',
    [double]$IntervalSeconds = 2,
    [int]$Steps = 120,
    [double]$SpeedMps = 16.7, # ~60 km/h on Dai Lo Thang Long
    [switch]$Once
)

$ErrorActionPreference = 'Stop'

# Straight line along Dai Lo Thang Long (CT.03):
# Start: Nut giao Trung Hoa / Big C Thang Long -> End: Km15 Quoc Oai
$startLat = 21.007000
$startLng = 105.792000
$endLat   = 21.002900
$endLng   = 105.650000

function Get-ShipperToken {
    $body = @{ email = $Email; password = $Password } | ConvertTo-Json
    $res = Invoke-RestMethod -Uri "$ApiBase/auth/login" -Method POST -ContentType 'application/json' -Body $body
    if (-not $res.token) { throw "Khong nhan duoc token cho $Email" }
    return $res.token
}

function Get-HeadingDeg($lat1, $lng1, $lat2, $lng2) {
    $rad = [Math]::PI / 180.0
    $dLon = ($lng2 - $lng1) * $rad
    $y = [Math]::Sin($dLon) * [Math]::Cos($lat2 * $rad)
    $x = [Math]::Cos($lat1 * $rad) * [Math]::Sin($lat2 * $rad) -
         [Math]::Sin($lat1 * $rad) * [Math]::Cos($lat2 * $rad) * [Math]::Cos($dLon)
    return [Math]::Round(([Math]::Atan2($y, $x) * 180.0 / [Math]::PI + 360.0) % 360.0, 1)
}

$heading = Get-HeadingDeg $startLat $startLng $endLat $endLng
$token = Get-ShipperToken

Write-Host "Dang mo phong $Email chay thang tren Dai lo Thang Long (Trung Hoa -> Quoc Oai)"
Write-Host "  So diem: $Steps | Chu ky: ${IntervalSeconds}s | Toc do: $([Math]::Round($SpeedMps * 3.6, 0)) km/h | Huong: $heading deg"
Write-Host "  Nhan Ctrl+C de dung.`n"

$step = 0
try {
    while ($true) {
        $t = if ($Steps -le 1) { 0.0 } else { $step / [double]($Steps - 1) }
        $lat = [Math]::Round($startLat + ($endLat - $startLat) * $t, 6)
        $lng = [Math]::Round($startLng + ($endLng - $startLng) * $t, 6)

        $payload = @{
            latitude    = $lat
            longitude   = $lng
            accuracy_m  = 5.0
            speed_mps   = $SpeedMps
            heading_deg = $heading
            recorded_at = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        } | ConvertTo-Json

        try {
            $headers = @{ Authorization = "Bearer $token" }
            $resp = Invoke-RestMethod -Uri "$ApiBase/shipper/location" -Method POST -Headers $headers -ContentType 'application/json' -Body $payload
            Write-Host ("[{0}] Step {1,3}/{2} -> ({3}, {4}) OK: {5}" -f (Get-Date -Format 'HH:mm:ss'), ($step + 1), $Steps, $lat, $lng, $resp.message)
        } catch {
            Write-Warning ("[{0}] Loi gui GPS: {1}. Dang dang nhap lai..." -f (Get-Date -Format 'HH:mm:ss'), $_.Exception.Message)
            Start-Sleep -Seconds 2
            try { $token = Get-ShipperToken } catch {}
        }

        $step++
        if ($step -ge $Steps) {
            if ($Once) { break }
            Write-Host "`nDa den cuoi tuyen Dai lo Thang Long — quay lai diem xuat phat Trung Hoa...`n"
            $step = 0
        }

        Start-Sleep -Milliseconds ([int]($IntervalSeconds * 1000))
    }
} finally {
    Write-Host "`nDa dung mo phong GPS."
}
