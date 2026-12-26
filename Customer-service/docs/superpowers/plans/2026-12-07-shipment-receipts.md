# Shipment Receipts Implementation Plan

> **For agentic workers:** Use executing-plans to implement this plan task by task with test-driven-development.

**Goal:** Display a saved shipment receipt after creation and from shipment details, with a tracking-code QR, PDF download and printing through the PDF viewer.

**Architecture:** Reuse the existing authenticated detail API and account-scoped query cache. Share one receipt component and one data/PDF builder. Generate QR and PDF locally; lazy-load PDF dependencies and bundled Vietnamese-capable Roboto fonts.

**Tech Stack:** React, TypeScript, qrcode 1.5.4, pdfmake 0.2.20, Node test runner, Playwright.

**Spec:** ../../shipment-receipts.md

## Global Constraints

- Changes limited to Customer-service and the explicitly authorized Scope Guard exception.
- QR contains the exact trackingCode; no URL or personal information.
- Total is saved shippingFee. Declared values are already per-line totals.
- No changes to payment flows, backend, databases or tax invoicing.
- Tests live in Customer-service/test; use existing checkout on feature/develop.

## Review Focus

- Vietnamese diacritics survive PDF generation and text extraction.
- Long addresses, notes and item lists wrap and paginate without losing rows.
- PDF failure and popup blocking preserve the shipment and allow retries.
- Reload/reopening obtains the owner's saved shipment, not an editable form.
- Cancelled/unpaid shipments never imply successful payment on their receipt.

### Task 1: Receipt data, QR and PDF

**Files:** Create client/src/features/shipments/receipt.ts; test/frontend/shipment-receipt.test.mjs; test/frontend/fixtures/shipment-receipt.mjs. Modify client/package.json and package-lock.json.

**Interfaces:** Consumes ShipmentDetail['shipment']. Produces receiptQr(trackingCode): Promise<string>, receiptDocument(shipment, qr): TDocumentDefinitions, receiptFilename(trackingCode): string, receiptPdf(shipment, qr): Promise<Blob>.

- [x] Write failing tests for exact QR decoding, Vietnamese PDF text, totals, cancellation, safe filenames and multi-page item lists.
- [x] Run npm test; confirm failure from missing receipt module.
- [x] Implement shared document builder, QR and lazy PDF/font loader.
- [x] Run npm test; confirm all tests pass.

### Task 2: Receipt preview and create/detail integration

**Files:** Create client/src/features/shipments/ShipmentReceipt.tsx and shipment-receipt.module.css. Modify pages/CreateShipmentPage.tsx, pages/ShipmentDetailPage.tsx. Create test/frontend/receipt-browser.mjs.

**Interfaces:** Consumes Task 1 exports. Produces ShipmentReceipt({shipment}) and CreatedShipmentReceipt({id,accountId}) with saved-data loading and retries.

- [x] Write browser checks for reopening receipt, PDF download, popup, responsive layout and failed detail retry; run to see missing controls fail.
- [x] Build reusable preview and export actions; integrate after create success and in details.
- [x] Run browser checks, npm test and npm run build.

### Task 3: Review and verification

- [x] Request one focused independent review of the final diff and requirements; resolve material findings.
- [x] Run fresh npm test, npm run build, receipt browser checks and go test ./... in manager-product-and-warehouse.
- [x] Record results here and report any remaining limitations.

## Execution record

- Approval: user authorized Customer-service scope and corrected QR to raw trackingCode.
- Pre-flight interfaces: Task 2 consumes the same ShipmentDetail snapshot and QR/PDF exports from Task 1; no conflicts.
- Baseline: Customer frontend 11/11 tests pass. Go cache under the default user directory is inaccessible in sandbox; rerunning with a temporary GOCACHE.
- RED: missing receipt.ts failed the unit suite; missing receipt controls failed the initial browser check.
- GREEN: QR decode, Vietnamese PDF text, fees/declared totals, cancellation, pagination and filenames pass. Browser checks cover details, downloads, print target, popup blocking, mobile/XSS text escaping and create-success/detail-failure retry using saved data.
- Review identified truncation for an allowed 487-character multiline item note with dontBreakRows enabled. Added a regression test (failed for missing ENDNOTE), removed the row restriction, then 17/17 tests passed. Focused follow-up review confirmed the fix and no remaining material findings.
- Browser harness corrections: fee quote amount must be a number (existing API contract); Base UI renders the navigation anchor with button semantics. No production changes were required for either harness issue.
- Final verification: npm test 17 passed / 0 failed; npm run build passed TypeScript and production bundling; npm run test:receipts:browser passed all checks against the production preview at port 5175; go test ./... passed all packages; git diff --check passed.
- Build reports the PDF engine and font chunks above 500 kB; both remain dynamically imported only when exporting. Native OS printing is handled by the user's PDF viewer; headless checks validate the PDF target rather than driving an OS print dialog. No live backend or payment interactions were used in browser checks.
