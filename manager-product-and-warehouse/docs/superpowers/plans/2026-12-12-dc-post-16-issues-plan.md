# DC-Post 16 Issues & Root Utility Scripts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:test-driven-development` and `superpowers:verification-before-completion`. Every phase is executed via `codex exec` using strict TDD (Red → Green → Refactor), followed by `gitnexus detect-changes`, diff review (`no-comments`), sequential tests across all affected services, and `chrome-devtools` UI verification.

**Goal:** Implement all 16 cross-service operational improvements from `manager-product-and-warehouse/docs/11_DC_Post_Issues.md` across `Customer-service`, `admin-service`, and `manager-product-and-warehouse` (excluding standalone warehouse UI), plus root-level `build-all` and isolated `start-all`/`stop-all` scripts.

**Architecture:**
- `Customer-service` (Spring Boot 3.5 / Java 21 / MySQL 8.4 / React 19) remains the single canonical owner of customer shipments, fees, payer (`SENDER`/`RECIPIENT`), COD, and sender/recipient map coordinates & detailed address notes.
- `admin-service` (Go 1.25 / Gin / GORM / PostgreSQL / Kafka / React 18 Ant Design) owns staff accounts, roles (`Admin`, `WarehouseStaff`, `Shipper`), shipper profiles, live GPS sharing state, and hosts the unified ShipFlow internal portal (`admin-service/frontend`).
- `manager-product-and-warehouse` (Go 1.24 / Gin / pgx / PostgreSQL) owns warehouses (including coordinates, address notes, `BRANCH`/`HUB` topology), inventory, operational shipment states, shipper offer/assignment matching, inter-warehouse transfer legs, and tracking scans, composing canonical customer fields via HTTP without duplicating financial tables.

**Tech Stack:** Go 1.24/1.25 (Gin, pgx, GORM, segmentio/kafka-go), Java 21 (Spring Boot 3.5, Flyway, MySQL), React 18/19, TypeScript, Ant Design 5, Tailwind CSS, Leaflet 1.9.4 + OpenStreetMap + Nominatim, Docker Compose, PowerShell.

**Spec:**
- `manager-product-and-warehouse/docs/00_Project_Context_And_Scope_Guard.md` (updated 12/12/2026)
- `manager-product-and-warehouse/docs/11_DC_Post_Issues.md`

## Global Constraints

- **NEVER modify `manager-product-and-warehouse/frontend/`** (retired standalone warehouse UI).
- **NO `FOREIGN KEY` (`REFERENCES`) and NO `CHECK` constraints** in any SQL migration under `manager-product-and-warehouse/migrations/`.
- **NO financial/COD/contact replica tables** in `manager-product-and-warehouse`; always compose canonical Customer fields in memory via `owner.Customer`.
- **NEVER run Maven (`mvn`) in parallel with Go (`go test`/`go build`) or npm (`npm run build`/`npm test`).**
- **Phone validation regex everywhere (Issue #3):** `^\d{9,15}$` (optional fields may be empty; required phone fields must match `^\d{9,15}$`).
- **TDD Iron Law:** Write failing unit tests FIRST, verify failure, implement minimal code, verify full suite pass.
- **GitNexus discipline:** Check impact before editing existing symbols; run `gitnexus detect-changes` after each phase.

## Review Focus

1. **Idempotency payload hash compatibility (`manager-product-and-warehouse` & `Customer-service`):** Adding optional fields (`shipping_payer`, `cod_amount`, lat/lng, address notes) must preserve existing default hash/backward-compatibility tests when optional fields are omitted.
2. **Last-Admin concurrency & multi-role safety (`admin-service`):** Protecting the last active Admin must cover `DeleteUser`, `UpdateUser` (role removal AND setting `status=inactive`), and `UpdateUserStatus`, counting only `status = 'active'` Admin accounts inside the transaction.
3. **GPS lifecycle race conditions (`admin-service`):** Stopping GPS on logout or manual stop must mark `is_sharing = false`, broadcast `shipper.location.stopped` to WebSocket clients, and ensure `CustomerShipmentLocation` returns `NO_LOCATION` instead of stale coordinates; a new GPS sample later must flip `is_sharing = true` again.
4. **Shipper decline cascade & manual override (`manager-product-and-warehouse`):** Declining an offer must exclude ALL previously declined shippers for that shipment, never re-offer to a declined shipper, transition cleanly to `MANUAL_REQUIRED` when exhausted, and allow Admin/`WarehouseStaff` manual override to directly set `ACCEPTED` (Option A).
5. **Inter-warehouse receive authorization (`manager-product-and-warehouse`):** `WarehouseStaff` receiving a parcel into their assigned warehouse must succeed even when `shipment.CurrentWarehouseID` is `NULL` (home pickup) or belongs to a different sending warehouse; read-only tracking must always succeed for `WarehouseStaff` regardless of warehouse assignment.

---

## Phase 0: Root Utility Scripts (`build-all.ps1`, `start-all.ps1`, `stop-all.ps1`, `docker-compose.dev.yml`)

**Files:**
- Create: `docker-compose.dev.yml` (project `dcpost-all`, isolated ports: `admin-postgres` `127.0.0.1:5433:5432`, `warehouse-postgres` `127.0.0.1:5434:5432`, `warehouse-migrate`, `customer-mysql` `127.0.0.1:3307:3306`, `kafka` `127.0.0.1:19092:9092`)
- Create: `build-all.ps1` (sequential: Maven `server` install → Go warehouse binary → Go admin binary → npm admin frontend build → npm customer frontend build; supports `-WithTests`)
- Create: `start-all.ps1` (starts isolated Docker infra, generates/reuses unified cross-service secrets in `.dcpost-runtime/runtime.env`, builds if missing or `-Rebuild`, starts admin `:8080`, warehouse `:8082`, customer `:18080`, Customer UI `:5173`, ShipFlow UI `:5174`, waits for `/health`, prints URLs & demo credentials)
- Create: `stop-all.ps1` (stops recorded PIDs cleanly, runs `docker compose -f docker-compose.dev.yml down`, optional `-CleanVolumes`)
- Modify: `.gitignore` (add `.dcpost-runtime/`, `.build/`)

**Verification:**
- `pwsh`/`powershell -NoProfile -ExecutionPolicy Bypass -File .\build-all.ps1` → exit 0
- `powershell -NoProfile -ExecutionPolicy Bypass -File .\start-all.ps1` → all 3 backend health endpoints + 2 frontend URLs return HTTP 200; verify `:5432` and `:3306` are untouched.
- `powershell -NoProfile -ExecutionPolicy Bypass -File .\stop-all.ps1` → clean shutdown.

---

## Phase 1: Account/Shipper Consolidation, Staff Delete, Phone Validation, Last-Admin Guard, Kafka Topics (Issues #1, #2, #3, #4, #5)

### Task 1.1: Warehouse Staff Reference Check (`manager-product-and-warehouse`)
- **Files:**
  - Modify: `manager-product-and-warehouse/internal/domain/repository.go`, `internal/repository/postgres/warehouse_repository.go`, `internal/usecase/ownership.go`, `internal/delivery/http/handler/ownership_handler.go`
  - Test: `manager-product-and-warehouse/internal/usecase/ownership_test.go`
- **Interfaces:** Extend `ShipperReferences` (returned by `GET /api/v1/internal/shippers/:staff_id/references`) with `WarehouseAssignments int64` (`json:"warehouse_assignments"`) counting rows in `warehouse_staff WHERE user_id = $1`.
- **TDD:** Write unit test proving a user assigned to a warehouse reports `WarehouseAssignments > 0`; implement count query & wire into `GetShipperReferences`.

### Task 1.2: Admin Backend — Shipper Creation via `/users`, `DELETE /users/:id`, Phone Regex, Last-Admin Guard, Kafka Topics (`admin-service/backend`)
- **Files:**
  - Modify: `admin-service/backend/internal/handlers/handlers.go`, `shipper_profile.go`, `warehouse_operations.go`, `admin_dashboard.go`
  - Modify: `admin-service/backend/internal/tracking/tracking.go`, `consumer.go`
  - Modify: `admin-service/backend/cmd/server/main.go`
  - Test: Create `admin-service/backend/internal/handlers/user_shipper_lifecycle_test.go`, `admin-service/backend/internal/tracking/topic_init_test.go`
- **Exact Behavior:**
  - **#1:** `UserInput` gains optional `Area`, `VehiclePlate`, `IdentityNumber`, `Notes`. In `CreateUser` & `UpdateUser`: when `Roles` contains `"Shipper"`, create (or restore/update) the `models.Shipper` row inside the SAME DB transaction before `assignRoles`. Remove the blocker in `assignRoles` when shipper profile is created in the same tx.
  - **#2:** Add `DELETE /api/v1/admin/users/:id` (`DeleteUser` handler):
    - Reject deleting self (`id == currentUserID`).
    - Reject deleting last active Admin (Issue #4).
    - Call `warehouseReferences(ctx, id)` — reject `409` if `OpenAssignments > 0` OR `WarehouseAssignments > 0`.
    - If `HasHistory` → archive (`status=inactive`, anonymize email/phone/address, soft-delete shipper profile if any, clear roles); else hard-delete shipper profile (if any), clear roles, delete user.
  - **#3:** Add `isValidPhone(value string, required bool) bool` matching `^\d{9,15}$` (trimmed; empty allowed when `!required`). Enforce in `CreateUser`, `UpdateUser`, `CreateShipper`, `UpdateShipper`, `UpdateShipperProfile`.
  - **#4:** Add `isLastActiveAdmin(tx *gorm.DB, userID uint) (bool, error)` counting active users with role `Admin` where `user_id <> userID`. Enforce in `DeleteUser`, `UpdateUser` (when removing `Admin` role or setting `status=inactive`), and `UpdateUserStatus` (when setting `status=inactive`). Also return `active_admin_count` or `is_last_admin` metadata in `ListUsers` so the frontend disables Delete reliably even across paginated pages!
  - **#5:** Add `EnsureTopics(ctx context.Context, topic string, brokers []string) error` using `kafka.Dial` / controller `CreateTopics` for `shipper-gps` and `shipper-gps.dlq` (1 partition, RF 1, idempotent if already exists, with bounded retry) called before `StartConsumer` in `main.go` (and allow `AllowAutoTopicCreation: true` on producer as defense-in-depth).
  - Also include `"WarehouseStaff"` in `DashboardSummary` staff count.

### Task 1.3: Unified Portal Frontend (`admin-service/frontend`) & Customer Phone Check
- **Files:**
  - Modify: `admin-service/frontend/src/pages/ResourcePage.tsx`, `Users.tsx`, `Shippers.tsx`, `ShipperProfile.tsx`
  - Modify: `Customer-service/client/src/features/shipments/schemas.ts`, `Customer-service/client/src/features/auth/schema.ts` (verify phone regex `^\d{9,15}$` consistently)
  - Test: Add unit tests in `admin-service/frontend/src/pages/usersValidation.test.mjs` and wire into `src/test.mjs`.
- **Exact Behavior:**
  - `Users.tsx`: allow selecting `"Shipper"` role; dynamically show `area`, `vehicle_plate`, `identity_number`, `notes` inputs when `"Shipper"` is selected; enable Delete action with Popconfirm, **disabled + Tooltip explanation** when account is the last active Admin (`is_last_admin`) or current user; phone form rule `^\d{9,15}$` (optional).
  - `Shippers.tsx`: set `allowCreate={false}` and `allowDelete={false}` (view, search, edit profile, lock/unlock only); phone form rule `^\d{9,15}$`.
  - `ShipperProfile.tsx`: phone form rule `^\d{9,15}$`.

---

## Phase 2: Clean Business UI Copy, GPS Stop/Logout & Auto-GPS, Customer Checkbox Fix, Warehouse Read-Only Tracking, Cancel Rules (Issues #6, #7, #8, #9, #13, #14)

### Task 2.1: Warehouse Backend — Read-Only Tracking (#9) & Cancel Rules (#13)
- **Files:**
  - Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase.go` (remove `RoleStaff` warehouse check in `GetShipmentByTrackingCode`; keep write check in `ScanTrackingEvent`)
  - Modify: `manager-product-and-warehouse/internal/usecase/customer_parcel_usecase.go` (`CancelCustomerParcel`: allow cancelling `CREATED`, `IN_TRANSIT`, `DELIVERY_FAILED`; reject `OUT_FOR_DELIVERY`, `DELIVERED`, `RETURNED`, `CANCELLED` with reason `"SHIPMENT_NOT_CANCELLABLE"`)
  - Test: `shipment_usecase_test.go`, `customer_parcel_usecase_test.go`

### Task 2.2: Admin Backend — GPS Stop/Logout (#7) & Clean Business Messages (#6)
- **Files:**
  - Modify: `admin-service/backend/internal/models/models.go` (`ShipperLocation`: add `IsSharing bool` default `true`, `StoppedAt *time.Time`)
  - Modify: `admin-service/backend/internal/tracking/consumer.go` (upsert sets `is_sharing = true, stopped_at = NULL`), `hub.go` (add `BroadcastStopped(userID uint)` sending `{"event":"shipper.location.stopped","shipper_user_id": userID}` and removing from `h.latest`)
  - Modify: `admin-service/backend/internal/handlers/tracking.go` (add `StopShipperLocation` `POST /api/v1/shipper/location/stop`, filter `ListTrackingLocations` by `sl.is_sharing = true`, remove `Kafka`/`WebSocket` wording from responses)
  - Modify: `admin-service/backend/internal/handlers/handlers.go` (add `Logout` `POST /api/v1/auth/logout` calling stop-sharing if user is a Shipper), `customer_gps.go` (treat `point.IsSharing == false` as `NO_LOCATION`), `warehouse_operations.go` (clean Vietnamese operational error messages)
  - Modify: `admin-service/backend/cmd/server/main.go` (register `POST /api/v1/auth/logout`, `POST /api/v1/shipper/location/stop`)
  - Test: `tracking_stop_logout_test.go`

### Task 2.3: Unified Portal Frontend — Clean Copy (#6), TrackingMap (#7), Error Translation (#9), Auto-GPS (#14)
- **Files:**
  - Create: `admin-service/frontend/src/auth/ShipperGPSContext.tsx` (manages `watchPosition` across all Shipper routes; tracks `deliveringCount` + `manualSharing`; auto-starts when `deliveringCount > 0`, auto-stops & calls `POST /shipper/location/stop` when `deliveringCount === 0 && !manualSharing`; stops on logout)
  - Modify: `admin-service/frontend/src/auth/AuthContext.tsx` (call `POST /auth/logout` before clearing token)
  - Modify: `admin-service/frontend/src/components/ShipperLayout.tsx` (wrap with `ShipperGPSProvider`, show auto-GPS status indicator in header)
  - Modify: `admin-service/frontend/src/pages/ShipperOrders.tsx` (sync `deliveringCount` into `ShipperGPSContext` whenever orders load/update)
  - Modify: `admin-service/frontend/src/pages/ShipperLocation.tsx` (consume `ShipperGPSContext`, clean all Kafka/JWT/localhost/Geolocation/demo wording)
  - Modify: `admin-service/frontend/src/pages/TrackingMap.tsx` & `gps.ts` (handle `shipper.location.stopped` WS event to remove shipper from list/map; rename card to **"Shipper đang hoạt động"**; remove **"Vị trí mới trong 60 giây"** and **"Kênh truyền dữ liệu"**; remove all Kafka/WebSocket wording)
  - Modify: `admin-service/frontend/src/pages/Dashboard.tsx`, `api/warehouseClient.ts`, `pages/warehouse/warehouseUI.tsx` (clean technical strings; translate `ERR_WAREHOUSE_ACCESS_DENIED` / `"Warehouse access denied"` to clear Vietnamese message explaining warehouse assignment requirement)
  - Test: update `gps.test.mjs`, `warehouseClient.test.mjs`, add `shipperAutoGps.test.mjs`

### Task 2.4: Customer Service — Checkbox Fix (#8), Clean Copy (#6), Cancel Rules (#13)
- **Files:**
  - Modify: `Customer-service/client/src/features/shipments/pages/CreateShipmentPage.tsx` (exclude `paymentMethod` from the effect that resets `confirmed`; also fix hardcoded `"Lấy hàng tận nơi"` review label when `pickupMethod === "DROP_OFF"`)
  - Modify: `Customer-service/client/src/features/shipments/pages/ShipmentDetailPage.tsx`, `ShipmentsPage.tsx`, `Customer-service/client/src/components/shared/StatusBadge.tsx`, `payments/PaymentsPage.tsx`, `payments/PaymentResultPage.tsx`, `shipments/components/ShipmentGpsCard.tsx` (remove `"VNPay Sandbox"` & raw English sync enums/jargon; hide/disable `"Yêu cầu hủy"` when `tracking.sourceStatus` is `OUT_FOR_DELIVERY`/`DELIVERED`/`RETURNED`/`CANCELLED`, allow when `CREATED`/`IN_TRANSIT`/`DELIVERY_FAILED`)
  - Modify: `Customer-service/server/.../CancellationStateService.java` / tests (verify external rejection mapping and message for `SHIPMENT_NOT_CANCELLABLE`)
  - Test: add frontend tests in `Customer-service/test/frontend/` and Maven unit tests in `Customer-service/test/backend/`.

---

## Phase 3: Shipping Payer (`SENDER` / `RECIPIENT`) & Cash on Delivery (`COD`) (Issue #12)

### Task 3.1: Customer Backend (`Customer-service/server`)
- **Files:**
  - Create: `Customer-service/server/src/main/resources/db/migration/V4__add_cod_payer_and_location_fields.sql` (adds `shipping_payer VARCHAR(20) NOT NULL DEFAULT 'SENDER'` with CHECK `IN ('SENDER','RECIPIENT')`, `cod_amount DECIMAL(15,2) NOT NULL DEFAULT 0` with CHECK `>= 0 AND = FLOOR(cod_amount)`, AND Phase 4 columns `sender_lat`, `sender_lng`, `sender_address_note`, `recipient_lat`, `recipient_lng`, `recipient_address_note` in one clean Flyway migration)
  - Create: `ShippingPayer.java` enum (`SENDER`, `RECIPIENT`)
  - Modify: `Shipment.java`, `CreateShipmentRequest.java`, `CounterShipmentRequest.java`, `ShipmentCreated.java`, `ShipmentDetailResponse.java`, `ShipmentListResponse.java`, `InternalShipmentReadService.java`, `ShipmentWriteService.java`, `PaymentService.java`
- **Exact Rules:**
  - Default `shippingPayer = SENDER`, `codAmount = 0` when omitted (preserves existing API callers/tests).
  - If `shippingPayer == RECIPIENT`: enforce `paymentMethod == CASH` (reject `VNPAY` with `400`), set `syncStatus = PENDING`, block `createVnPayPayment`.
  - Compute `recipientCollectAmount = (shippingPayer == RECIPIENT ? shippingFee : 0) + codAmount` in detail/list/internal responses.

### Task 3.2: Customer Frontend (`Customer-service/client`)
- **Files:**
  - Modify: `schemas.ts`, `types.ts`, `workflow.ts`, `CreateShipmentPage.tsx`, `ShipmentDetailPage.tsx`, `ShipmentsPage.tsx`, `ShipmentReceipt.tsx`
- **Behavior:** Step 4 adds clear selector **Người gửi tự thanh toán** (`VNPAY` / `CASH`) vs **Người nhận thanh toán cước**, plus toggle + numeric input **Tiền thu hộ (COD)**, live display of **Tổng tiền thu từ người nhận**, and renders all 3 values on detail page and PDF receipt.

### Task 3.3: Warehouse & Admin Passthrough (`manager-product-and-warehouse` + `admin-service`)
- **Files:**
  - Modify: `manager-product-and-warehouse/internal/owner/client.go` (preserve/expose `shippingPayer`, `codAmount`, `recipientCollectAmount` in `Parcel` snapshot without DB storage)
  - Modify: `admin-service/backend/internal/handlers/warehouse_operations.go` (include `shipping_payer`, `cod_amount`, `recipient_collect_amount` in `ShipperOrders` rows)
  - Modify: `admin-service/frontend/src/types/warehouse.ts`, `pages/warehouse/ParcelsPage.tsx`, `pages/ShipperOrders.tsx` (show shipping fee, payer, COD, and total collect amount clearly).

---

## Phase 4: Map Integration (`Leaflet + OSM + Nominatim`) & Detailed Address Notes (Issue #16)

### Task 4.1: Customer Backend & Frontend (`Customer-service`)
- **Files:**
  - Modify: `Shipment.java`, `CreateShipmentRequest.java`, `ShipmentDetailResponse.java`, `InternalShipmentReadService.java`, `ShipmentWriteService.java` (validate lat ∈ `[-90,90]`, lng ∈ `[-180,180]`, addressNote ≤ 500 chars; both lat/lng provided together or both null)
  - Create: `Customer-service/client/src/components/shared/LocationPickerMap.tsx` (Leaflet map + OSM tiles + Nominatim Vietnam search with graceful offline fallback + click/drag marker + geolocation button + detailed address note input)
  - Modify: `CreateShipmentPage.tsx`, `ShipmentDetailPage.tsx`, `schemas.ts`, `types.ts`, `workflow.ts`, `tracking/api.ts` (sender & recipient map pickers + address notes; visual map on detail page showing sender, drop-off warehouse if any, and recipient pins).

### Task 4.2: Warehouse Backend Migration `000007` & APIs (`manager-product-and-warehouse`)
- **Files:**
  - Create: `manager-product-and-warehouse/migrations/000007_warehouse_location_and_topology.up.sql` & `.down.sql` (NO FK/CHECK SQL: adds `latitude DOUBLE PRECISION NULL`, `longitude DOUBLE PRECISION NULL`, `address_note VARCHAR(500) NOT NULL DEFAULT ''`, `warehouse_type VARCHAR(32) NOT NULL DEFAULT 'BRANCH'`, `region_code VARCHAR(64) NOT NULL DEFAULT ''`, `parent_hub_id INTEGER NULL` to `warehouses`)
  - Modify: `internal/domain/warehouse.go`, `internal/dto/warehouse_dto.go`, `internal/repository/postgres/warehouse_repository.go`, `internal/usecase/warehouse_usecase.go`
  - Test: `migrations_test.go`, `warehouse_usecase_test.go`

### Task 4.3: Unified Portal Map Components (`admin-service/frontend`)
- **Files:**
  - Create: `admin-service/frontend/src/components/LocationPickerMap.tsx` (`react-leaflet` + OSM + Nominatim search + click/drag pin + fallback)
  - Modify: `admin-service/frontend/src/types/warehouse.ts`, `pages/warehouse/WarehousesPage.tsx` (map picker + `address_note` in Create/Edit modal + map pin preview), `pages/warehouse/ParcelsPage.tsx` (route/location map in Drawer showing sender, warehouse, recipient + address notes), `pages/ShipperOrders.tsx` (map preview modal/drawer for pickup/delivery pins & address notes).

---

## Phase 5: Shipper Auto-Matching, `Accept`/`Decline`, and Shared Admin/WarehouseStaff Assignment Page (Issues #10, #11)

### Task 5.1: Admin Backend Candidate & Shipper Action Bridges (`admin-service/backend`)
- **Files:**
  - Modify: `admin-service/backend/internal/handlers/warehouse_operations.go`, `customer_gps.go`, `handlers.go`, `cmd/server/main.go`
  - Test: `shipper_offers_bridge_test.go`
- **Endpoints:**
  - `GET /internal/shippers/candidates` (`X-API-Key: INTERNAL_STAFF_API_KEY`): active shippers with `{user_id, full_name, area, vehicle_plate, latitude, longitude, gps_active}`.
  - `GET /api/v1/staff/shippers` (`AuthRequired`, `RequireRoles("Admin", "WarehouseStaff")`): active shipper list for assignment dropdown.
  - `POST /api/v1/shipper/orders/:id/accept` & `POST /api/v1/shipper/orders/:id/decline` (`RequireRoles("Shipper")`) proxied to Warehouse internal offer endpoints; `GET /api/v1/shipper/orders` also returns `pending_offers[]`.

### Task 5.2: Warehouse Backend — Migration `000008`, Scoring Algorithm, Offer Lifecycle (`manager-product-and-warehouse`)
- **Files:**
  - Create: `migrations/000008_shipper_assignment_offers.up.sql` & `.down.sql` (NO FK/CHECK SQL: adds `assignment_status VARCHAR(32) NOT NULL DEFAULT 'UNASSIGNED'`, `offered_shipper_id INTEGER NULL`, `offered_at TIMESTAMPTZ NULL` to `shipment_operations`; creates `shipment_assignment_offers`)
  - Create: `internal/usecase/shipper_matching.go` (pure deterministic scorer: distance/area up to 50 + load up to 35 + GPS online 15, tie-break by load then `user_id`, excluding declined set)
  - Modify: `internal/owner/client.go` (`StaffClient.ListShipperCandidates`), `internal/domain/shipment.go`, `internal/repository/postgres/shipment_repository.go` & `operations_repository.go`, `internal/usecase/customer_parcel_usecase.go` & `ownership.go`, `internal/delivery/http/router.go` & `handler/`
  - **JWT (`staffOrAdmin`) routes:** `POST /api/v1/customer-parcels/:tracking_code/auto-assign`, `PUT /api/v1/customer-parcels/:tracking_code/shipper` (manual direct `ACCEPTED`, Option A), `GET /api/v1/customer-parcels` (supports `assignment_status` filter).
  - **Internal routes:** `POST /api/v1/internal/shippers/:staff_id/offers/:shipment_id/accept`, `POST /api/v1/internal/shippers/:staff_id/offers/:shipment_id/decline` (auto-offers next best candidate or sets `MANUAL_REQUIRED`), `GET /api/v1/internal/shippers/:staff_id/assignments` (includes `pending_offers`).
  - Test: `shipper_matching_test.go`, `parcel_assignment_test.go`

### Task 5.3: Unified Portal — Shared Assignment Screen & Shipper Accept/Decline (`admin-service/frontend`)
- **Files:**
  - Modify: `src/App.tsx`, `src/components/WarehouseLayout.tsx`, `src/pages/warehouse/ParcelsPage.tsx` (enable `/warehouse/parcel-assignment` & link for `WarehouseStaff` as well as `Admin`)
  - Modify: `src/pages/ParcelAssignment.tsx` (parcel table with status & assignment-status filters highlighting `MANUAL_REQUIRED` / `UNASSIGNED`, AutoComplete/Select for tracking code, one-click **"Tự động đề xuất Shipper"** & **"Phân công thủ công"** using `warehouseApi` + `/staff/shippers`)
  - Modify: `src/pages/ShipperOrders.tsx` (section **"Đơn hàng chờ xác nhận"** with **Chấp nhận** and **Từ chối + lý do** buttons)
  - Test: `parcelAssignment.test.mjs`

---

## Phase 6: Inter-Warehouse Transit Routing, Shipper Warehouse Handover & Warehouse Receive (Issue #15)

### Task 6.1: Warehouse Backend — Migration `000009`, Dijkstra Route Planner, Handover & Receive (`manager-product-and-warehouse`)
- **Files:**
  - Create: `migrations/000009_warehouse_transfer_legs.up.sql` & `.down.sql` (NO FK/CHECK SQL: adds `destination_warehouse_id INTEGER NULL`, `next_warehouse_id INTEGER NULL`, `pending_receive_warehouse_id INTEGER NULL` to `shipment_operations`; creates `shipment_transfer_legs`)
  - Create: `internal/usecase/warehouse_routing.go` (pure Haversine + Dijkstra Hub-and-Spoke route planner `PlanTransferRoute(warehouses, originWhID, destWhID)`)
  - Modify: `internal/domain/shipment.go`, `internal/repository/postgres/shipment_repository.go`, `internal/usecase/customer_parcel_usecase.go`, `shipment_usecase.go`, `ownership.go`, `internal/delivery/http/router.go` & `handler/`
  - **Endpoints:**
    - `POST /api/v1/shipments/:shipment_id/plan-route` (or automatic on submit/receive when coordinates/warehouses allow)
    - `POST /api/v1/internal/shippers/:staff_id/assignments/:shipment_id/handover-warehouse` (`{warehouse_id, note, request_key}` → sets `pending_receive_warehouse_id`, logs `IN_TRANSIT` handover event)
    - `POST /api/v1/shipments/:shipment_id/receive-warehouse` (`staffOrAdmin`, `{warehouse_id, note, request_key}` → verifies `WarehouseStaff` is assigned to target `warehouse_id` ONLY, sets `current_warehouse_id = warehouse_id`, clears `pending_receive_warehouse_id`, advances transfer leg & `next_warehouse_id`, releases prior leg `shipper_id` for next-leg dispatch, logs `IN_TRANSIT` received event)
  - Test: `warehouse_routing_test.go`, `transfer_handover_test.go`

### Task 6.2: Admin Backend & Unified Portal (`admin-service`)
- **Files:**
  - Modify: `admin-service/backend/internal/handlers/warehouse_operations.go`, `cmd/server/main.go` (add `POST /api/v1/shipper/orders/:id/handover-warehouse`, include `next_warehouse`, `pending_receive_warehouse`, `transfer_legs` in `ShipperOrders`)
  - Modify: `admin-service/frontend/src/pages/warehouse/WarehousesPage.tsx` (configure `warehouse_type` `BRANCH`/`HUB`, `region_code`, `parent_hub_id`)
  - Modify: `admin-service/frontend/src/pages/warehouse/ParcelsPage.tsx` (display inter-warehouse route steps + **"Tiếp nhận vào kho"** modal for `WarehouseStaff`/`Admin`)
  - Modify: `admin-service/frontend/src/pages/ShipperOrders.tsx` (add **"Giao đến kho [Tên kho]"** action when `next_warehouse` is present; keep **"Bắt đầu giao người nhận"** for last-mile leg)
  - Test: frontend + backend unit tests + full E2E verification on `start-all.ps1` via `chrome-devtools` + final `gitnexus analyze`.
