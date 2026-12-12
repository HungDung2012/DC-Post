# Unified ShipFlow Portal & 3-Role Integration Plan (`admin-service` + `manager-product-and-warehouse`)

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:test-driven-development` and `superpowers:verification-before-completion`. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unify `admin-service` and `manager-product-and-warehouse` into a single ShipFlow internal operations portal (`admin-service/frontend`) with 1 login, shared HS256 JWT across both Go backends (`:8080` and `:8082`), and strict role-based UI spaces for **Admin**, **WarehouseStaff (Nhân viên kho)**, and **Shipper (Nhân viên vận chuyển)**.

**Architecture:**
1. `admin-service/backend` (`:8080`) remains the single internal identity issuer: add the 3rd role `WarehouseStaff` to DB seed, login, `/admin/roles`, `/admin/users`, and `/internal/staff/:id`.
2. `manager-product-and-warehouse` (`:8082`) upgrades `middleware.JWTAuth` to accept BOTH legacy `role` string (`ADMIN`/`STAFF`) AND `admin-service` `roles[]` array (`Admin` → `ADMIN`, `WarehouseStaff`/`Staff` → `STAFF`, preferring `ADMIN` if a user has both), preserving 100% backward compatibility with all existing tests.
3. `admin-service/frontend` (React 18 + Ant Design 5 + React Router 6) adds a dedicated `warehouseApi` axios client targeting `:8082/api/v1` with the same `shipment_token` Bearer JWT, adds `WarehouseLayout` (`/warehouse/*`), exposes warehouse & parcel management modules to both `Admin` (inside `AdminLayout`) and `WarehouseStaff` (inside `WarehouseLayout`), and leaves `ShipperLayout` (`/delivery/*`) isolated.

**Tech Stack:** Go 1.24 (Gin, GORM / pgx), React 18, TypeScript, Ant Design 5, React Router 6, Vite.

**Spec:** [00_Project_Context_And_Scope_Guard.md](./00_Project_Context_And_Scope_Guard.md)

## Global Constraints

- Do NOT modify `Customer-service/` or `manager-product-and-warehouse/frontend/`.
- Keep all existing Go tests in BOTH `admin-service/backend` and `manager-product-and-warehouse` passing 100%.
- Keep all existing frontend tests, typecheck (`tsc -b`), and production build (`vite build`) in `admin-service/frontend` passing 100%.
- No `FOREIGN KEY` or `CHECK` constraints in `manager-product-and-warehouse/migrations/`.

## Review Focus

1. **JWT Dual-Format Parsing (`manager-product-and-warehouse`):** Tokens issued by `admin-service` carry `roles: ["Admin"]` or `roles: ["WarehouseStaff"]` (no `role` field); legacy tokens carry `role: "ADMIN"` or `role: "STAFF"`. Both MUST work; a `Shipper`-only token (`roles: ["Shipper"]`) MUST be rejected (`401`/`403`) on warehouse endpoints.
2. **WarehouseStaff Login Without Shipper Profile (`admin-service/backend`):** `Login` currently checks `Shipper` profile existence when `hasRole(roles, "Shipper") && !hasRole(roles, "Admin")`. A `WarehouseStaff`-only account MUST be able to log in without a `Shipper` row.
3. **Strict Role Route Isolation (`admin-service/frontend`):**
   - `WarehouseStaff` accessing `/users`, `/shippers`, `/roles`, `/tracking`, or `/delivery` MUST redirect to `/warehouse`.
   - `Shipper` accessing `/warehouse/*` or `/` MUST redirect to `/delivery`.
   - `Admin` accessing `/` or any admin/warehouse route MUST have full access.
4. **Admin-Only Actions Hidden/Guarded for WarehouseStaff:** Creating/updating warehouses (`POST/PUT /warehouses`) and assigning/removing warehouse staff (`POST/DELETE /warehouses/:id/staff`) are `ADMIN`-only in Go; hide those controls for `WarehouseStaff` in `WarehousesPage.tsx`.
5. **Single Token Lifecycle Across 2 API Clients:** `warehouseClient.ts` MUST read `shipment_token` from `localStorage` and share the same 401 session-expired redirect behavior as `client.ts`.

---

## Part 1: Shared Auth & `WarehouseStaff` Role Across Both Go Backends

**Files:**
- Modify: `admin-service/backend/internal/database/database.go` (seed `"WarehouseStaff"` alongside `"Admin"`, `"Shipper"`)
- Modify: `admin-service/backend/internal/handlers/handlers.go` (allow `"WarehouseStaff"` in `Login`, `ListRoles`, `CreateUser`, `UpdateUser`)
- Modify: `admin-service/backend/internal/handlers/operations.go` (if `InternalStaff` filters roles, ensure `"WarehouseStaff"` and `"Admin"` are valid staff references)
- Create/Modify: `admin-service/backend/internal/handlers/warehouse_staff_role_test.go` (TDD tests for `WarehouseStaff` login, role listing, user creation)
- Modify: `manager-product-and-warehouse/internal/delivery/http/middleware/auth_middleware.go` (parse both `role` string and `roles[]` array; normalize `"Admin"`→`"ADMIN"`, `"WarehouseStaff"`/`"Staff"`→`"STAFF"`; prefer `"ADMIN"` over `"STAFF"`)
- Modify: `manager-product-and-warehouse/internal/delivery/http/middleware/auth_middleware_test.go` (TDD tests for `roles: ["Admin"]`, `roles: ["WarehouseStaff"]`, `roles: ["Admin","WarehouseStaff"]`, `roles: ["Shipper"]` rejected, legacy `role` unchanged)

- [ ] **Step 1:** Write failing unit tests in `manager-product-and-warehouse/internal/delivery/http/middleware/auth_middleware_test.go` and `admin-service/backend/internal/handlers/warehouse_staff_role_test.go`.
- [ ] **Step 2:** Run `go test` in both backends to confirm failure.
- [ ] **Step 3:** Implement dual-claim JWT parsing in `manager-product-and-warehouse` and `WarehouseStaff` role support in `admin-service/backend`.
- [ ] **Step 4:** Run `go test ./...` in BOTH `manager-product-and-warehouse` and `admin-service/backend` and verify 100% PASS.

---

## Part 2: Unified Portal Shell, API Client & 3-Role Routing (`admin-service/frontend`)

**Files:**
- Create: `admin-service/frontend/src/api/warehouseClient.ts` (typed axios client for `:8082/api/v1` using `VITE_WAREHOUSE_API_URL || http://<host>:8082/api/v1` and `Authorization: Bearer <shipment_token>`, unwrapping `{success, message, data, meta}`)
- Create: `admin-service/frontend/src/types/warehouse.ts` (TypeScript DTOs matching `manager-product-and-warehouse` API responses: `Warehouse`, `Product`, `Inventory`, `InventoryTransaction`, `CustomerParcel`, `ShipmentTrackingResponse`)
- Modify: `admin-service/frontend/src/auth/AuthContext.tsx` (allow `Admin`, `WarehouseStaff`, `Shipper` in `canUseSystem`; expose helper `hasRole(name)` and `isAdmin`, `isWarehouseStaff`, `isShipper`)
- Modify: `admin-service/frontend/src/components/ProtectedRoute.tsx` (redirect unauthorized users cleanly to their role home: `Admin`→`/`, `WarehouseStaff`→`/warehouse`, `Shipper`→`/delivery`)
- Create: `admin-service/frontend/src/components/WarehouseLayout.tsx` (Ant Design ShipFlow dark sidebar layout tailored for `WarehouseStaff` with menu: Tổng quan kho `/warehouse`, Kho & Bưu cục `/warehouse/warehouses`, Sản phẩm `/warehouse/products`, Tồn kho & Giao dịch `/warehouse/inventory`, Vận đơn & Quét hành trình `/warehouse/parcels`, Tài khoản của tôi `/warehouse/profile`)
- Modify: `admin-service/frontend/src/components/AdminLayout.tsx` (add menu group `QUẢN LÝ KHO & VẬN ĐƠN`: Kho & Bưu cục `/warehouses`, Sản phẩm `/products`, Tồn kho & Giao dịch `/inventory`, Vận đơn & Quét hành trình `/parcels`, Phân công kiện hàng `/parcel-assignment`)
- Modify: `admin-service/frontend/src/pages/Roles.tsx` (add `WarehouseStaff` role card + instructions)
- Modify: `admin-service/frontend/src/pages/Users.tsx` (allow assigning/filtering `WarehouseStaff` role cleanly when creating/editing users)
- Modify: `admin-service/frontend/src/App.tsx` (wire all 3 role route trees + `HomeRedirect` for `Admin`, `WarehouseStaff`, `Shipper`)
- Modify: `admin-service/frontend/.env.example` (add `VITE_WAREHOUSE_API_URL=http://localhost:8082/api/v1`)

---

## Part 3: Ant Design Warehouse & Parcel Operational Pages (`admin-service/frontend`)

**Files:**
- Create: `admin-service/frontend/src/pages/warehouse/WarehouseDashboard.tsx` (KPI cards: tổng kho/bưu cục, tổng sản phẩm, vận đơn khách, giao dịch gần đây + quick actions)
- Create: `admin-service/frontend/src/pages/warehouse/WarehousesPage.tsx` (table of warehouses with `is_drop_off` Tag; Admin-only Create/Edit Warehouse modal with `is_drop_off` switch + Assign/Remove Staff modal using `/warehouses/:id/staff`)
- Create: `admin-service/frontend/src/pages/warehouse/ProductsPage.tsx` (search + paginated table + Create/Edit Product modal)
- Create: `admin-service/frontend/src/pages/warehouse/InventoryPage.tsx` (warehouse selector, low-stock filter, inventory table showing `quantity` / `reserved_quantity` / `available_quantity`, Import / Export / Adjust modals, and Inventory Transactions tab with filters)
- Create: `admin-service/frontend/src/pages/warehouse/ParcelsPage.tsx` (search/filter `/customer-parcels`, detail Drawer showing sender/recipient/parcel/items + tracking timeline, Scan Tracking Event modal calling `POST /shipments/:id/tracking-events`, quick tracking code lookup; Admin can also jump to or use inline Shipper assignment)
- Create: `admin-service/frontend/src/pages/warehouse/warehouseRoleAccess.test.mjs` (unit tests verifying role routing home resolution & role permission helpers for `Admin`, `WarehouseStaff`, `Shipper`)

**Verification Gate:**
- `cd manager-product-and-warehouse && go test -count=1 ./... && go build ./cmd/api` -> PASS
- `cd admin-service/backend && go test -count=1 ./... && go build ./cmd/server` -> PASS
- `cd admin-service/frontend && npm run typecheck && npm run build && npm test` -> PASS
