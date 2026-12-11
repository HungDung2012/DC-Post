# Audit Remediation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Nối Customer với contract warehouse thật và sửa lỗi luồng, quyền, DB, Kafka/GPS đã xác nhận.

**Architecture:** Giữ ba service và database ownership. Mapping contract ở adapter Customer; sửa Kafka/GPS tại Admin bằng queue giới hạn và timestamp guard, không thêm broker/Redis/service mới. Customer theo dõi trạng thái bằng polling 15 giây.

**Tech Stack:** Go 1.25.5, Gin/pgx/GORM/kafka-go/gorilla-websocket; Java 21/Spring Boot; React/TypeScript.

**Spec:** `manager-product-and-warehouse/docs/superpowers/specs/2026-12-06-audit-remediation.md`

## Global Constraints

- Scope exception được user phê duyệt và ghi trong scope guard; bổ sung cước đơn giản tại Customer theo chỉ đạo mới, không tạo thêm bảng hay mở nghiệp vụ VNPay/Shipper.
- Không FK/CHECK trong migration PostgreSQL; không chạy migration/AutoMigrate trên DB thật.
- Không đưa API key/credential ra frontend/log; không dùng JWT Customer giả làm STAFF/ADMIN.
- Giữ trạng thái PAID và idempotency/recovery của payment/shipment hiện tại.
- Không commit/push trong đợt sửa; giữ thay đổi reviewable tại workspace trên branch feature/develop.
- Dùng workspace hiện tại: branch feature/develop, baseline audit đã có test PASS; không đổi checkout hoặc chuyển file công việc của người dùng.

## Review Focus

- Timeout sau upstream mutation phải giữ kết quả UNKNOWN và đối soát trước gửi lại.
- Reconnect snapshot chạy đồng thời với event mới không được kéo GPS lùi.
- DB outage không được commit bỏ mất GPS hợp lệ; shutdown phải ngắt retry.
- Mixed-role/self-delete không làm mất quyền Admin; socket revoke không tiếp tục phát dữ liệu vô hạn.
- Đơn chưa đồng bộ, warehouse lỗi, public tracking không tồn tại không được lộ private data hoặc hiển thị thành giao hàng thất bại.

### Task 1: Chuẩn hóa backend Customer

**Files:** `Customer-service/server/src/main/java/com/dcpost/customer/integration/`, các service/controller dashboard/shipment/public; `Customer-service/test/backend/`; config/docs Customer.

**Interfaces:** Consumes contract Go tại router.go và DTO; produces public `GET /api/v1/public/warehouses/drop-off`, public `GET /api/v1/public/tracking/{code}`, dashboard shipping metrics. Giữ facade Customer camelCase. Drop-off response `{items:[{warehouseId:number,name:string,address:string}]}`. Public tracking response `{trackingCode,sourceStatus,updatedAt,publicEvents:[{sourceStatus,occurredAt,area}]}`; không privateDetails.

- [x] Viết và chạy test FAIL cho HTTP contract/header/envelope/customer ownership, lookup hủy, public privacy và dashboard unavailable.
- [x] Implement mapping và controller, giữ financial/sync semantics, cập nhật cấu hình key/base URLs; thêm PricingClient nội bộ mặc định 20.000 VND/kg đầu + 5.000 VND/kg tăng thêm làm tròn lên theo xác nhận người dùng, không tạo thêm bảng.
- [x] Chạy Maven unit tests PASS; ghi evidence red/green và interface chính xác.

### Task 2: Sửa luồng warehouse và schema ownership/Admin role

**Files:** warehouse `internal/usecase/`, tests/migrations; Admin `internal/database/`, `handlers/handlers.go` và tests. Không sửa Admin tracking/main/frontend.

**Interfaces:** Giữ API warehouse hiện có; thêm migration 000005 forward-only index; cấu hình Admin schema ownership tương thích mặc định DB riêng.

- [x] Viết test FAIL scan bỏ warehouse_id ở kho đích, page limit, mixed Admin+Shipper và migration ownership.
- [x] Sửa tối thiểu scan/page/role guards, tách ownership migration, thêm index migration và docs.
- [x] Chạy Go tests PASS, không chạy migration sống.

### Task 3: Làm ổn định Kafka/GPS

**Files:** Admin `internal/tracking/`, `handlers/tracking.go`, `cmd/server/main.go`, frontend TrackingMap/ShipperLocation/helper/tests, `docker-compose.yml` và docs. Không sửa database.go, handlers.go hoặc warehouse.

**Interfaces:** Giữ endpoint/DTO GPS hiện có; thay Hub internals có bounded per-client queues, preserve latest và auth lifecycle. GPS interval >=15 giây; frontend reconnect snapshot.

- [x] Viết test FAIL slow-client isolation, timestamp replay, retry/shutdown, revoke và reconnect merge bằng unit tests có nghĩa.
- [x] Implement DB timestamp guard, validation/retry/context, queue/writer, lifecycle/volume và frontend cadence/catch-up. Chọn giải pháp nhỏ nhất đảm bảo xử lý chấp nhận/recovery rõ ràng.
- [x] Chạy Go/TypeScript tests và Admin build PASS; ghi topology/recovery giới hạn thực tế.

### Task 4: Hoàn thiện frontend Customer theo backend contract

**Files:** Customer client tracking/create shipment/dashboard/detail/API/types và kiểm thử liên quan.

**Interfaces:** Consumes Task 1 facades, warehouse ID numeric khi submit; polling mỗi 15 giây cho trạng thái, không poll ẩn tab.

- [x] Viết test FAIL cho mapping/status merge/input selection khi có test runner; thêm test hành vi thực tế thay vì chỉ mirror implementation.
- [x] Nối dropdown bưu cục, public tracking, dashboard và refresh trạng thái; giữ form/schema và luồng payment/cancel.
- [x] Chạy tests/build PASS và đối chiếu tất cả chức năng Customer còn pending, ghi rõ dependency còn ngoài scope.

### Task 5: Tích hợp và review toàn bộ

- [x] Kiểm tra config/docs hợp đồng và diff; sửa lỗi tích hợp bằng regression tests.
- [x] Fresh `go test ./...` cả hai backend, Maven install + unit tests, frontend tests/builds.
- [x] Review độc lập toàn diff theo năm review-focus; xử lý findings quan trọng, kiểm tra lại phần ảnh hưởng.
- [x] Ghi kết quả, giới hạn không có DB/Kafka sống, và danh sách file thay đổi; không tuyên bố tải an toàn khi chưa load/fault test.
