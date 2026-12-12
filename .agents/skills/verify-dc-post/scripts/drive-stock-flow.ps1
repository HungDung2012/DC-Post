#requires -Version 5.1
# Journey: admin creates a warehouse and a product, staff imports stock; UI, network, console and DB agree.
# Run on a fresh verification stack (scripts\launch.ps1).
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\common.ps1"
. "$PSScriptRoot\cdp.ps1"

$code = 'VRF-' + (Get-Date -Format 'HHmmssfff')
$whName = "Kho Verify $code"
$prodName = "San pham verify $code"

function Wait-ForProof([scriptblock]$Condition, [string]$Message, [switch]$VerboseTree) {
  $deadline = (Get-Date).AddSeconds(10)
  do {
    Update-Snapshot -VerboseTree:$VerboseTree | Out-Null
    $ready = & $Condition
    if (-not $ready) { Start-Sleep -Milliseconds 250 }
  } until ($ready -or (Get-Date) -ge $deadline)
  Assert-That $ready $Message
}

function Test-RowCells([string[]]$Cells) {
  $rows = $script:Snapshot -split '(?m)^[ \t]*uid=\S+ row\b[^\r\n]*\r?\n'
  foreach ($row in ($rows | Select-Object -Skip 1)) {
    $values = @([regex]::Matches($row, '(?m)^[ \t]*uid=\S+ cell "([^"]*)"') | ForEach-Object { $_.Groups[1].Value })
    $missing = @($Cells | Where-Object { $values -cnotcontains $_ })
    if ($missing.Count -eq 0) { return $true }
  }
  return $false
}

try {
  $ev = Start-Journey 'stock-flow'

  Open-Url "$WebUrl/#kho"
  Assert-That (Test-Text 'Cần phiên truy cập hợp lệ') 'no session: app asks for an access session'
  Save-Shot 'no-session' | Out-Null

  Invoke-Click 'button' 'Phiên truy cập'
  Invoke-Click 'button' 'ADMIN #1'
  Wait-ForProof { Test-Present 'button' 'Thêm kho' } 'ADMIN sees the "Thêm kho" button'

  Invoke-Click 'button' 'Thêm kho'
  Set-Field 'textbox' 'Tên kho' $whName
  Set-Field 'textbox' 'Địa chỉ' '1 Duong Verify, Ha Noi'
  Save-Shot 'warehouse-form' | Out-Null
  Invoke-Click 'button' 'Xác nhận'
  Wait-ForProof { Test-Text $whName } "warehouse '$whName' is listed in the UI"
  $whId = Invoke-Sql "select warehouse_id from warehouses where warehouse_name='$whName'"
  Assert-That ($whId -match '^\d+$') "warehouse row exists in DB (id=$whId)"
  Save-Shot 'warehouse-created' | Out-Null

  Invoke-Click 'link' 'Sản phẩm'
  Invoke-Click 'button' 'Thêm sản phẩm'
  Set-Field 'textbox' 'Mã sản phẩm' $code
  Set-Field 'textbox' 'Tên sản phẩm' $prodName
  Set-Field 'spinbutton' 'Đơn giá' '125000'
  Save-Shot 'product-form' | Out-Null
  Invoke-Click 'button' 'Xác nhận'
  Wait-ForProof { Test-Text $code } "product '$code' is listed in the UI"
  $productId = Invoke-Sql "select product_id from products where product_code='$code'"
  Assert-That ($productId -match '^\d+$') "product row exists in DB (id=$productId)"
  Save-Shot 'product-created' | Out-Null

  # Seed the staff authorization prerequisite in the isolated PostgreSQL service.
  $fixture = Invoke-Compose exec -T postgres psql -U postgres -d dc_post -v ON_ERROR_STOP=1 -qtAc `
    "insert into warehouse_staff (warehouse_id, user_id) values ($whId, 22) returning warehouse_id || ':' || user_id"
  if ($LASTEXITCODE -ne 0) { throw 'Seeding the warehouse access fixture failed' }
  Save-Text 'warehouse-staff-fixture' "warehouse_id:user_id=$fixture" | Out-Null

  Invoke-Click 'button' 'Phiên truy cập'
  Invoke-Click 'button' 'STAFF #22'
  Invoke-Click 'link' 'Tồn kho & Lịch sử'
  $importButton = '(?m)^\s*uid=\S+ button "Nhập kho"'
  Assert-That ($script:Snapshot -match ($importButton + '[^\r\n]*\bdisabled\b')) 'STAFF cannot import before selecting a warehouse'
  Wait-ForProof { Test-Present 'option' "$whName · #$whId" } 'the new warehouse is available to select'
  Select-Option 'Kho / Bưu cục' "$whName · #$whId"
  Assert-That ($script:Snapshot -match ($importButton + '(?![^\r\n]*\bdisabled\b)')) 'STAFF can import after selecting a warehouse'
  Wait-ForProof { Test-Text 'Không tìm thấy hàng tồn kho.' } 'STAFF can load the new warehouse inventory before import'
  Save-Shot 'warehouse-selected' | Out-Null
  Invoke-Click 'button' 'Nhập kho'
  Set-Field 'spinbutton' 'Mã sản phẩm 1' "$productId"
  Set-Field 'spinbutton' 'Số lượng 1' '25'
  Save-Shot 'import-form' | Out-Null
  Invoke-Click 'button' 'Xác nhận'
  Wait-ForProof { (Test-Present 'table' 'Hàng tồn kho') -and (Test-RowCells @($code, $prodName, '25')) } `
    "stock table shows quantity 25 on the row for $code" -VerboseTree
  Save-Text 'stock-table' $script:Snapshot | Out-Null
  Save-Shot 'stock-after-import' | Out-Null

  $qty = Invoke-Sql "select quantity from inventory where warehouse_id=$whId and product_id=$productId"
  $tx = Invoke-Sql "select transaction_type||':'||quantity||':'||performed_by from inventory_transactions where warehouse_id=$whId and product_id=$productId"
  Save-Text 'postgres' "warehouse_id=$whId`nproduct_id=$productId`nproduct_code=$code`ninventory.quantity=$qty`ninventory_transactions (type:quantity:performed_by)=$tx" | Out-Null
  Assert-That ($qty -eq '25') "inventory row quantity = 25 in DB (got '$qty')"
  Assert-That ($tx -eq 'IMPORT:25:22') "inventory_transactions has IMPORT:25 by user 22 (got '$tx')"

  Invoke-Click 'tab' 'Lịch sử ra/vào kho'
  Wait-ForProof {
    (Test-Present 'table' 'Lịch sử ra/vào kho') -and (Test-RowCells @($whName, "$prodName $code", 'Nhập kho', '+25', '#22'))
  } 'history shows the same warehouse and product with an import of +25 by #22' -VerboseTree
  Save-Text 'history-table' $script:Snapshot | Out-Null
  Save-Shot 'history' | Out-Null

  $net = Get-Network
  Save-Text 'network' $net | Out-Null
  Assert-That ($net -notmatch '\[[45]\d\d\]') 'no HTTP 4xx/5xx in browser network requests'
  Assert-That ($net -match '(?m)^reqid=\d+ POST \S+/api/v1/inventory/import \[2\d\d\]') 'POST /api/v1/inventory/import succeeded'
  $con = Get-ConsoleErrors
  Save-Text 'console-errors' $con | Out-Null
  Assert-That ($con -match '(?m)^<no console messages found>$' -and $con -notmatch '(?m)^msgid=') 'no console errors'

  Write-Host "[journey] PASS  evidence: $ev"
} finally { Stop-Journey }
