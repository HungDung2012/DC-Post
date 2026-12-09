# Customer-Service Integration Implementation Plan (Backend Go)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:test-driven-development` and `superpowers:verification-before-completion` for every task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the 4 agreed integration bridges between `manager-product-and-warehouse` (Go) and `Customer-service` (Java) — public drop-off post offices, public allowlisted tracking, idempotent customer parcel submit/lookup/cancel with unified staff scanning, and customer dashboard shipment summary — strictly within the 2 Visual Paradigm modules (`quanlydonhang` + `quanlykho`).

**Architecture:** Extend `warehouses` with `is_drop_off` and `shipments` with nullable `order_id` + `source_type` (`ORDER` | `CUSTOMER_PARCEL`) + `external_customer_id`, backed by two lightweight auxiliary tables (`customer_parcel_details` and `shipment_idempotency_records`) with zero SQL `FOREIGN KEY` or `CHECK` constraints. Expose unauthenticated read-only endpoints under `/api/v1/public/*` and service-to-service endpoints protected by `X-API-Key` (`INTERNAL_API_KEY`) under `/api/v1/internal/*`, leaving all existing JWT-authenticated `/api/v1/*` endpoints backward compatible.

**Tech Stack:** Go 1.24, Gin, pgx/v5, PostgreSQL 16 (`golang-migrate`), standard `testing` + `httptest`.

**Spec:** [00_Project_Context_And_Scope_Guard.md](./00_Project_Context_And_Scope_Guard.md)

## Global Constraints

- **Scope Boundary:** ONLY modify files inside `manager-product-and-warehouse/` (Backend Go, SQL migrations, config, `.env.example`, `docker-compose.yml`, `docs/04_API_Specification.md`). Do NOT modify `frontend/`, `Customer-service/`, or `admin-service/`.
- **Visual Paradigm Guard:** Strictly NO Shipper module (`shippers`, role `SHIPPER`, `/shipper/*`), NO User/Auth/Shop CRUD, NO VNPay/Pricing.
- **Database Rules:** NO `FOREIGN KEY`, NO `REFERENCES`, and NO `CHECK` constraints in any `.sql` migration file. Only `PRIMARY KEY`, `UNIQUE`, and `NOT NULL`. Enforce all integrity and state transitions in `internal/usecase/`.
- **Backward Compatibility:** All existing unit tests (`go test ./...`) and existing `/api/v1/*` JWT endpoints MUST keep passing without breaking signatures or response contracts.
- **TDD Mandatory:** Write failing unit tests FIRST, verify failure, implement minimal code, verify PASS.

## Review Focus

1. **Public Tracking PII & Internal Data Leak:** `GET /api/v1/public/shipments/tracking/:tracking_code` MUST NEVER serialize `scanned_by`, `shipper_id`, `order_id`, `shipment_id`, `customer_id`, `cod_amount`, or sender/recipient contact info — pinned by JSON field-level assertions in Part 2.
2. **Timeout Retry & Idempotency Conflict:** Submitting the same `tracking_code` + same `Idempotency-Key` + identical payload MUST return `CONFIRMED` without creating a second shipment; same key or same `tracking_code` with a different payload MUST return `409 ERR_DUPLICATE_CODE` / `REJECTED` — pinned in Part 3.
3. **Cancellation Race & Post-Dispatch Rejection:** Cancelling a `CUSTOMER_PARCEL` shipment MUST lock the shipment row (`FOR UPDATE`), succeed (`CONFIRMED`) ONLY when status is `CREATED`, and return `REJECTED` once status is `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, or `RETURNED` — pinned in Part 3.
4. **Unified Staff Scanning Without Order/Stock Crash:** Scanning a `CUSTOMER_PARCEL` shipment (`order_id == nil`) with `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, or `RETURNED` MUST NOT dereference `OrderID`, MUST NOT touch `orders`, `payments`, or `inventory`, and MUST still enforce `STAFF` warehouse access — pinned in Part 3.
5. **Internal API Key Security:** Missing, empty, or wrong `X-API-Key` header (or unconfigured `INTERNAL_API_KEY`) MUST fail closed with `401 ERR_UNAUTHORIZED` using constant-time comparison (`subtle.ConstantTimeCompare`) — pinned in Part 1.

---

## Part 1: Migration `000004`, Config `INTERNAL_API_KEY` & Internal Auth Middleware

**Files:**
- Create: `manager-product-and-warehouse/migrations/000004_customer_integration.up.sql`
- Create: `manager-product-and-warehouse/migrations/000004_customer_integration.down.sql`
- Modify: `manager-product-and-warehouse/config/config.go`
- Modify: `manager-product-and-warehouse/config/config_test.go`
- Create: `manager-product-and-warehouse/internal/delivery/http/middleware/internal_auth_middleware.go`
- Create: `manager-product-and-warehouse/internal/delivery/http/middleware/internal_auth_middleware_test.go`

**Interfaces:**
- Produces:
  - `config.Config.InternalAPIKey string` (loaded from `INTERNAL_API_KEY`, optional in config so existing setups don't crash on startup, fail-closed in middleware when empty).
  - `middleware.InternalAPIKeyAuth(expectedKey string) gin.HandlerFunc` (validates `X-API-Key` header with `crypto/subtle.ConstantTimeCompare`, aborts with `apperror.ErrUnauthorized` on empty expectedKey or mismatch).

- [ ] **Step 1: Write migration `000004_customer_integration.up.sql` and `.down.sql`**
  - `up.sql` (strictly NO `FOREIGN KEY`, NO `REFERENCES`, NO `CHECK`):
    1. `ALTER TABLE warehouses ADD COLUMN is_drop_off BOOLEAN NOT NULL DEFAULT TRUE;`
    2. `ALTER TABLE shipments ALTER COLUMN order_id DROP NOT NULL;`
    3. `ALTER TABLE shipments ADD COLUMN source_type VARCHAR(32) NOT NULL DEFAULT 'ORDER', ADD COLUMN external_customer_id BIGINT NULL, ADD COLUMN pickup_method VARCHAR(32) NULL, ADD COLUMN drop_off_warehouse_id INTEGER NULL, ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();`
    4. `CREATE INDEX idx_shipments_ext_customer_created ON shipments (external_customer_id, created_at DESC);`
    5. `INSERT INTO shipment_statuses (status_code, status_name) VALUES ('DELIVERY_FAILED', 'Giao thất bại'), ('CANCELLED', 'Đã hủy') ON CONFLICT (status_code) DO NOTHING;`
    6. `CREATE TABLE customer_parcel_details (shipment_id INTEGER PRIMARY KEY, sender_name VARCHAR(255) NOT NULL, sender_phone VARCHAR(50) NOT NULL, sender_address TEXT NOT NULL, recipient_name VARCHAR(255) NOT NULL, recipient_phone VARCHAR(50) NOT NULL, recipient_address TEXT NOT NULL, weight_kg DECIMAL(10, 3) NOT NULL DEFAULT 0, length_cm DECIMAL(10, 2) NOT NULL DEFAULT 0, width_cm DECIMAL(10, 2) NOT NULL DEFAULT 0, height_cm DECIMAL(10, 2) NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '', items_json JSONB NOT NULL DEFAULT '[]'::jsonb, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());`
    7. `CREATE TABLE shipment_idempotency_records (record_id SERIAL PRIMARY KEY, operation_type VARCHAR(32) NOT NULL, tracking_code VARCHAR(255) NOT NULL, idempotency_key VARCHAR(128) NOT NULL, payload_hash VARCHAR(64) NOT NULL, outcome VARCHAR(32) NOT NULL, reason TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), CONSTRAINT uq_shipment_idemp_op_track_key UNIQUE (operation_type, tracking_code, idempotency_key));`
    8. `CREATE INDEX idx_shipment_idemp_lookup ON shipment_idempotency_records (operation_type, tracking_code, idempotency_key);`
  - `down.sql`: cleanly drops the 2 tables, deletes `DELIVERY_FAILED`/`CANCELLED` statuses, drops added columns/indexes, and restores `order_id NOT NULL`.

- [ ] **Step 2: Write failing tests for `config.Config.InternalAPIKey` and `middleware.InternalAPIKeyAuth`**
  - In `config/config_test.go`: verify `INTERNAL_API_KEY` loads from env and `.env`, defaults to empty string when unset.
  - In `internal_auth_middleware_test.go`: test missing header -> `401`, wrong key -> `401`, empty configured key -> `401` (fail closed), exact matching `X-API-Key` -> `200` + calls next handler.

- [ ] **Step 3: Run tests to verify failure**
  - Run: `go test ./config/... ./internal/delivery/http/middleware/... -v`

- [ ] **Step 4: Implement `Config.InternalAPIKey` and `middleware.InternalAPIKeyAuth`**

- [ ] **Step 5: Run tests to verify pass**
  - Run: `go test ./config/... ./internal/delivery/http/middleware/... -v`

---

## Part 2: Public Drop-off Warehouses & Public Allowlisted Tracking

**Files:**
- Modify: `manager-product-and-warehouse/internal/domain/warehouse.go`
- Modify: `manager-product-and-warehouse/internal/domain/repository.go`
- Modify: `manager-product-and-warehouse/internal/dto/warehouse_dto.go`
- Modify: `manager-product-and-warehouse/internal/dto/shipment_dto.go`
- Modify: `manager-product-and-warehouse/internal/repository/postgres/warehouse_repository.go`
- Modify: `manager-product-and-warehouse/internal/usecase/warehouse_usecase.go`
- Modify: `manager-product-and-warehouse/internal/usecase/warehouse_usecase_test.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase_test.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/warehouse_handler.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/warehouse_handler_test.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler_test.go`

**Interfaces:**
- Produces:
  - `domain.Warehouse.IsDropOff bool`
  - `domain.WarehouseRepository.ListDropOffWarehouses(ctx context.Context) ([]domain.Warehouse, error)`
  - `dto.WarehouseReq.IsDropOff *bool` (nil defaults to `true`), `dto.WarehouseResponse.IsDropOff bool`, `dto.DropOffWarehouseResponse{WarehouseID int, WarehouseName string, Address string}`
  - `WarehouseUsecase.ListDropOffWarehouses(ctx context.Context) ([]dto.DropOffWarehouseResponse, error)`
  - `WarehouseHandler.ListDropOffWarehouses(c *gin.Context)`
  - `dto.PublicTrackingEventResponse{StatusCode string, StatusName string, Area string, OccurredAt time.Time}`
  - `dto.PublicShipmentTrackingResponse{TrackingCode string, CurrentStatus string, CurrentStatusName string, UpdatedAt time.Time, DeliveredAt *time.Time, CurrentWarehouse *dto.PublicWarehouseLocation, Events []dto.PublicTrackingEventResponse}`
  - `ShipmentUsecase.GetPublicTracking(ctx context.Context, trackingCode string) (dto.PublicShipmentTrackingResponse, error)`
  - `ShipmentHandler.GetPublicTracking(c *gin.Context)`

- [ ] **Step 1: Write failing unit tests for drop-off warehouses and public tracking**
  - `warehouse_usecase_test.go`: `CreateWarehouse` defaults `IsDropOff=true` when omitted, honors `false` when set; `ListDropOffWarehouses` returns only `is_drop_off = true` without requiring an `Actor`.
  - `shipment_usecase_test.go`: `GetPublicTracking` returns allowlisted fields for both `ORDER` and `CUSTOMER_PARCEL` shipments, maps warehouse name/address to `Area`, returns `ErrResourceNotFound` for unknown code, `ErrInvalidRequest` for blank code.
  - `shipment_handler_test.go`: marshal response JSON of `GetPublicTracking` and assert forbidden keys (`scanned_by`, `shipper_id`, `order_id`, `shipment_id`, `customer_id`, `cod_amount`, `recipient_phone`, `sender_phone`) are ABSENT.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `go test ./internal/usecase/... ./internal/delivery/http/handler/... -v`

- [ ] **Step 3: Implement `is_drop_off` across domain/dto/postgres repo/usecase/handler and `GetPublicTracking` across dto/usecase/handler**
  - Ensure `GetPublicTracking` does NOT query `orders` or require `Actor` — works for any shipment in `shipments`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `go test ./internal/usecase/... ./internal/delivery/http/handler/... ./internal/repository/postgres/... -v`

---

## Part 3: Internal Customer Parcel Submit / Lookup / Cancel & Unified Staff Scan

**Files:**
- Modify: `manager-product-and-warehouse/internal/domain/shipment.go`
- Modify: `manager-product-and-warehouse/internal/domain/repository.go`
- Modify: `manager-product-and-warehouse/internal/dto/shipment_dto.go`
- Modify: `manager-product-and-warehouse/internal/repository/postgres/shipment_repository.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase_test.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler_test.go`

**Interfaces:**
- Produces:
  - `domain.ShipmentStatusDeliveryFailed = "DELIVERY_FAILED"`, `domain.ShipmentStatusCancelled = "CANCELLED"`
  - `domain.ShipmentSourceOrder = "ORDER"`, `domain.ShipmentSourceCustomerParcel = "CUSTOMER_PARCEL"`
  - `domain.OperationSubmit = "SUBMIT"`, `domain.OperationCancel = "CANCEL"`
  - `domain.OutcomeConfirmed = "CONFIRMED"`, `domain.OutcomeRejected = "REJECTED"`
  - `domain.Shipment` updated with `OrderID *int`, `SourceType string`, `ExternalCustomerID *int64`, `PickupMethod string`, `DropOffWarehouseID *int`, `CreatedAt time.Time`, `UpdatedAt time.Time`.
  - `domain.CustomerParcelDetail`, `domain.ShipmentIdempotencyRecord`.
  - `domain.ShipmentRepository` extended with:
    - `GetByTrackingCodeForUpdate(ctx context.Context, trackingCode string) (*domain.Shipment, error)`
    - `CreateParcelDetail(ctx context.Context, detail *domain.CustomerParcelDetail) error`
    - `GetIdempotencyRecord(ctx context.Context, opType, trackingCode, key string) (*domain.ShipmentIdempotencyRecord, error)`
    - `CreateIdempotencyRecord(ctx context.Context, rec *domain.ShipmentIdempotencyRecord) error`
  - `ShipmentUsecase` methods:
    - `SubmitCustomerParcel(ctx context.Context, idempotencyKey string, req dto.CustomerParcelSubmitReq) (dto.CustomerParcelOperationResp, error)`
    - `LookupCustomerParcel(ctx context.Context, trackingCode string) (dto.CustomerParcelLookupResp, error)`
    - `CancelCustomerParcel(ctx context.Context, trackingCode, idempotencyKey string, req dto.CustomerParcelCancelReq) (dto.CustomerParcelOperationResp, error)`
    - `LookupCancellation(ctx context.Context, trackingCode, requestKey string) (dto.CancellationLookupResp, error)`
    - `GetInternalTracking(ctx context.Context, trackingCode string) (dto.PublicShipmentTrackingResponse, error)`
  - `ShipmentHandler` methods for all 5 endpoints above.

- [ ] **Step 1: Write failing unit tests for Customer Parcel lifecycle and Unified Scan**
  - `SubmitCustomerParcel`:
    - Valid `HOME_PICKUP` and `DROP_OFF` (validates `drop_off_warehouse_id` exists and `is_drop_off == true`; rejects non-drop-off warehouse with `ErrInvalidRequest`).
    - Creates `CUSTOMER_PARCEL` shipment (`OrderID == nil`), initial `CREATED` tracking event (`ScannedBy == 0`), parcel detail, and `SUBMIT` idempotency record — touches ZERO inventory/order repositories.
    - Replay same `tracking_code` + same `Idempotency-Key` + identical payload -> returns `CONFIRMED` without creating duplicate.
    - Replay same `tracking_code` + same `Idempotency-Key` + different payload -> returns `ErrDuplicateCode`.
    - Duplicate `tracking_code` with different `Idempotency-Key` -> returns `ErrDuplicateCode`.
  - `LookupCustomerParcel`: returns `FOUND` (with `shipment_id`, `current_status`, `updated_at`) or `NOT_FOUND` (HTTP 200 with `status: "NOT_FOUND"`).
  - `CancelCustomerParcel` & `LookupCancellation`:
    - `CREATED` shipment -> locks row, transitions to `CANCELLED`, creates `CANCELLED` tracking event + `CANCEL` idempotency record (`CONFIRMED`).
    - Replay same `Idempotency-Key` -> returns `CONFIRMED`.
    - Already `IN_TRANSIT` / `OUT_FOR_DELIVERY` / `DELIVERED` / `DELIVERY_FAILED` / `RETURNED` -> records/returns `REJECTED` (does not mutate shipment).
    - `LookupCancellation` returns `CONFIRMED`, `REJECTED`, or `NOT_FOUND`.
  - Unified `ScanTrackingEvent`:
    - Scanning `CUSTOMER_PARCEL` (`OrderID == nil`) with `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `RETURNED` succeeds without touching `orders`, `payments`, or `inventory`; enforces `STAFF` warehouse access; rejects scanning a `CANCELLED` shipment (`ErrInvalidStatusTransition`).
    - Scanning `ORDER` shipment continues to work identically (including `DELIVERED` -> COD paid, `RETURNED` -> restock, plus `DELIVERY_FAILED` without restocking until `RETURNED`).

- [ ] **Step 2: Run tests to verify failure**
  - Run: `go test ./internal/domain/... ./internal/usecase/... ./internal/delivery/http/handler/... -v`

- [ ] **Step 3: Implement domain, repository, usecase, and handler changes**
  - Keep `OrderUsecase` and existing `ShipmentUsecase.CreateShipment` / `GetShipmentByTrackingCode` clean with `*int` `OrderID`.

- [ ] **Step 4: Run tests to verify pass**
  - Run: `go test ./... -v`

---

## Part 4: Customer Dashboard Summary, Router/Main Wiring & Docs Verification

**Files:**
- Modify: `manager-product-and-warehouse/internal/domain/shipment.go`
- Modify: `manager-product-and-warehouse/internal/domain/repository.go`
- Modify: `manager-product-and-warehouse/internal/dto/shipment_dto.go`
- Modify: `manager-product-and-warehouse/internal/repository/postgres/shipment_repository.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase.go`
- Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase_test.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/handler/shipment_handler_test.go`
- Modify: `manager-product-and-warehouse/internal/delivery/http/router.go`
- Modify: `manager-product-and-warehouse/cmd/api/main.go`
- Modify: `manager-product-and-warehouse/.env.example`
- Modify: `manager-product-and-warehouse/docker-compose.yml`
- Modify: `manager-product-and-warehouse/docs/04_API_Specification.md`

**Interfaces:**
- Produces:
  - `domain.ShipmentRepository.CountByExternalCustomerStatus(ctx context.Context, customerID int64, from, before *time.Time) (map[string]int64, error)`
  - `dto.CustomerDashboardSummaryResp{CustomerID int64, From *time.Time, Before *time.Time, Total int64, Created int64, InTransit int64, Delivered int64, Failed int64, Cancelled int64, CountsByStatus map[string]int64}`
  - `ShipmentUsecase.GetCustomerShipmentSummary(ctx context.Context, customerID int64, fromStr, beforeStr string) (dto.CustomerDashboardSummaryResp, error)`
  - `ShipmentHandler.GetCustomerShipmentSummary(c *gin.Context)`
  - `delivery.NewRouter(jwtSecret, internalAPIKey string, products, warehouses, orders, shipments)` wiring:
    - Public group `/api/v1/public`: `GET /warehouses/drop-off`, `GET /shipments/tracking/:tracking_code`
    - Internal group `/api/v1/internal` (`middleware.InternalAPIKeyAuth(internalAPIKey)`):
      - `POST /shipments/submissions`
      - `GET /shipments/submissions/:tracking_code`
      - `POST /shipments/submissions/:tracking_code/cancel`
      - `GET /shipments/submissions/:tracking_code/cancellations/:request_key`
      - `GET /shipments/tracking/:tracking_code`
      - `GET /customers/:customer_id/shipments/summary`

- [ ] **Step 1: Write failing tests for `GetCustomerShipmentSummary` and router integration**
  - Verify status grouping: `in_transit = IN_TRANSIT + OUT_FOR_DELIVERY`, `delivered = DELIVERED`, `failed = DELIVERY_FAILED + RETURNED`, `cancelled = CANCELLED`, `created = CREATED`, `total = sum of all`.
  - Verify RFC3339 `from` / `before` parsing and `from >= before` rejection (`ErrInvalidRequest`).
  - Verify `customer_id <= 0` returns `ErrInvalidRequest`.
  - Verify router route tests: public routes work without JWT; internal routes reject missing/bad `X-API-Key` with `401` and accept valid `X-API-Key`.

- [ ] **Step 2: Run tests to verify failure**
  - Run: `go test ./internal/usecase/... ./internal/delivery/http/... -v`

- [ ] **Step 3: Implement summary repo/usecase/handler, wire `router.go` + `cmd/api/main.go`, update `.env.example`, `docker-compose.yml`, and `docs/04_API_Specification.md`**

- [ ] **Step 4: Full Verification Gate**
  - Run `go test ./... -v` inside `manager-product-and-warehouse/` -> MUST PASS 100%.
  - Run `go build ./cmd/api` inside `manager-product-and-warehouse/` -> MUST SUCCEED with zero errors.
  - Audit `migrations/000004_customer_integration.up.sql` -> MUST contain ZERO `FOREIGN KEY`, `REFERENCES`, or `CHECK`.
  - Audit `git status` -> MUST have ZERO changes outside `manager-product-and-warehouse/` (other than `AGENTS.md` already updated) and ZERO changes inside `manager-product-and-warehouse/frontend/`.
