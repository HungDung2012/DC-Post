# TÀI LIỆU THIẾT KẾ VÀ ÁNH XẠ ERD VỚI CƠ SỞ DỮ LIỆU

## HỆ THỐNG QUẢN LÝ VẬN ĐƠN — PTIT SHIPMENT MANAGEMENT PORTAL

**Database:** PostgreSQL  
**ORM:** GORM  
**Mô hình:** Relational Database — khóa chính (PK), khóa ngoại (FK), quan hệ một-nhiều và nhiều-nhiều.

---

## 1. Mục tiêu thiết kế

Cơ sở dữ liệu được tổ chức để lưu trữ tập trung tài khoản, vai trò, hồ sơ Shop, hồ sơ nhân viên vận chuyển, vận đơn, giao nhận, hàng hóa, kho, tồn kho, thanh toán và lịch sử thao tác.

Thiết kế phục vụ hai phân hệ đang triển khai:

- **Admin:** quản lý tài khoản, hồ sơ nhân viên vận chuyển và quyền truy cập.
- **Shipper:** xem hồ sơ cá nhân, xem đơn được phân công và cập nhật trạng thái giao hàng.

Các bảng nghiệp vụ Shop, kho, vận đơn và thanh toán vẫn được giữ trong mô hình dữ liệu để bảo toàn cấu trúc ERD và các quan hệ mà quy trình giao nhận đang sử dụng. Việc không xây dựng giao diện quản lý cho một bảng không đồng nghĩa với việc xóa bảng đó khỏi cơ sở dữ liệu.

## 2. Danh mục bảng và trách nhiệm dữ liệu

| Nhóm | Bảng | Trách nhiệm |
|---|---|---|
| Tài khoản | `users` | Thông tin đăng nhập, họ tên, email, điện thoại, địa chỉ và trạng thái |
| Phân quyền | `roles` | Danh mục vai trò `Admin`, `Shipper` |
| Phân quyền | `user_roles` | Bảng liên kết nhiều-nhiều giữa tài khoản và vai trò |
| Hồ sơ nghiệp vụ | `shops` | Hồ sơ Shop, liên kết với tài khoản người dùng |
| Hồ sơ nghiệp vụ | `shippers` | Khu vực, phương tiện, CCCD/CMND và ghi chú nhân viên vận chuyển |
| Kho | `warehouses` | Thông tin kho hàng |
| Kho | `warehouse_staff` | Liên kết nhân viên với kho |
| Vận đơn | `orders` | Thông tin người gửi, người nhận, hàng hóa, phí và trạng thái đơn |
| Vận đơn | `order_items` | Chi tiết mặt hàng thuộc vận đơn |
| Vận đơn | `order_statuses` | Danh mục trạng thái vận đơn |
| Giao nhận | `shipments` | Thông tin giao nhận, mã theo dõi, Shipper được phân công và trạng thái giao |
| Giao nhận | `shipment_items` | Chi tiết mặt hàng trong một lần giao nhận |
| Giao nhận | `shipment_statuses` | Danh mục trạng thái giao nhận |
| Lịch sử | `order_status_history` | Lịch sử thay đổi trạng thái vận đơn và người thao tác |
| Lịch sử | `shipment_tracking_events` | Sự kiện theo dõi, quét và cập nhật tiến trình giao nhận |
| Sản phẩm | `products` | Danh mục sản phẩm |
| Tồn kho | `inventory` | Số lượng sản phẩm tại từng kho |
| Tồn kho | `inventory_transactions` | Lịch sử nhập, xuất và điều chỉnh tồn kho |
| Tài chính | `payments` | Giao dịch thanh toán của vận đơn |
| Tài chính | `refunds` | Thông tin hoàn tiền từ giao dịch thanh toán |

## 3. Ánh xạ khóa chính và khóa ngoại

### 3.1. Tài khoản và phân quyền

- `users.user_id` là PK của tài khoản.
- `roles.role_id` là PK của vai trò; `roles.role_name` là duy nhất.
- `user_roles.user_id` tham chiếu `users.user_id`.
- `user_roles.role_id` tham chiếu `roles.role_id`.
- `users` và `roles` có quan hệ nhiều-nhiều thông qua `user_roles`.

### 3.2. Hồ sơ Shop và Shipper

- `shops.shop_id` là PK; `shops.user_id` tham chiếu `users.user_id` và được thiết kế duy nhất cho mỗi hồ sơ Shop.
- `shippers.shipper_id` là PK; `shippers.user_id` tham chiếu `users.user_id` và được thiết kế duy nhất cho mỗi hồ sơ Shipper.
- Thông tin đăng nhập và thông tin cá nhân chung nằm trong `users`; dữ liệu nghiệp vụ đặc thù nằm trong `shops` hoặc `shippers`.
- `shippers.deleted_at` phục vụ xóa mềm hồ sơ. Các bản ghi đã xóa mềm không xuất hiện trong truy vấn danh sách thông thường của GORM.

### 3.3. Vận đơn và giao nhận

- `orders.order_id` là PK; `orders.customer_id` tham chiếu `users.user_id`.
- `orders.status_id` tham chiếu `order_statuses.status_id`.
- `order_items.order_id` tham chiếu `orders.order_id`.
- `shipments.shipment_id` là PK; `shipments.order_id` tham chiếu `orders.order_id` và có ràng buộc duy nhất, bảo đảm mỗi vận đơn có tối đa một bản ghi giao nhận trong phạm vi thiết kế hiện tại.
- `shipments.shipper_id` tham chiếu **`users.user_id`**, không tham chiếu `shippers.shipper_id`.
- `shipments.status_id` tham chiếu `shipment_statuses.status_id`.
- `shipments.current_warehouse_id` tham chiếu `warehouses.warehouse_id`.
- `shipment_items.shipment_id` tham chiếu `shipments.shipment_id`; `shipment_items.order_item_id` tham chiếu `order_items.order_item_id`.

### 3.4. Lịch sử và theo dõi

- `order_status_history.order_id` tham chiếu `orders.order_id`.
- `order_status_history.old_status_id` và `new_status_id` tham chiếu `order_statuses.status_id`.
- `order_status_history.changed_by` tham chiếu `users.user_id`.
- `shipment_tracking_events.shipment_id` tham chiếu `shipments.shipment_id`.
- `shipment_tracking_events.status_id` tham chiếu `shipment_statuses.status_id`.
- `shipment_tracking_events.scanned_by` tham chiếu `users.user_id`.
- Các trường người thao tác có thể để trống khi sự kiện không gắn với một tài khoản cụ thể.

### 3.5. Kho, sản phẩm và tài chính

- `warehouse_staff.warehouse_id` tham chiếu `warehouses.warehouse_id`; `warehouse_staff.user_id` tham chiếu `users.user_id`.
- `inventory.warehouse_id` tham chiếu `warehouses.warehouse_id`; `inventory.product_id` tham chiếu `products.product_id`.
- `inventory_transactions.product_id` tham chiếu `products.product_id`.
- `inventory_transactions.warehouse_id` tham chiếu `warehouses.warehouse_id`.
- `inventory_transactions.shipment_id` tham chiếu `shipments.shipment_id` khi giao dịch liên quan đến vận đơn.
- `inventory_transactions.performed_by` tham chiếu `users.user_id` khi xác định được người thực hiện.
- `payments.order_id` tham chiếu `orders.order_id`.
- `refunds.payment_id` tham chiếu `payments.payment_id`.

## 4. Sơ đồ quan hệ khái quát

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o| SHIPPERS : owns
    USERS ||--o| SHOPS : owns
    USERS ||--o{ SHIPMENTS : assigned_to
    USERS ||--o{ ORDER_STATUS_HISTORY : changes
    USERS ||--o{ SHIPMENT_TRACKING_EVENTS : scans
    USERS ||--o{ WAREHOUSE_STAFF : works_at
    USERS ||--o{ INVENTORY_TRANSACTIONS : performs
    USERS ||--o{ ORDERS : customer

    ORDER_STATUSES ||--o{ ORDERS : classifies
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o| SHIPMENTS : fulfilled_by
    SHIPMENT_STATUSES ||--o{ SHIPMENTS : classifies
    SHIPMENTS ||--o{ SHIPMENT_ITEMS : contains
    SHIPMENTS ||--o{ SHIPMENT_TRACKING_EVENTS : records
    SHIPMENTS ||--o{ INVENTORY_TRANSACTIONS : relates_to

    WAREHOUSES ||--o{ WAREHOUSE_STAFF : assigns
    WAREHOUSES ||--o{ INVENTORY : stores
    WAREHOUSES ||--o{ SHIPMENTS : current_location
    PRODUCTS ||--o{ INVENTORY : stocked_as
    PRODUCTS ||--o{ INVENTORY_TRANSACTIONS : moved_as

    ORDERS ||--o{ PAYMENTS : paid_by
    PAYMENTS ||--o{ REFUNDS : refunded_by
    ORDERS ||--o{ ORDER_STATUS_HISTORY : history
```

> Sơ đồ trên thể hiện các quan hệ nghiệp vụ chính. Tên cột và khóa ngoại thực tế được định nghĩa trong các struct thuộc `backend/internal/models/models.go` và được GORM ánh xạ khi chạy migration.

## 5. Quy tắc bảo toàn dữ liệu khi xóa Shipper

Chức năng xóa nhân viên không được làm mất lịch sử vận đơn hoặc sự kiện giao nhận.

1. Backend kiểm tra Shipper có vận đơn chưa hoàn tất hay không. Nếu còn đơn đang xử lý, yêu cầu từ chối xóa.
2. Nếu không có bản ghi nghiệp vụ tham chiếu, tài khoản, liên kết vai trò và hồ sơ có thể được xóa trong cùng transaction.
3. Nếu đã có lịch sử tham chiếu, hồ sơ `shippers` được xóa mềm bằng `deleted_at`; tài khoản bị khóa, quyền Shipper được thu hồi và thông tin liên hệ được ẩn.
4. Bản ghi `users` vẫn được giữ lại khi cần để các khóa ngoại như `shipments.shipper_id`, `shipment_tracking_events.scanned_by` và `order_status_history.changed_by` tiếp tục hợp lệ.

Cách xử lý này giúp nhân viên biến mất khỏi danh sách quản lý nhưng không phá vỡ dữ liệu lịch sử và tính toàn vẹn tham chiếu.

## 6. Nguyên tắc transaction

Các nghiệp vụ tạo tài khoản và hồ sơ Shipper, cập nhật đồng thời dữ liệu `users` và `shippers`, gán/thu hồi vai trò, cũng như xóa nhân viên đều phải thực hiện trong transaction.

Với cập nhật trạng thái giao hàng, trạng thái vận đơn và bản ghi lịch sử phải được ghi nhận nhất quán trong cùng transaction theo logic nghiệp vụ hiện hành.

## 7. Kết luận

Cơ sở dữ liệu được thiết kế theo hướng tách biệt thông tin tài khoản và hồ sơ nghiệp vụ, sử dụng khóa ngoại để duy trì tính toàn vẹn, đồng thời giữ lại các bảng vận đơn, kho, thanh toán và lịch sử phục vụ toàn bộ vòng đời giao nhận.

Phạm vi giao diện Admin được thu gọn theo yêu cầu đồ án, nhưng cấu trúc dữ liệu vẫn bảo toàn các quan hệ cần thiết cho phân hệ Shipper và lịch sử vận đơn.

---

## 9. BỔ SUNG THEO DÕI VỊ TRÍ GPS SHIPPER

Bổ sung bảng `shipper_locations` để lưu **vị trí mới nhất** của mỗi nhân viên vận chuyển. Bảng này liên kết một-một theo `user_id` với `users.user_id` (không liên kết bằng `shippers.shipper_id`).

| Cột | Kiểu dữ liệu | Ý nghĩa |
|---|---|---|
| `location_id` | BIGINT / identity | Khóa chính |
| `user_id` | BIGINT, unique | Tài khoản Shipper, tham chiếu `users.user_id` về mặt nghiệp vụ |
| `latitude` | DOUBLE PRECISION | Vĩ độ GPS |
| `longitude` | DOUBLE PRECISION | Kinh độ GPS |
| `accuracy_m` | DOUBLE PRECISION, nullable | Sai số ước lượng, mét |
| `speed_mps` | DOUBLE PRECISION, nullable | Tốc độ, mét/giây |
| `heading_deg` | DOUBLE PRECISION, nullable | Hướng di chuyển, độ |
| `recorded_at` | TIMESTAMP WITH TIME ZONE | Thời điểm thiết bị ghi nhận |
| `received_at` | TIMESTAMP WITH TIME ZONE | Thời điểm Backend nhận message từ Kafka |

### Luồng dữ liệu

1. Shipper chủ động bật chia sẻ vị trí trên giao diện. Trình duyệt dùng Geolocation API `watchPosition` lấy GPS.
2. Trình duyệt gửi tọa độ đến `POST /api/v1/shipper/location`. Backend xác thực JWT và lấy `user_id` từ phiên đăng nhập.
3. Kafka Producer gửi JSON message vào topic `shipper-gps`, message key là `user_id`.
4. Kafka Consumer đọc message, cập nhật bản ghi hiện tại của Shipper trong `shipper_locations` bằng thao tác upsert.
5. Backend phát message vị trí qua WebSocket cho Admin đang mở bản đồ.
6. Admin lấy snapshot ban đầu qua `GET /api/v1/admin/tracking/locations`; các thay đổi tiếp theo được cập nhật trực tiếp qua WebSocket.

Kafka là tầng truyền sự kiện, không thay thế PostgreSQL. Bảng `shipper_locations` không lưu toàn bộ lịch sử hành trình; chỉ giữ tọa độ mới nhất. Lịch sử trạng thái vận đơn vẫn được quản lý riêng trong `shipment_tracking_events` và `order_status_history`.
