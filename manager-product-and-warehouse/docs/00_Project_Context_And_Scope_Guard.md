# Ngữ cảnh dự án và giới hạn phạm vi

## Quyết định hiện hành — 07/12/2026

Người dùng đã xác nhận các điều sau, thay thế thiết kế cũ sao chép dữ liệu vào
Admin/Warehouse và luồng bán sản phẩm theo SKU:

1. Customer là nguồn dữ liệu đơn gửi duy nhất. **Giữ nguyên DB/schema Customer**,
   được phép thêm API nội bộ có xác thực; API khách hàng hiện có được giữ.
2. Warehouse tiếp nhận đơn gửi Customer và xử lý vận đơn. **Bỏ chức năng bán sản
   phẩm**, tính tiền hàng và giữ tồn theo đơn bán. Giữ danh mục, kho, tồn và
   nhập/xuất/kiểm kê thủ công.
3. Admin giữ tài khoản/role nhân sự, hồ sơ shipper và GPS; lấy dữ liệu nghiệp vụ
   qua API Warehouse. Warehouse gọi API Customer và Admin khi cần dữ liệu của
   các service đó. Không đọc DB service khác hoặc giữ bảng sao chép để làm API.
4. Khách vẫn xem được GPS trong tra cứu vận đơn. Admin giữ dữ liệu GPS; Customer
   tiếp tục đọc thông qua cầu nối API được xác thực và kiểm tra quyền sở hữu.

Việc sửa Customer API nội bộ, Admin và cấu hình tích hợp là ngoại lệ **đã được
người dùng cho phép** trong lần refactor này đối với giới hạn thư mục trước đó.
Không hỏi lại các quyết định đã chốt. Các tính năng khác vẫn tuân thủ giới hạn
phạm vi bên dưới.

## Hai module và các cầu nối được phép

| Phần | Chức năng |
| --- | --- |
| `quanlydonhang` | Xem đơn gửi, tiếp nhận, phân công, trạng thái, quét hành trình, hủy/đối soát, idempotency |
| `quanlykho` | Sản phẩm/danh mục, kho/bưu cục, phân quyền nhân sự kho, tồn và giao dịch tồn thủ công |
| Cầu nối Customer | Gửi/đối soát/hủy đơn, đọc canonical list/detail/batch, tracking, thống kê khách, GPS |
| Cầu nối Admin | Xác minh nhân sự, phân công và trạng thái shipper qua Warehouse, GPS và kiểm tra tham chiếu |

Không thêm hệ thống Shipper độc lập, quản lý shop/user mới, Auth mới, VNPay,
pricing hoặc nghiệp vụ chưa được xác nhận. Yêu cầu vượt các module/cầu nối đã
chốt phải được cảnh báo là ngoài phạm vi trước khi viết code.

## Quyền sở hữu và schema đích

- **Customer (7 bảng giữ nguyên):** `users`, `roles`, `user_roles`, `shipments`,
  `shipment_items`, `payments`, `refunds`.
- **Admin (5 bảng):** `staff_accounts`, `staff_roles`, `staff_account_roles`,
  `shippers`, `shipper_locations`. Staff ID và Customer ID là hai miền khác nhau.
- **Warehouse (9 bảng):** `products`, `warehouses`, `warehouse_staff`, `inventory`,
  `inventory_transactions`, `shipment_operations`, `shipment_statuses`,
  `shipment_tracking_events`, `shipment_idempotency_records`.

Warehouse chỉ giữ mã vận đơn và state xử lý vật lý; không lưu Customer ID,
sender/recipient, cargo/items, phí, thanh toán, phương thức lấy hàng hoặc thời
điểm tạo đơn Customer. Response được ghép qua API trong bộ nhớ. Không có đơn bán
SKU, ORDER shipment hay bảng tài chính cục bộ. Không tạo fake `order_id`.

Schema đích không có FK/CHECK SQL; khóa chính, NOT NULL, UNIQUE cho mã nghiệp vụ
và cặp tồn `(warehouse_id, product_id)` được giữ. Go usecase thực thi quy tắc
nghiệp vụ/tham chiếu. Không gộp các DB thành một database nghiệp vụ dùng chung.
Không sửa migration/entity/schema Customer.

Các migration Warehouse cũ 000001–000005 là lịch sử đã phát hành, không mô tả
schema hiện hành. Thay đổi forward ở 000006. Những ràng buộc AGENTS cũ về bảng
`orders.warehouse_id`, `shipments.delivered_at` và `order_status_history.change_at`
thuộc schema cũ; không tái tạo bảng đã bỏ chỉ để đáp ứng tên lịch sử.

## Hợp đồng API và bảo mật

Customer internal read bắt buộc `SHIPMENT_READ` bằng key riêng; key rỗng tắt
quyền. Các API Warehouse nội bộ bắt buộc `X-API-Key`; Admin staff owner API có
key riêng. Danh sách canonical toàn khách chỉ dành cho Admin/Staff. Không trả
PII qua public/internal tracking không được cấp quyền tương ứng.

Giữ hợp đồng Customer submission/cancel/tracking/summary và GPS hiện có. Bổ sung
canonical composition và Admin shipper APIs theo
[đặc tả hiện hành](./superpowers/specs/2026-12-07-service-data-ownership.md).
Phân trang API Customer bắt đầu 0; Warehouse UI bắt đầu 1. Lỗi service nguồn phải
được phản ánh, không giả thành danh sách trống hoặc dùng bản sao cũ.

## Quy tắc triển khai và chuyển đổi

- Backend/frontend Warehouse nằm trong `manager-product-and-warehouse/`,
  frontend ở `frontend/`. Ngoại lệ cross-service chỉ cho công việc đã chốt trên.
- Docker `postgres`, `migrate`, `api`, `frontend` dùng `dc-post-net`; frontend
  cổng `3000:80`, proxy `/api/` và `/health` tới `http://api:8082`.
- Không chạy Maven cùng lúc với build/test Go hoặc frontend.
- Áp dụng TDD và xác minh trước khi kết luận. `go test ./...` phải có output mới;
  chạy thêm kiểm thử Customer/Admin/frontend tương ứng phần thay đổi.
- Không chạy migration phá hủy vào DB người dùng. Backup, xuất dữ liệu và đối
  soát bản ghi legacy trước. Migration phải dừng nếu còn lịch sử bán hàng/tài
  chính hoặc snapshot chưa đối soát; không âm thầm xóa để đạt schema đích.
- Admin kiểm tra tham chiếu rồi sửa nhân sự chưa phải transaction phân tán;
  không tuyên bố tính nguyên tử giữa hai service. Tránh phân công đồng thời
  trong lúc thu hồi nhân sự, theo hướng dẫn vận hành Admin.

## Tài liệu bắt buộc

Đọc file này trước khi thiết kế hoặc sửa code. Sau đó dùng các tài liệu 01–07
và [kế hoạch thực thi](./superpowers/plans/2026-12-07-service-data-ownership.md).
[Báo cáo chuẩn hóa](./reviews/2026-12-07-database-normalization-audit.md) giải thích
bảng nào bỏ, bảng nào giữ và lý do không gộp các bảng có nghiệp vụ riêng.

## Giai đoạn tích hợp giao diện thống nhất ShipFlow (Chốt 10/12/2026 — Hướng 1)

- Gộp giao diện vận hành nội bộ của `admin-service` (Chiến) và `manager-product-and-warehouse` (Kho) thành **1 cổng Ant Design duy nhất** tại `admin-service/frontend/` với 1 lần đăng nhập (`/login`) và chia 3 vai trò: `Admin`, `WarehouseStaff` (Nhân viên kho), `Shipper` (Nhân viên vận chuyển).
- `admin-service/backend` thêm role `WarehouseStaff` (seed, login, `/admin/roles`, `/admin/users`, `/internal/staff/:id`).
- `manager-product-and-warehouse` nâng cấp `JWTAuth` chấp nhận cả `role` (chuỗi cũ) lẫn `roles[]` từ `admin-service` (`Admin` → `ADMIN`, `WarehouseStaff`/`Staff` → `STAFF`).
- Kế hoạch chi tiết: [09_Unified_ShipFlow_Portal_Plan.md](./09_Unified_ShipFlow_Portal_Plan.md). Không sửa `Customer-service/` và không phá `manager-product-and-warehouse/frontend/`.
