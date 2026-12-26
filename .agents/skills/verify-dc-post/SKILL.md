---
name: verify-dc-post
description: "Verify the DC-Post warehouse and order-management web UI through Chrome DevTools on an isolated Docker stack. Use for browser journeys, PostgreSQL side-effect checks, and evidence capture for warehouses, products, stock, or shipment tracking."
---

# Verify DC-Post

Drive the standalone DC-Post frontend in `manager-product-and-warehouse/frontend/`. Use [the feature map](features/README.md) to choose the user path and its preconditions. Run commands from the repository root in Windows PowerShell 5.1 or later.

## Launch

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .agents/skills/verify-dc-post/scripts/launch.ps1
```

Requires running Docker Desktop with Linux containers and Compose v2. The launcher builds the API and frontend from the checkout and starts the `dcpost-verify` project with its own `dcpost-verify-net` network and PostgreSQL volume. The published ports are web `http://localhost:13000`, API `http://localhost:18082`, and PostgreSQL `localhost:15432`. The base Compose file is layered with `compose.verify.yml` and `verify.env`. The verification settings enable the built-in access presets with a disposable signing key.

Compose runs migrations on a fresh volume before starting the API. `[launch] READY` means that the API health endpoint, the frontend SPA, and the frontend health proxy respond. Run Doctor before driving. Use Cleanup to reset test data before starting a new full proof, and run one verification stack at a time.

## Doctor

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .agents/skills/verify-dc-post/scripts/doctor.ps1
```

The read-only check expects the verification containers and ports, the built API and frontend images, working API and proxy health, migrated PostgreSQL, and a working fixture session. The protected products route also returns `401` without a token. Require `[doctor] healthy` and exit code 0 before opening the browser. After changes to the checkout, run Launch to rebuild before Doctor.

## Drive

Requires Chrome, Node.js, and the global `chrome-devtools-mcp` npm package with `chrome-devtools` on PATH. Follow [the CLI installation guide](../chrome-devtools-cli/references/installation.md) if needed.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .agents/skills/verify-dc-post/scripts/drive-stock-flow.ps1
```

Keep the entire journey in one PowerShell process. The script starts a dedicated headless Chrome session and stops it in `finally`. It opens `/#kho`, checks the access prompt, chooses `Phiên truy cập` → `ADMIN #1`, creates a warehouse and product through their forms, and prepares warehouse access for `STAFF #22` in the disposable DB. It then switches to `STAFF #22`, opens `/#ton-kho`, selects the new warehouse by its displayed name and ID in `Kho / Bưu cục`, and submits `Nhập kho` with quantity `25`. A passing run verifies the corresponding rows in both UI tabs and both PostgreSQL tables, a successful import request, and zero HTTP 4xx/5xx or browser console errors. Require `[journey] PASS` and exit code 0.

## Evidence

The script prints the run directory under `manager-product-and-warehouse/.verify/evidence/`. Each `*-stock-flow` run keeps PNGs of the key form inputs and resulting screens, accessibility snapshots of the stock and history tables, PostgreSQL results, network requests, and the error-level console log. An assertion failure saves a screenshot and snapshot.

Capture the action and the resulting state via the actual UI. Confirm storage effects through read-only SQL against the verification DB. The one fixture write gives the staff preset access to the newly created warehouse before stock work starts. Warehouse and product creation and the stock import all run through the visible UI. For other mapped paths, record the entry point, the command and outcome, and any failing precondition. Use disposable local dependencies and test records for integrated paths.

## Cleanup

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .agents/skills/verify-dc-post/scripts/cleanup.ps1
```

Run after successful and failed attempts. Removes the `dcpost-verify` containers, network, and DB volume. The browser helper stops its own Chrome session. Check the reported evidence directory after cleanup and confirm the screenshots and logs are still present.

## Helpers

- `launch.ps1 [-TimeoutSec 240]` builds and waits for readiness. `doctor.ps1` checks the running stack. `drive-stock-flow.ps1` runs the browser proof. `cleanup.ps1` removes disposable state. Use the commands above for the entry points.
- Dot-source `common.ps1` for verification URLs and Compose wrappers. `Invoke-Compose ps -a`, `Invoke-Compose logs --tail 40 api migrate`, and `Invoke-Sql 'select count(*) from inventory'` inspect the isolated stack.
- Dot-source `cdp.ps1` after `common.ps1`. Use `Start-Journey` and `Stop-Journey` to manage the browser, `Open-Url` to navigate, and `Update-Snapshot` to refresh the accessibility tree. `Get-Uid`, `Test-Present`, and `Test-Text` inspect visible controls and text. `Invoke-Click` and `Set-Field` resolve a fresh UID by role and accessible name. `Select-Option 'Kho / Bưu cục' "$whName · #$whId"` chooses an option by its exact displayed label and refreshes the snapshot.

```powershell
$scripts = '.agents/skills/verify-dc-post/scripts'
. (Join-Path $scripts 'common.ps1')
. (Join-Path $scripts 'cdp.ps1')
try {
    Start-Journey 'warehouse-list'
    Open-Url "$WebUrl/#kho"
    Invoke-Click 'button' 'Phiên truy cập'
    Invoke-Click 'button' 'ADMIN #1'
    Assert-That (Test-Present 'button' 'Thêm kho') 'ADMIN can open the warehouse form'
    Save-Shot 'warehouse-list'
    Save-Text 'warehouse-list' (Update-Snapshot)
    Save-Text 'network' (Get-Network)
    Save-Text 'console-errors' (Get-ConsoleErrors)
} finally {
    Stop-Journey
}
```

Use `Invoke-Cdp <command> ...` for other CLI commands in the same session. Pass `$script:Page` to page-scoped commands. In PowerShell 5.1, save new `.ps1` files containing Vietnamese labels as UTF-8 with BOM.

Use `/maintain-verification-skill` to update the map when user paths or prerequisites change.
