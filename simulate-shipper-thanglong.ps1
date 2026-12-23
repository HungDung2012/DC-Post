[CmdletBinding()]
param(
    [string]$Email = 'shipper1@gmail.com',
    [string]$Password = '12345678',
    [string]$ApiBase = 'http://localhost:8080/api/v1',
    [double]$IntervalSeconds = 2,
    [int]$Steps = 120,
    [double]$SpeedMps = 16.7, # ~60 km/h on Dai Lo Thang Long (CT.03)
    [switch]$Once
)

$ErrorActionPreference = 'Stop'

# Exact OpenStreetMap centerline of Dai Lo Thang Long (CT.03, huong Tay: Cau vuot Me Tri -> An Khanh / Hoai Duc)
$waypoints = @(
    @(21.003022, 105.780949), # Cau vuot Me Tri (CT.03)
    @(21.003184, 105.778761),
    @(21.004166, 105.774101), # Bach Thanh Phong
    @(21.004496, 105.772551),
    @(21.005791, 105.766380), # Sa Doi / Phu Do
    @(21.006431, 105.763358),
    @(21.006678, 105.762157),
    @(21.007196, 105.759701),
    @(21.007769, 105.756987),
    @(21.008542, 105.753267),
    @(21.009081, 105.750621),
    @(21.009442, 105.748510),
    @(21.009654, 105.746640), # Thien Duong Bao Son
    @(21.009810, 105.744650),
    @(21.010079, 105.740741),
    @(21.010321, 105.736580),
    @(21.010567, 105.732569),
    @(21.010852, 105.728243),
    @(21.011028, 105.725348),
    @(21.011270, 105.721253),
    @(21.011295, 105.719159),
    @(21.011250, 105.717134),
    @(21.010974, 105.714629)  # An Khanh / Hoai Duc
)

function Get-ShipperToken {
    $body = @{ email = $Email; password = $Password } | ConvertTo-Json
    $res = Invoke-RestMethod -Uri "$ApiBase/auth/login" -Method POST -ContentType 'application/json' -Body $body
    if (-not $res.token) { throw "Khong nhan duoc token cho $Email" }
    return $res.token
}

function Get-DistMeters($lat1, $lng1, $lat2, $lng2) {
    $R = 6371000.0
    $rad = [Math]::PI / 180.0
    $dLat = ($lat2 - $lat1) * $rad
    $dLon = ($lng2 - $lng1) * $rad
    $a = [Math]::Pow([Math]::Sin($dLat / 2.0), 2) +
         [Math]::Cos($lat1 * $rad) * [Math]::Cos($lat2 * $rad) * [Math]::Pow([Math]::Sin($dLon / 2.0), 2)
    return 2.0 * $R * [Math]::Asin([Math]::Sqrt($a))
}

function Get-HeadingDeg($lat1, $lng1, $lat2, $lng2) {
    $rad = [Math]::PI / 180.0
    $dLon = ($lng2 - $lng1) * $rad
    $y = [Math]::Sin($dLon) * [Math]::Cos($lat2 * $rad)
    $x = [Math]::Cos($lat1 * $rad) * [Math]::Sin($lat2 * $rad) -
         [Math]::Sin($lat1 * $rad) * [Math]::Cos($lat2 * $rad) * [Math]::Cos($dLon)
    return [Math]::Round(([Math]::Atan2($y, $x) * 180.0 / [Math]::PI + 360.0) % 360.0, 1)
}

# Precompute cumulative distances along polyline for uniform-speed sampling
$cumDist = @(0.0)
for ($i = 1; $i -lt $waypoints.Count; $i++) {
    $d = Get-DistMeters $waypoints[$i - 1][0] $waypoints[$i - 1][1] $waypoints[$i][0] $waypoints[$i][1]
    $cumDist += ($cumDist[$i - 1] + $d)
}
$totalDist = $cumDist[$cumDist.Count - 1]

$route = @()
for ($s = 0; $s -lt $Steps; $s++) {
    $targetDist = if ($Steps -le 1) { 0.0 } else { $totalDist * ($s / [double]($Steps - 1)) }
    $seg = 0
    while ($seg -lt ($waypoints.Count - 2) -and $cumDist[$seg + 1] -lt $targetDist) {
        $seg++
    }
    $segLen = $cumDist[$seg + 1] - $cumDist[$seg]
    $ratio = if ($segLen -le 0) { 0.0 } else { ($targetDist - $cumDist[$seg]) / $segLen }
    $p1 = $waypoints[$seg]
    $p2 = $waypoints[$seg + 1]
    $route += @{
        lat     = [Math]::Round($p1[0] + ($p2[0] - $p1[0]) * $ratio, 6)
        lng     = [Math]::Round($p1[1] + ($p2[1] - $p1[1]) * $ratio, 6)
        heading = Get-HeadingDeg $p1[0] $p1[1] $p2[0] $p2[1]
    }
}

$token = Get-ShipperToken

Write-Host ("Dang mo phong {0} chay bam sat truc Dai lo Thang Long CT.03 ({1:N1} km)" -f $Email, ($totalDist / 1000.0))
Write-Host ("  So diem: {0} | Chu ky: {1}s | Toc do: {2} km/h | Nhan Ctrl+C de dung.`n" -f $Steps, $IntervalSeconds, [Math]::Round($SpeedMps * 3.6, 0))

$step = 0
try {
    while ($true) {
        $pt = $route[$step]
        $payload = @{
            latitude    = $pt.lat
            longitude   = $pt.lng
            accuracy_m  = 5.0
            speed_mps   = $SpeedMps
            heading_deg = $pt.heading
            recorded_at = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        } | ConvertTo-Json

        try {
            $headers = @{ Authorization = "Bearer $token" }
            $resp = Invoke-RestMethod -Uri "$ApiBase/shipper/location" -Method POST -Headers $headers -ContentType 'application/json' -Body $payload
            Write-Host ("[{0}] Step {1,3}/{2} -> ({3}, {4}) [{5} deg] OK: {6}" -f (Get-Date -Format 'HH:mm:ss'), ($step + 1), $Steps, $pt.lat, $pt.lng, $pt.heading, $resp.message)
        } catch {
            Write-Warning ("[{0}] Loi gui GPS: {1}. Dang dang nhap lai..." -f (Get-Date -Format 'HH:mm:ss'), $_.Exception.Message)
            Start-Sleep -Seconds 2
            try { $token = Get-ShipperToken } catch {}
        }

        $step++
        if ($step -ge $Steps) {
            if ($Once) { break }
            Write-Host "`nDa den cuoi tuyen Dai lo Thang Long — quay lai diem xuat phat Cau vuot Me Tri...`n"
            $step = 0
        }

        Start-Sleep -Milliseconds ([int]($IntervalSeconds * 1000))
    }
} finally {
    Write-Host "`nDa dung mo phong GPS."
}
