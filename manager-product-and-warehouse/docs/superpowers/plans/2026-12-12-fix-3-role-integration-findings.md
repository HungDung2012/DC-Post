# Kế hoạch sửa toàn bộ Findings (F01–F06) từ Integration Test 3 Service / 4 Vai trò

> **Nguồn:** [2026-12-12-full-3-role-integration-review.md](../../reviews/2026-12-12-full-3-role-integration-review.md)
> **Nguyên tắc bắt buộc:** TDD (viết test fail trước -> sửa tối thiểu -> test pass), giữ nguyên toàn bộ test hiện có, không thêm FK/CHECK SQL, và chạy `verification-before-completion` trên từng service.

---

## Task 1 — F01 (High): Warehouse UI độc lập hỗ trợ JWT `roles[]` từ Unified Portal

- **Files:**
  - Modify: `manager-product-and-warehouse/frontend/src/lib/jwt.ts`
  - Modify: `manager-product-and-warehouse/frontend/src/lib/jwt.test.ts`
- **Thiết kế:**
  - `decodeJwt` giữ nguyên hỗ trợ `role` dạng chuỗi (`ADMIN`, `STAFF`, `CUSTOMER`).
  - Khi payload không có `role` chuỗi nhưng có `roles` là mảng chuỗi (từ `admin-service`): ánh xạ khớp với Go backend (`Admin` -> `ADMIN`, `WarehouseStaff` / `Staff` -> `STAFF`; ưu tiên `ADMIN` nếu có cả hai; bỏ qua token chỉ có `Shipper` và trả `null` để giữ nguyên chặn quyền ở UI).
- **TDD & Verify:**
  - Thêm unit test trong `jwt.test.ts` cho `roles: ["Admin"]`, `roles: ["WarehouseStaff"]`, `roles: ["Shipper", "WarehouseStaff"]`, `roles: ["Shipper"]` (`null`).
  - Chạy `npm test` và `npm run build` trong `manager-product-and-warehouse/frontend/`.

## Task 2 — F02 (Medium): API phân công Shipper trả `summary: {}` khi rỗng (hết 503)

- **Files:**
  - Modify: `manager-product-and-warehouse/internal/usecase/ownership.go`
  - Modify: `manager-product-and-warehouse/internal/usecase/ownership_test.go`
  - Test only (verify contract): `admin-service/backend/internal/handlers/warehouse_operations_test.go` (hoặc file test handler tương ứng)
- **Thiết kế:**
  - Trong `ownership.go`, `ParcelPage.Summary` đang là `map[string]int` với `json:"summary,omitempty"` nên map rỗng bị `encoding/json` lược bỏ.
  - Chuyển `Summary` sang `*map[string]int` với `json:"summary,omitempty"` (hoặc tách struct response cho `ListAssignments`), trong `ListAssignments` khởi tạo `empty := map[string]int{}; result.Summary = &empty` để luôn serialize `"summary":{}` khi rỗng, còn `ListCustomerParcels` giữ `nil` nếu không dùng.
- **TDD & Verify:**
  - Viết test kiểm tra JSON output của `GET /api/v1/internal/shippers/:id/assignments` khi `items` rỗng bắt buộc chứa `"summary":{}`.
  - Chạy `go test -count=1 ./...` ở cả `manager-product-and-warehouse` và `admin-service/backend`.

## Task 3 — F03 (Medium): `VNPAY_RESULT_URL` tự theo `WEB_BASE_URL` khi không override

- **Files:**
  - Modify: `Customer-service/server/src/main/resources/application.yml`
  - Modify/Add test: `Customer-service/server/src/test/java/.../VnPayCallbackControllerTest.java`
- **Thiết kế:**
  - Đổi dòng 87 `application.yml` thành `result-url: ${VNPAY_RESULT_URL:${WEB_BASE_URL:http://localhost:5173}/dashboard/payments/result}`.
  - Giữ nguyên logic kiểm tra origin an toàn trong `VnPayCallbackController`.
- **TDD & Verify:**
  - Viết test xác nhận khi set `WEB_BASE_URL=http://localhost:25173` và `CORS_ALLOWED_ORIGINS=http://localhost:25173` (không set `VNPAY_RESULT_URL`), controller khởi tạo thành công; đồng thời vẫn throw `IllegalArgumentException` nếu `VNPAY_RESULT_URL` trỏ origin khác.
  - Chạy test Maven của `Customer-service/server` (không chạy song song với Go/npm).

## Task 4 — F04 (Low): Lọc sự kiện phân công shipper khỏi Public Tracking

- **Files:**
  - Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase.go` (hoặc `internal/repository/postgres/shipment_repo.go` / `domain` tùy nơi map `PublicTrackingEvent`)
  - Modify: `manager-product-and-warehouse/internal/usecase/shipment_usecase_test.go` (và/hoặc `customer_parcel_usecase_test.go`)
- **Thiết kế:**
  - `AssignCustomerParcelShipper` (`customer_parcel_usecase.go:310`) tạo `ShipmentTrackingEvent` với `AssignedShipperID != nil` và `Note: "Assigned shipper"` để lưu dấu nội bộ.
  - Đảm bảo `GetPublicTracking` loại bỏ sự kiện chỉ phục vụ phân công nội bộ (chỉ giữ sự kiện khởi tạo và các lần quét hành trình thật), không xóa bản ghi nội bộ trong DB.
- **TDD & Verify:**
  - Viết test: tạo đơn `CREATED` -> `AssignCustomerParcelShipper` -> gọi `GetPublicTracking` chỉ trả đúng 1 mốc `CREATED` (không bị nhân đôi).
  - Chạy `go test -count=1 ./...` trong `manager-product-and-warehouse`.

## Task 5 — F05 (Low): Hiển thị nhãn trạng thái tiếng Việt trên `ShipmentDetailPage` của Customer

- **Files:**
  - Modify: `Customer-service/client/src/features/shipments/pages/ShipmentDetailPage.tsx`
  - Modify/Add test: `Customer-service/client/src/features/shipments/pages/ShipmentDetailPage.test.tsx` (hoặc test tương ứng)
- **Thiết kế:**
  - Tái sử dụng helper/component `StatusBadge` (hoặc hàm ánh xạ nhãn tiếng Việt đang dùng ở `TrackingPage.tsx`) cho `StatusCard` (dòng ~354) và từng item timeline (dòng ~561) trong `ShipmentDetailPage.tsx`.
- **TDD & Verify:**
  - Viết test kiểm tra `DELIVERED` hiển thị "Đã giao hàng" và `DELIVERY_FAILED` hiển thị "Giao hàng thất bại" trên `ShipmentDetailPage`.
  - Chạy `npm test` và `npm run build` trong `Customer-service/client/`.

## Task 6 — F06 (Low): Validate `ADMIN_EMAIL` sớm trước khi chạy `AutoMigrate`

- **Files:**
  - Modify: `admin-service/backend/internal/database/database.go` (+ test `database_test.go` nếu phù hợp)
- **Thiết kế:**
  - Kiểm tra `ADMIN_EMAIL` (quy tắc `@gmail.com` hiện hành) ngay đầu `Connect` / trước `AutoMigrate` để cấu hình sai fail nhanh và rõ ràng trước khi tạo/chạm schema DB.
- **TDD & Verify:**
  - Viết test cho hàm validate `ADMIN_EMAIL` (accept `@gmail.com`, reject domain khác).
  - Chạy `go test -count=1 ./...` trong `admin-service/backend`.

---

## Task 7 — Tái kiểm chứng End-to-End (Regression + Browser)

1. Chạy full unit test suite của tất cả module:
   - `manager-product-and-warehouse`: `go test -count=1 ./...`, `frontend`: `npm test && npm run build`
   - `admin-service/backend`: `go test -count=1 ./...`, `admin-service/frontend`: `npm test && npm run build`
   - `Customer-service/server`: Maven test (`./mvnw test` hoặc `mvn test`), `Customer-service/client`: `npm test && npm run build`
2. Dựng lại stack cô lập 3 service (port/DB riêng như lần review trước) và dùng Chrome DevTools CLI kiểm chứng lại **đặc biệt 4 lỗi đã sửa (F01, F02, F04, F05)** + khởi động không cần `VNPAY_RESULT_URL` (F03):
   - Dán JWT Portal vào Warehouse UI độc lập -> mở được `/#kho` & `/#ton-kho` (F01 pass).
   - Shipper mới chưa có đơn mở `/delivery` -> `GET /api/v1/shipper/orders` trả `200`, không còn `503` (F02 pass).
   - Customer Public Tracking sau khi Admin gán Shipper -> chỉ còn 1 mốc "Đã tiếp nhận vận đơn" (F04 pass).
   - Customer Shipment Detail sau giao hàng -> hiển thị nhãn tiếng Việt "Đã giao hàng" / "Giao hàng thất bại" (F05 pass).
3. Dọn sạch container/volume/temp và dừng `chrome-devtools`, giữ lại evidence tại `manager-product-and-warehouse/.verify/evidence/`.
