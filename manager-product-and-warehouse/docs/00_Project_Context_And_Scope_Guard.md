# Project Context & Scope Guard (`manager-product-and-warehouse`)

> **Tài liệu giữ Context gốc & Rào chắn phạm vi (Scope Guard)** dựa trên sơ đồ thiết kế Visual Paradigm (`D:\doan2026\vsparadim\image.jpg\`) và kiến trúc 3 microservice của nhóm **DC-Post**.
> Mọi AI Agent (Antigravity, Codex, subagent) **BẮT BUỘC** đọc file này trước khi thiết kế, lên kế hoạch hoặc viết code.

---

## 1. Quy Tắc Từ Chối (Mandatory Rejection Protocol)

### Ngoại lệ đã được người dùng chấp thuận ngày 07/12/2026 — Phiếu gửi hàng

Cho phép sửa `Customer-service/` để hiển thị phiếu sau khi tạo vận đơn và mở lại từ chi tiết vận đơn; có người gửi/nhận, địa chỉ, hàng hóa, phí vận chuyển, mã vận đơn và QR chứa đúng chuỗi mã vận đơn (không chứa URL). Cho phép xuất PDF tiếng Việt, tải về và mở để in; thêm thư viện PDF/QR, kiểm thử và tài liệu trong Customer. Dùng dữ liệu hiện có, không thêm hóa đơn thuế, COD, pricing, thanh toán, Auth hoặc migration. Tài liệu này ghi nhận ngoại lệ đã được người dùng xác nhận trực tiếp.

### Ngoại lệ đã được người dùng chấp thuận ngày 06/12/2026

Trong đợt sửa theo báo cáo `docs/reviews/2026-12-06-api-database-kafka-audit.md`, người dùng đã chỉ đạo trực tiếp sửa tích hợp Customer, Kafka/GPS, lỗi nghiệp vụ, database và quyền Admin. Được sửa `Customer-service/` và `admin-service/` để khắc phục các điểm đó, kèm test/config/tài liệu liên quan. Giữ nghiệp vụ và quyền sở hữu từng service; không xây thêm phân hệ Shipper/Auth/Shop hay thay quy tắc VNPay. Người dùng xác nhận chưa có Pricing service và yêu cầu tính cước đơn giản tại Customer: mặc định 20.000 VND cho kg đầu, thêm 5.000 VND cho mỗi kg tăng thêm làm tròn lên; lưu vào `shipments.shipping_fee` hiện có. Không tạo thêm bảng database. Không chạy migration, AutoMigrate hoặc thay đổi dữ liệu thật khi chưa có môi trường kiểm thử tách biệt. Ngoại lệ này chỉ áp dụng cho đợt sửa audit nêu trên.

Người dùng tiếp tục yêu cầu bổ sung GPS tracking cho Customer, tận dụng vị trí đã lưu bởi Admin/Kafka. Phạm vi cầu nối này cho phép sửa Customer, Admin và Warehouse để: gán/reassign một Admin Shipper đang hoạt động cho CUSTOMER_PARCEL bằng `shipments.shipper_id` có sẵn; thêm API nội bộ tra cứu liên kết/GPS; hiển thị bản đồ trong chi tiết vận đơn của chủ đơn. Admin xác minh Shipper trước khi ghi liên kết qua API nội bộ Warehouse. Với CUSTOMER_PARCEL, `shipper_id` thuộc namespace `admin.users.user_id`; không suy ra tương đương với users Warehouse hay thay namespace ORDER cũ. Không tạo bảng/cột mới, không sao chép order/shipment sang Admin, không xây thêm luồng giao hàng/Auth, không công khai GPS qua API public. Chưa chạy service/migration/AutoMigrate trên DB thật.

Khi người dùng đưa ra bất kỳ yêu cầu nào:
1. **Nằm ngoài phạm vi (OUT OF SCOPE)** bên dưới (ví dụ: làm chức năng Shipper, quản lý tài khoản/nhân viên/shop, cổng thanh toán VNPay, sửa code của `Customer-service` hoặc `admin-service`), HOẶC
2. **Chưa được chốt contract / thừa chức năng** so với 2 module trong Visual Paradigm:

**Agent PHẢI:**
- **DỪNG NGAY (REJECT)** — KHÔNG tự ý viết code hay tạo migration.
- **CẢNH BÁO RÕ RÀNG:** Nêu chính xác yêu cầu đó nằm ngoài context ở mục nào (thuộc `admin-service` hay `Customer-service` hay thừa so với Visual Paradigm).
- **HỎI XÁC NHẬN:** Chỉ thực hiện nếu người dùng xác nhận rõ ràng muốn mở rộng phạm vi và cập nhật lại tài liệu này.

---

## 2. Phân Rã 3 Microservice Trong Nhóm DC-Post

| Microservice | Nhánh / Thư mục | Công nghệ | Phạm vi sở hữu |
| :--- | :--- | :--- | :--- |
| **Order & Warehouse Service (CỦA BẠN)** | `feature/warehouse_staff`<br/>`manager-product-and-warehouse/` | Go (Gin, pgx) + PostgreSQL + React (UI kho) | **Chỉ 2 module theo Visual Paradigm:**<br/>1. `quanlydonhang` (Quản lý đơn hàng, vận đơn & tracking)<br/>2. `quanlykho` (Quản lý kho, sản phẩm, tồn kho, lịch sử ra/vào kho)<br/>+ Các API cầu nối tích hợp cho `Customer-service`. |
| **Admin & Shipper Service** | `origin/feature/admin`<br/>`admin-service/` | Go (Gin, GORM) + PostgreSQL + React | Quản lý tài khoản (`users`, `roles`, `user_roles`), `shops`, **`shippers`**, và toàn bộ phân hệ **Nhân viên vận chuyển (`vanchuyendonhang`: `xacnhanlayhang`, `xacnhangiaohang`)**. |
| **Customer Service** | `origin/feat/customer-service`<br/>`Customer-service/` | Java Spring Boot + MySQL + React | Cổng khách hàng (`dangnhapkhachhang`, `Đăng ký khách hàng`, `datdontructuyen`, `theodoivahuydon`), tính phí, thanh toán VNPay/Cash, dashboard khách hàng. |

---

## 3. Phạm Vi ĐƯỢC PHÉP Làm (IN SCOPE — Bám sát Visual Paradigm)

### 3.1. Module 1: `quanlydonhang` (`Quản lý đơn hàng.jpg`)
- **Tác nhân:** `Nhân viên kho` (`STAFF`), `Admin` (`ADMIN`, kế thừa Nhân viên kho), và kết nối từ `Khách hàng` (`CUSTOMER` / `Customer-service`).
- **Use Cases lõi:**
  - `taodontaikho` (tạo đơn tại kho — kế thừa `taodonhang`, `<<Include>>` `thanhtoandonhang`)
  - `timkiemdonhang` (`timtheomadonhang`, `loctheotrangthaidon`, `timtheoIDkhachhang`, `loctheokhoangngay`)
  - `xemchitietdonhang`, `capnhatdonhang`, `xacnhanthanhtoan`
  - `taovandonvaxuatkho` (`shipments`, `shipment_items`, `shipment_tracking_events`)
  - `huydonhang` → `<<Extend>>` `xulyhoantien` (`duyetvahoantien`, `tuchoihoantien`)

### 3.2. Module 2: `quanlykho` (`uc quản lý kho.jpg`)
- **Tác nhân:** `Nhân viên kho` (`STAFF`), `Admin` (`ADMIN`).
- **Use Cases lõi:**
  - Quản lý danh mục kho/bưu cục (`warehouses`, phân biệt `is_drop_off`) & phân công nhân viên kho (`warehouse_staff`)
  - `themsanpham`, `suasanpham`, lọc theo kho / tìm theo tên & mã sản phẩm
  - `nhapkho`, `xuatkho`, kiểm kê tồn kho (`inventory`)
  - `xemlichsuravaokho` → `<<Include>>` `loclichsugiaodich` (`loctheoloaigiaodich`, `timtheomasanpham`, `timtheomavandon`, `loctheokhoangngay`)

### 3.3. Cầu Nối Tích Hợp Đã Chốt Với `Customer-service` (Đợt tích hợp 04/12/2026)
Nằm trọn trong 2 module trên để nối `datdontructuyen` & `theodoivahuydon` của `Khách hàng`:
1. **Public Bưu cục nhận hàng (`quanlykho`):** `GET /api/v1/public/warehouses/drop-off` (không cần JWT, chỉ trả kho có `is_drop_off = true`: `warehouse_id`, `warehouse_name`, `address`).
2. **Public Tra cứu vận đơn (`quanlydonhang`):** `GET /api/v1/public/shipments/tracking/:tracking_code` (không cần JWT, allowlist chặt: chỉ mã vận đơn, trạng thái, tên kho/khu vực, mốc thời gian; **CẤM lộ** `scanned_by`, `shipper_id`, `order_id`, `customer_id`, PII).
3. **Internal Tiếp nhận / Đối soát / Hủy vận đơn khách tự khai báo (`quanlydonhang`):**
   - Xác thực bằng `X-API-Key` (`INTERNAL_API_KEY`).
   - Hỗ trợ `source_type = CUSTOMER_PARCEL` (`order_id IS NULL`, không trừ tồn kho `products`/`inventory`), dùng chung `tracking_code` do Customer sinh.
   - `POST /api/v1/internal/shipments/submissions` (kèm `Idempotency-Key` chống gửi trùng sau timeout).
   - `GET /api/v1/internal/shipments/submissions/:tracking_code` (`FOUND` / `NOT_FOUND`).
   - `POST /api/v1/internal/shipments/submissions/:tracking_code/cancel` (kèm `Idempotency-Key`, chỉ cho hủy khi đang `CREATED` → `CANCELLED`, trả `CONFIRMED` / `REJECTED`).
   - `GET /api/v1/internal/shipments/submissions/:tracking_code/cancellations/:request_key` (`CONFIRMED` / `REJECTED` / `NOT_FOUND`).
   - `GET /api/v1/internal/shipments/tracking/:tracking_code` (cho Customer backend đọc tracking theo `X-API-Key`).
   - Quét hành trình `POST /api/v1/shipments/:shipment_id/tracking-events` hỗ trợ cả `ORDER` và `CUSTOMER_PARCEL` + trạng thái `DELIVERY_FAILED`.
4. **Internal Thống kê Dashboard khách hàng (`quanlydonhang`):**
   - `GET /api/v1/internal/customers/:customer_id/shipments/summary?from=<RFC3339>&before=<RFC3339>`
   - Quy ước gom nhóm trạng thái chuẩn:
     - `created`: `CREATED`
     - `in_transit`: `IN_TRANSIT`, `OUT_FOR_DELIVERY`
     - `delivered`: `DELIVERED`
     - `failed`: `DELIVERY_FAILED`, `RETURNED`
     - `cancelled`: `CANCELLED`

---

## 4. Phạm Vi CẤM LÀM (OUT OF SCOPE — PHẢI REJECT NẾU ĐƯỢC YÊU CẦU)

- **KHÔNG làm Shipper:** Không tạo bảng `shippers`, không thêm role `SHIPPER`, không làm `vanchuyendonhang`, `xacnhanlayhang`, `xacnhangiaohang`, `/shipper/*` (chỉ giữ cột `shipments.shipper_id INTEGER NULL` tham chiếu logic sang `users.user_id`).
- **KHÔNG làm Auth / User / Shop:** Không tạo API đăng ký, đăng nhập, đổi mật khẩu, quản lý `users`/`roles`/`shops`/`quanlynhanvien`.
- **KHÔNG làm VNPay / Pricing / Customer Portal:** Thuộc `Customer-service`.
- **KHÔNG sửa file ngoài `manager-product-and-warehouse/`** (trừ khi user chỉ đạo trực tiếp).
- **KHÔNG thêm `FOREIGN KEY` (`REFERENCES`) hoặc `CHECK` constraint** trong mọi file SQL migration.
- **KHÔNG tự ý sửa Frontend kho (`manager-product-and-warehouse/frontend/`)** khi phạm vi đợt làm việc đã chốt chỉ là Backend Go.
