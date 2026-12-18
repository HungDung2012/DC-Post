> **Lưu ý:** Tài liệu ERD dưới đây có thể mô tả mô hình lịch sử. Đối với phiên bản develop hiện tại, xem [quyền sở hữu dữ liệu và hướng dẫn nâng cấp](../backend/DATABASE_OWNERSHIP.md). Admin Service chỉ sở hữu tài khoản nhân sự, hồ sơ Shipper và vị trí GPS mới nhất.

# CHƯƠNG: THIẾT KẾ CƠ SỞ DỮ LIỆU VÀ MÔ HÌNH ERD
## HỆ THỐNG QUẢN LÝ VẬN ĐƠN – SHIPMENT MANAGEMENT SYSTEM

### 1. Tổng quan thiết kế cơ sở dữ liệu

#### 1.1. Mục tiêu thiết kế

Cơ sở dữ liệu của hệ thống Quản lý Vận đơn được xây dựng trên hệ quản trị cơ sở dữ liệu PostgreSQL, sử dụng mô hình cơ sở dữ liệu quan hệ (Relational Database Model).

Mục tiêu của thiết kế là tổ chức và lưu trữ dữ liệu một cách khoa học, bảo đảm tính toàn vẹn, hạn chế dư thừa dữ liệu và hỗ trợ các nghiệp vụ quản lý vận đơn, quản lý nhân viên vận chuyển, theo dõi quá trình giao nhận và giám sát vị trí GPS theo thời gian thực.

Cơ sở dữ liệu được thiết kế nhằm đáp ứng các yêu cầu:

- Quản lý tập trung thông tin tài khoản và phân quyền người dùng.
- Lưu trữ hồ sơ nghiệp vụ của Shop và nhân viên vận chuyển.
- Quản lý thông tin vận đơn, chi tiết hàng hóa và quá trình giao nhận.
- Theo dõi lịch sử thay đổi trạng thái vận đơn.
- Quản lý thông tin kho, sản phẩm và tồn kho.
- Lưu trữ giao dịch thanh toán và hoàn tiền.
- Bổ sung khả năng lưu trữ vị trí GPS mới nhất của nhân viên vận chuyển.
- Bảo đảm tính liên kết giữa các bảng thông qua khóa chính và khóa ngoại.

#### 1.2. Phạm vi cơ sở dữ liệu

Cơ sở dữ liệu gồm 20 bảng nghiệp vụ ban đầu và 01 bảng bổ sung phục vụ chức năng theo dõi GPS.

Các bảng được tổ chức thành 7 nhóm chức năng:

| STT | Nhóm dữ liệu | Số bảng | Chức năng |
|---|---|---:|---|
| 1 | Tài khoản và phân quyền | 3 | Quản lý người dùng và vai trò |
| 2 | Hồ sơ nghiệp vụ | 2 | Quản lý Shop và Shipper |
| 3 | Vận đơn và giao nhận | 6 | Quản lý đơn hàng, chi tiết hàng hóa và trạng thái |
| 4 | Kho và tồn kho | 4 | Quản lý kho, nhân viên kho và hàng tồn |
| 5 | Sản phẩm | 1 | Quản lý danh mục sản phẩm |
| 6 | Thanh toán | 2 | Quản lý thanh toán và hoàn tiền |
| 7 | Lịch sử và định vị | 3 | Theo dõi lịch sử thao tác và vị trí GPS |

Tổng cộng: **21 bảng dữ liệu**.

Lưu ý: Nhóm lịch sử và định vị gồm `order_status_history`, `shipment_tracking_events` và `shipper_locations`. Các bảng có thể tham gia vào nhiều nhóm nghiệp vụ khác nhau tùy cách phân loại.

### 2. Phân tích các thực thể trong hệ thống

#### 2.1. Nhóm tài khoản và phân quyền

**Bảng `users` – Tài khoản người dùng**

Lưu trữ thông tin cơ bản của người dùng trong hệ thống, bao gồm thông tin đăng nhập, họ tên, email, số điện thoại, địa chỉ và trạng thái tài khoản.

Đây là thực thể trung tâm, được liên kết với nhiều thực thể khác như Shipper, Shop, vận đơn và lịch sử thao tác.

- Khóa chính: `user_id`.
- Quan hệ: Một người dùng có thể được gán nhiều vai trò và có thể liên kết với hồ sơ nghiệp vụ tương ứng.

**Bảng `roles` – Vai trò người dùng**

Lưu danh sách các vai trò được sử dụng trong hệ thống.

Hai vai trò chính:
- Admin: Quản trị viên.
- Shipper: Nhân viên vận chuyển.

- Khóa chính: `role_id`.
- Trường `role_name` xác định tên vai trò.

**Bảng `user_roles` – Liên kết tài khoản và vai trò**

Là bảng trung gian thể hiện mối quan hệ nhiều-nhiều giữa `users` và `roles`.

Một tài khoản có thể sở hữu nhiều vai trò và một vai trò có thể được gán cho nhiều tài khoản.

- Khóa ngoại: `user_id` tham chiếu `users.user_id`.
- Khóa ngoại: `role_id` tham chiếu `roles.role_id`.
- Nên bảo đảm mỗi cặp `(user_id, role_id)` không bị trùng lặp.

#### 2.2. Nhóm hồ sơ nghiệp vụ

**Bảng `shops` – Hồ sơ cửa hàng**

Lưu trữ thông tin nghiệp vụ riêng của Shop.

- Khóa chính: `shop_id`.
- Khóa ngoại: `user_id` tham chiếu `users.user_id`.
- Quan hệ một-một tùy chọn với tài khoản người dùng.
- Mỗi tài khoản tối đa có một hồ sơ Shop theo thiết kế hiện tại.

**Bảng `shippers` – Hồ sơ nhân viên vận chuyển**

Lưu trữ các thông tin đặc thù của nhân viên vận chuyển, bao gồm:
- Khu vực phụ trách.
- Phương tiện và biển số xe.
- Số CCCD/CMND (không bắt buộc).
- Ghi chú nghiệp vụ.
- Thông tin quản lý hồ sơ.

- Khóa chính: `shipper_id`.
- Khóa ngoại: `user_id` tham chiếu `users.user_id`.
- Quan hệ một-một tùy chọn với tài khoản người dùng.
- Trường `deleted_at` hỗ trợ cơ chế xóa mềm hồ sơ.

Việc tách riêng bảng `shippers` giúp phân biệt thông tin tài khoản đăng nhập với thông tin nghiệp vụ của nhân viên vận chuyển.

#### 2.3. Nhóm vận đơn và giao nhận

**Bảng `orders` – Vận đơn**

Lưu trữ thông tin tổng thể của một vận đơn, bao gồm thông tin khách hàng, trạng thái và các thông tin nghiệp vụ liên quan.

- Khóa chính: `order_id`.
- Khóa ngoại: `customer_id` tham chiếu `users.user_id`.
- Khóa ngoại: `status_id` tham chiếu `order_statuses.status_id`.

**Bảng `order_items` – Chi tiết vận đơn**

Lưu danh sách các mặt hàng thuộc từng vận đơn.

- Khóa chính: `order_item_id`.
- Khóa ngoại: `order_id` tham chiếu `orders.order_id`.

Một vận đơn có thể chứa nhiều mặt hàng.

**Bảng `order_statuses` – Danh mục trạng thái vận đơn**

Lưu danh mục trạng thái của vận đơn, giúp chuẩn hóa dữ liệu trạng thái và hạn chế việc nhập trạng thái không thống nhất.

- Khóa chính: `status_id`.
- Trường nghiệp vụ: `status_code`, `status_name`.

**Bảng `shipments` – Thông tin giao nhận**

Lưu thông tin giao nhận của vận đơn, mã theo dõi, nhân viên được phân công, trạng thái giao nhận và vị trí kho hiện tại.

- Khóa chính: `shipment_id`.
- Khóa ngoại: `order_id` tham chiếu `orders.order_id`.
- Khóa ngoại: `shipper_id` tham chiếu `users.user_id`.
- Khóa ngoại: `status_id` tham chiếu `shipment_statuses.status_id`.
- Khóa ngoại: `current_warehouse_id` tham chiếu `warehouses.warehouse_id`.

Đặc biệt, trường `order_id` có ràng buộc duy nhất. Vì vậy, theo thiết kế hiện tại, mỗi vận đơn có tối đa một bản ghi giao nhận.

**Lưu ý quan trọng về khóa ngoại Shipper:**

`shipments.shipper_id` tham chiếu trực tiếp `users.user_id`, không tham chiếu `shippers.shipper_id`.

Điều này có nghĩa là hệ thống sử dụng mã tài khoản để xác định nhân viên được phân công giao hàng.

**Bảng `shipment_items` – Chi tiết giao nhận**

Lưu các mặt hàng thuộc một lần giao nhận.

- Khóa ngoại: `shipment_id` tham chiếu `shipments.shipment_id`.
- Khóa ngoại: `order_item_id` tham chiếu `order_items.order_item_id`.

Bảng này liên kết chi tiết hàng hóa của vận đơn với thông tin giao nhận tương ứng.

**Bảng `shipment_statuses` – Danh mục trạng thái giao nhận**

Lưu danh mục trạng thái của quá trình giao nhận, hỗ trợ việc quản lý và cập nhật tiến trình giao hàng.

- Khóa chính: `status_id`.
- Trường nghiệp vụ: `status_code`, `status_name`.

#### 2.4. Nhóm lịch sử và theo dõi

**Bảng `order_status_history` – Lịch sử trạng thái vận đơn**

Ghi nhận các lần thay đổi trạng thái của vận đơn.

Các thông tin liên kết:
- `order_id`: vận đơn được cập nhật.
- `old_status_id`: trạng thái trước đó.
- `new_status_id`: trạng thái sau khi cập nhật.
- `changed_by`: tài khoản thực hiện thao tác.

Bảng giúp truy xuất quá trình thay đổi trạng thái và hỗ trợ kiểm tra lịch sử nghiệp vụ.

**Bảng `shipment_tracking_events` – Sự kiện theo dõi giao nhận**

Lưu các sự kiện phát sinh trong quá trình giao nhận, chẳng hạn như cập nhật tiến trình, quét hoặc thay đổi trạng thái.

Các khóa ngoại:
- `shipment_id` tham chiếu `shipments.shipment_id`.
- `status_id` tham chiếu `shipment_statuses.status_id`.
- `scanned_by` tham chiếu `users.user_id`.

Các trường người thao tác có thể để trống nếu sự kiện không gắn với một tài khoản cụ thể.

#### 2.5. Nhóm kho, sản phẩm và tồn kho

**Bảng `warehouses` – Kho hàng**

Lưu trữ thông tin các kho hàng trong hệ thống.

- Khóa chính: `warehouse_id`.

**Bảng `warehouse_staff` – Nhân viên kho**

Liên kết tài khoản nhân viên với kho làm việc.

- Khóa ngoại: `warehouse_id` tham chiếu `warehouses.warehouse_id`.
- Khóa ngoại: `user_id` tham chiếu `users.user_id`.

Đây là bảng liên kết giữa người dùng và kho.

**Bảng `products` – Sản phẩm**

Lưu trữ danh mục sản phẩm được sử dụng trong các nghiệp vụ vận đơn và quản lý tồn kho.

- Khóa chính: `product_id`.

**Bảng `inventory` – Tồn kho**

Theo dõi số lượng sản phẩm tại từng kho.

- Khóa ngoại: `warehouse_id` tham chiếu `warehouses.warehouse_id`.
- Khóa ngoại: `product_id` tham chiếu `products.product_id`.

Bảng giúp xác định tình trạng tồn kho của từng sản phẩm tại từng địa điểm lưu trữ.

**Bảng `inventory_transactions` – Giao dịch tồn kho**

Ghi nhận các hoạt động nhập, xuất hoặc điều chỉnh hàng tồn.

Các khóa ngoại:
- `product_id` tham chiếu `products.product_id`.
- `warehouse_id` tham chiếu `warehouses.warehouse_id`.
- `shipment_id` tham chiếu `shipments.shipment_id` khi giao dịch liên quan đến vận đơn.
- `performed_by` tham chiếu `users.user_id` khi xác định được người thực hiện.

#### 2.6. Nhóm thanh toán

**Bảng `payments` – Thanh toán**

Lưu trữ thông tin giao dịch thanh toán của vận đơn.

- Khóa chính: `payment_id`.
- Khóa ngoại: `order_id` tham chiếu `orders.order_id`.

**Bảng `refunds` – Hoàn tiền**

Lưu thông tin hoàn tiền phát sinh từ giao dịch thanh toán.

- Khóa chính: `refund_id`.
- Khóa ngoại: `payment_id` tham chiếu `payments.payment_id`.

Việc tách riêng thanh toán và hoàn tiền giúp hệ thống quản lý các giao dịch tài chính rõ ràng hơn.

#### 2.7. Nhóm định vị GPS

**Bảng `shipper_locations` – Vị trí GPS mới nhất**

Đây là bảng được bổ sung để phục vụ chức năng theo dõi vị trí nhân viên vận chuyển theo thời gian thực.

Các trường dữ liệu:

| Trường | Kiểu dữ liệu | Ý nghĩa |
|---|---|---|
| location_id | BIGINT | Khóa chính |
| user_id | BIGINT | Mã tài khoản Shipper, duy nhất |
| latitude | DOUBLE PRECISION | Vĩ độ |
| longitude | DOUBLE PRECISION | Kinh độ |
| accuracy_m | DOUBLE PRECISION | Độ chính xác ước lượng (mét) |
| speed_mps | DOUBLE PRECISION | Tốc độ di chuyển (mét/giây) |
| heading_deg | DOUBLE PRECISION | Hướng di chuyển (độ) |
| recorded_at | TIMESTAMPTZ | Thời gian thiết bị ghi nhận |
| received_at | TIMESTAMPTZ | Thời gian Backend tiếp nhận |

Quan hệ dữ liệu:
- `user_id` liên kết với `users.user_id`.
- Mỗi tài khoản Shipper có tối đa một bản ghi vị trí mới nhất.
- Việc lưu trữ được thực hiện theo cơ chế cập nhật bản ghi hiện tại (UPSERT).

Bảng này không thay thế lịch sử giao nhận và không lưu toàn bộ hành trình GPS. Lịch sử nghiệp vụ vẫn được lưu trong các bảng theo dõi tương ứng.

### 3. Mô hình quan hệ giữa các thực thể

#### 3.1. Các quan hệ chính

| STT | Thực thể thứ nhất | Quan hệ | Thực thể thứ hai | Ý nghĩa |
|---|---|---|---|---|
| 1 | Users | 1-N | User_Roles | Một tài khoản có thể có nhiều vai trò |
| 2 | Roles | 1-N | User_Roles | Một vai trò có thể được gán cho nhiều tài khoản |
| 3 | Users | 1-0..1 | Shippers | Một tài khoản tối đa có một hồ sơ Shipper |
| 4 | Users | 1-0..1 | Shops | Một tài khoản tối đa có một hồ sơ Shop |
| 5 | Users | 1-N | Orders | Một người dùng có thể tạo nhiều vận đơn |
| 6 | Users | 1-N | Shipments | Một Shipper có thể được phân công nhiều lần giao nhận |
| 7 | Order_Statuses | 1-N | Orders | Một trạng thái có thể áp dụng cho nhiều vận đơn |
| 8 | Orders | 1-N | Order_Items | Một vận đơn có nhiều mặt hàng |
| 9 | Orders | 1-0..1 | Shipments | Một vận đơn có tối đa một bản ghi giao nhận |
| 10 | Shipment_Statuses | 1-N | Shipments | Một trạng thái giao nhận có thể áp dụng cho nhiều bản ghi |
| 11 | Shipments | 1-N | Shipment_Items | Một lần giao nhận có thể có nhiều mặt hàng |
| 12 | Shipments | 1-N | Shipment_Tracking_Events | Một lần giao nhận có nhiều sự kiện theo dõi |
| 13 | Orders | 1-N | Order_Status_History | Một vận đơn có nhiều lần thay đổi trạng thái |
| 14 | Warehouses | 1-N | Warehouse_Staff | Một kho có nhiều nhân viên |
| 15 | Products | 1-N | Inventory | Một sản phẩm có thể tồn tại tại nhiều kho |
| 16 | Warehouses | 1-N | Inventory | Một kho lưu trữ nhiều sản phẩm |
| 17 | Orders | 1-N | Payments | Một vận đơn có thể phát sinh nhiều giao dịch thanh toán |
| 18 | Payments | 1-N | Refunds | Một giao dịch có thể phát sinh nhiều bản ghi hoàn tiền |
| 19 | Users | 1-0..1 | Shipper_Locations | Một tài khoản tối đa có một vị trí GPS mới nhất |

Lưu ý: Quan hệ 1-N thể hiện lực lượng quan hệ theo thiết kế. Các trường người thao tác hoặc trường nghiệp vụ tùy chọn có thể cho phép giá trị NULL. Cần đối chiếu thêm các ràng buộc thực tế trong PostgreSQL để xác định đầy đủ tính bắt buộc.

#### 3.2. Sơ đồ ERD tổng thể

Sơ đồ dưới đây thể hiện các thực thể, khóa chính, khóa ngoại và những quan hệ nghiệp vụ chính trong hệ thống.

```mermaid
erDiagram
    USERS {
        BIGINT user_id PK
    }
    ROLES {
        BIGINT role_id PK
        VARCHAR role_name UK
    }
    USER_ROLES {
        BIGINT user_id FK
        BIGINT role_id FK
    }
    SHOPS {
        BIGINT shop_id PK
        BIGINT user_id FK,UK
    }
    SHIPPERS {
        BIGINT shipper_id PK
        BIGINT user_id FK,UK
        TIMESTAMP deleted_at
    }
    ORDERS {
        BIGINT order_id PK
        BIGINT customer_id FK
        BIGINT status_id FK
    }
    ORDER_ITEMS {
        BIGINT order_item_id PK
        BIGINT order_id FK
    }
    ORDER_STATUSES {
        BIGINT status_id PK
    }
    SHIPMENTS {
        BIGINT shipment_id PK
        BIGINT order_id FK,UK
        BIGINT shipper_id FK
        BIGINT status_id FK
        BIGINT current_warehouse_id FK
    }
    SHIPMENT_ITEMS {
        BIGINT shipment_id FK
        BIGINT order_item_id FK
    }
    SHIPMENT_STATUSES {
        BIGINT status_id PK
    }
    ORDER_STATUS_HISTORY {
        BIGINT order_id FK
        BIGINT old_status_id FK
        BIGINT new_status_id FK
        BIGINT changed_by FK
    }
    SHIPMENT_TRACKING_EVENTS {
        BIGINT shipment_id FK
        BIGINT status_id FK
        BIGINT scanned_by FK
    }
    WAREHOUSES {
        BIGINT warehouse_id PK
    }
    WAREHOUSE_STAFF {
        BIGINT warehouse_id FK
        BIGINT user_id FK
    }
    PRODUCTS {
        BIGINT product_id PK
    }
    INVENTORY {
        BIGINT warehouse_id FK
        BIGINT product_id FK
    }
    INVENTORY_TRANSACTIONS {
        BIGINT product_id FK
        BIGINT warehouse_id FK
        BIGINT shipment_id FK
        BIGINT performed_by FK
    }
    PAYMENTS {
        BIGINT payment_id PK
        BIGINT order_id FK
    }
    REFUNDS {
        BIGINT refund_id PK
        BIGINT payment_id FK
    }
    SHIPPER_LOCATIONS {
        BIGINT location_id PK
        BIGINT user_id UK
        DOUBLE latitude
        DOUBLE longitude
        TIMESTAMPTZ recorded_at
        TIMESTAMPTZ received_at
    }

    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o| SHOPS : owns
    USERS ||--o| SHIPPERS : owns

    USERS ||--o{ ORDERS : customer
    USERS ||--o{ SHIPMENTS : assigned_shipper

    ORDER_STATUSES ||--o{ ORDERS : classifies
    ORDERS ||--o{ ORDER_ITEMS : contains
    ORDERS ||--o| SHIPMENTS : fulfilled_by
    SHIPMENT_STATUSES ||--o{ SHIPMENTS : classifies

    SHIPMENTS ||--o{ SHIPMENT_ITEMS : contains
    ORDER_ITEMS ||--o{ SHIPMENT_ITEMS : references

    ORDERS ||--o{ ORDER_STATUS_HISTORY : history
    ORDER_STATUSES ||--o{ ORDER_STATUS_HISTORY : old_status
    ORDER_STATUSES ||--o{ ORDER_STATUS_HISTORY : new_status
    USERS o|--o{ ORDER_STATUS_HISTORY : changed_by

    SHIPMENTS ||--o{ SHIPMENT_TRACKING_EVENTS : records
    SHIPMENT_STATUSES ||--o{ SHIPMENT_TRACKING_EVENTS : status
    USERS o|--o{ SHIPMENT_TRACKING_EVENTS : scanned_by

    USERS ||--o{ WAREHOUSE_STAFF : works_at
    WAREHOUSES ||--o{ WAREHOUSE_STAFF : assigns

    WAREHOUSES ||--o{ INVENTORY : stores
    PRODUCTS ||--o{ INVENTORY : stocked_as

    PRODUCTS ||--o{ INVENTORY_TRANSACTIONS : moved_as
    WAREHOUSES ||--o{ INVENTORY_TRANSACTIONS : records
    SHIPMENTS o|--o{ INVENTORY_TRANSACTIONS : relates_to
    USERS o|--o{ INVENTORY_TRANSACTIONS : performs

    ORDERS ||--o{ PAYMENTS : paid_by
    PAYMENTS ||--o{ REFUNDS : refunded_by

    USERS ||--o| SHIPPER_LOCATIONS : latest_location
```

**Chú thích:**

- PK (Primary Key): Khóa chính, xác định duy nhất mỗi bản ghi.
- FK (Foreign Key): Khóa ngoại, liên kết dữ liệu giữa các bảng.
- UK (Unique Key): Ràng buộc duy nhất, không cho phép trùng lặp giá trị.
- 1-N: Một bản ghi ở bảng thứ nhất có thể liên kết với nhiều bản ghi ở bảng thứ hai.
- 1-0..1: Một bản ghi có thể liên kết với tối đa một bản ghi ở bảng còn lại.

Sơ đồ thể hiện các khóa và quan hệ đã được mô tả trong tài liệu thiết kế. Đối với các bảng chưa nêu tên khóa chính cụ thể, cần đối chiếu struct thực tế trong mã nguồn trước khi hoàn thiện sơ đồ vật lý.

### 4. Phân tích các quan hệ đặc biệt

#### 4.1. Quan hệ nhiều-nhiều giữa Users và Roles

Trong hệ thống, một tài khoản có thể đồng thời sở hữu nhiều vai trò. Ngược lại, mỗi vai trò có thể được gán cho nhiều tài khoản.

Để biểu diễn quan hệ này, hệ thống sử dụng bảng trung gian `user_roles`.

Mô hình:

```text
USERS
  |
  | 1-N
  |
USER_ROLES
  |
  | N-1
  |
ROLES
```

Việc sử dụng bảng trung gian giúp hệ thống linh hoạt trong việc bổ sung vai trò và quản lý quyền truy cập.

#### 4.2. Quan hệ giữa Users, Shippers và Shipments

Đây là quan hệ quan trọng nhất trong nghiệp vụ giao hàng.

- `users` quản lý tài khoản đăng nhập.
- `shippers` lưu thông tin nghiệp vụ của nhân viên.
- `shipments` lưu thông tin giao nhận và tài khoản Shipper được phân công.

Sơ đồ:

```text
USERS
  |
  +------ SHIPPERS
  |
  +------ SHIPMENTS
```

Hai trường có ý nghĩa khác nhau:

- `shippers.shipper_id`: Mã hồ sơ nhân viên vận chuyển.
- `shippers.user_id`: Mã tài khoản sở hữu hồ sơ.
- `shipments.shipper_id`: Mã tài khoản Shipper được phân công, tham chiếu `users.user_id`.

Không được nhầm lẫn giữa mã hồ sơ Shipper và mã tài khoản người dùng.

#### 4.3. Quan hệ giữa Orders và Shipments

Một vận đơn có thể chưa được tạo bản ghi giao nhận hoặc đã có một bản ghi giao nhận tương ứng.

Trường `shipments.order_id` được thiết kế có ràng buộc duy nhất.

Vì vậy, quan hệ được xác định là:

```text
ORDERS 1 -------- 0..1 SHIPMENTS
```

Thiết kế này bảo đảm mỗi vận đơn có tối đa một bản ghi giao nhận trong phạm vi hệ thống hiện tại.

#### 4.4. Quan hệ giữa Users và Shipper_Locations

Mỗi Shipper được xác định bằng tài khoản người dùng.

Khi Shipper chia sẻ vị trí, hệ thống sử dụng `user_id` để xác định chủ sở hữu dữ liệu GPS.

Trường `shipper_locations.user_id` được thiết kế duy nhất để mỗi tài khoản chỉ có một bản ghi vị trí mới nhất.

Quan hệ:

```text
USERS 1 -------- 0..1 SHIPPER_LOCATIONS
```

Liên kết này được xác định về mặt nghiệp vụ. Cần kiểm tra migration thực tế để xác nhận khóa ngoại vật lý đã được tạo trong PostgreSQL.

### 5. Các ràng buộc toàn vẹn dữ liệu

#### 5.1. Toàn vẹn thực thể

Mỗi bảng cần có khóa chính để xác định duy nhất từng bản ghi.

Các khóa chính được xác định trong tài liệu gồm:

- `users.user_id`
- `roles.role_id`
- `shops.shop_id`
- `shippers.shipper_id`
- `orders.order_id`
- `order_items.order_item_id`
- `order_statuses.status_id`
- `shipments.shipment_id`
- `shipment_statuses.status_id`
- `products.product_id`
- `warehouses.warehouse_id`
- `payments.payment_id`
- `refunds.refund_id`
- `shipper_locations.location_id`

Các bảng trung gian và bảng lịch sử cần đối chiếu khóa chính thực tế trong mã nguồn.

#### 5.2. Toàn vẹn tham chiếu

Các khóa ngoại phải tham chiếu đến bản ghi hợp lệ trong bảng cha.

Ví dụ:

- Không tạo `shipments` với `order_id` không tồn tại.
- Không gán Shipper bằng `user_id` không tồn tại.
- Không tạo chi tiết vận đơn khi vận đơn chưa tồn tại.
- Không tạo giao dịch hoàn tiền khi giao dịch thanh toán không tồn tại.
- Không ghi nhận sự kiện giao nhận cho một shipment không tồn tại.

#### 5.3. Toàn vẹn miền dữ liệu

Các trường dữ liệu cần được kiểm soát theo kiểu và phạm vi hợp lệ.

Đối với GPS:
- Latitude nằm trong khoảng -90 đến 90.
- Longitude nằm trong khoảng -180 đến 180.
- Accuracy không âm.
- Speed không âm khi có dữ liệu.
- Heading nằm trong khoảng 0 đến 360 độ khi có dữ liệu.

Đối với tài khoản:
- Email phải đúng định dạng.
- Mật khẩu phải được mã hóa trước khi lưu.
- Trạng thái tài khoản chỉ nhận các giá trị được hệ thống quy định.

Đối với trạng thái vận đơn và giao nhận, nên sử dụng các mã trạng thái thống nhất từ bảng danh mục thay vì nhập chuỗi tùy ý.

### 6. Nguyên tắc chuẩn hóa dữ liệu

Thiết kế cơ sở dữ liệu hướng đến việc hạn chế dư thừa và bảo đảm tính nhất quán theo các nguyên tắc chuẩn hóa.

**Dạng chuẩn thứ nhất (1NF)**

Mỗi trường dữ liệu lưu một giá trị đơn, không gộp nhiều thông tin độc lập vào cùng một trường.

Ví dụ: Thông tin tài khoản, thông tin Shop và thông tin Shipper được tổ chức riêng theo các bảng tương ứng.

**Dạng chuẩn thứ hai (2NF)**

Các thuộc tính không khóa cần phụ thuộc đầy đủ vào khóa chính của thực thể.

Đối với các bảng liên kết, cần bảo đảm các thuộc tính nghiệp vụ không phụ thuộc vào một phần khóa ghép.

**Dạng chuẩn thứ ba (3NF)**

Các thuộc tính không khóa cần phụ thuộc vào khóa chính, tránh phụ thuộc bắc cầu không cần thiết.

Ví dụ:
- Thông tin vai trò được lưu riêng trong `roles`.
- Trạng thái vận đơn được lưu riêng trong `order_statuses`.
- Trạng thái giao nhận được lưu riêng trong `shipment_statuses`.
- Thông tin tài khoản được tách khỏi hồ sơ nghiệp vụ Shipper.

Cách tổ chức này giúp giảm sự trùng lặp, thuận tiện khi cập nhật và mở rộng hệ thống.

Lưu ý: Việc xác nhận toàn bộ lược đồ đạt một dạng chuẩn cụ thể cần dựa trên đầy đủ danh sách thuộc tính và các phụ thuộc hàm của từng bảng.

### 7. Thiết kế xử lý dữ liệu khi xóa nhân viên vận chuyển

Trong hệ thống giao nhận, việc xóa nhân viên cần được thực hiện thận trọng vì dữ liệu Shipper có thể đã được tham chiếu bởi vận đơn và lịch sử giao nhận.

Quy tắc xử lý:

1. Kiểm tra Shipper có vận đơn chưa hoàn tất hay không.
2. Nếu còn vận đơn đang xử lý, từ chối xóa và yêu cầu xử lý nghiệp vụ trước.
3. Nếu không có dữ liệu nghiệp vụ tham chiếu, có thể xóa tài khoản, liên kết vai trò và hồ sơ trong cùng một transaction.
4. Nếu đã có lịch sử giao nhận, ưu tiên xóa mềm hồ sơ Shipper thông qua `deleted_at`.
5. Khóa tài khoản, thu hồi quyền Shipper và ẩn thông tin liên hệ theo chính sách dữ liệu.
6. Giữ lại bản ghi `users` nếu còn được tham chiếu bởi các bảng lịch sử hoặc giao nhận.

Việc này giúp bảo toàn lịch sử vận đơn, tránh lỗi khóa ngoại và duy trì khả năng truy xuất thông tin nghiệp vụ.

### 8. Nguyên tắc giao dịch Transaction

Các nghiệp vụ ảnh hưởng đến nhiều bảng cần được thực hiện trong cùng một transaction để bảo đảm tính nhất quán.

Một số nghiệp vụ tiêu biểu:

| Nghiệp vụ | Các bảng liên quan |
|---|---|
| Tạo tài khoản Shipper | users, roles, user_roles, shippers |
| Cập nhật hồ sơ Shipper | users, shippers |
| Cập nhật quyền truy cập | users, user_roles |
| Xóa nhân viên | users, user_roles, shippers |
| Cập nhật trạng thái vận đơn | orders, order_status_history |
| Cập nhật trạng thái giao nhận | shipments, shipment_tracking_events |
| Cập nhật vị trí GPS | shipper_locations |

Nếu xảy ra lỗi trong quá trình xử lý, transaction cần được rollback để tránh tình trạng dữ liệu chỉ được cập nhật một phần.

Đối với GPS, Kafka là tầng truyền tải sự kiện, còn PostgreSQL là nơi lưu trữ vị trí mới nhất.

### 9. Mô hình dữ liệu mở rộng cho GPS

#### 9.1. Lý do bổ sung bảng shipper_locations

Chức năng theo dõi GPS yêu cầu hệ thống cập nhật vị trí Shipper liên tục. Nếu mỗi lần nhận tọa độ đều tạo một bản ghi mới, dữ liệu có thể tăng nhanh và gây tốn tài nguyên.

Do đó, hệ thống sử dụng bảng `shipper_locations` để lưu vị trí mới nhất của từng tài khoản.

#### 9.2. Quy trình cập nhật

```text
Shipper Browser
      |
      v
Geolocation API
      |
      v
Backend Go
      |
      v
Kafka Producer
      |
      v
Apache Kafka
      |
      v
Kafka Consumer
      |
      v
PostgreSQL
      |
      v
WebSocket
      |
      v
Admin Tracking Map
```

Quy trình thực hiện:

1. Shipper bật chức năng chia sẻ GPS.
2. Trình duyệt thu thập tọa độ thông qua Geolocation API.
3. Frontend gửi dữ liệu đến Backend bằng REST API.
4. Backend xác thực JWT và xác định tài khoản gửi dữ liệu.
5. Kafka Producer gửi message vào topic `shipper-gps`.
6. Kafka Consumer tiếp nhận và cập nhật vị trí mới nhất trong PostgreSQL.
7. Backend phát dữ liệu mới qua WebSocket.
8. Giao diện Admin nhận dữ liệu và cập nhật marker trên bản đồ.

#### 9.3. Vai trò của từng thành phần

| Thành phần | Trách nhiệm |
|---|---|
| Geolocation API | Thu thập tọa độ thiết bị |
| Frontend | Gửi tọa độ về Backend |
| Backend Go | Xác thực và xử lý dữ liệu |
| Kafka Producer | Đưa message vào Kafka |
| Apache Kafka | Truyền tải sự kiện GPS |
| Kafka Consumer | Tiếp nhận và xử lý message |
| PostgreSQL | Lưu vị trí mới nhất |
| WebSocket | Phát dữ liệu đến Admin |
| Leaflet | Hiển thị vị trí trên bản đồ |

### 10. Đánh giá thiết kế cơ sở dữ liệu

Thiết kế cơ sở dữ liệu đáp ứng các yêu cầu chính của hệ thống thông qua việc phân tách dữ liệu theo từng nhóm nghiệp vụ, sử dụng khóa chính và khóa ngoại để thiết lập quan hệ giữa các bảng.

Một số ưu điểm:

- Thông tin tài khoản được tách biệt với hồ sơ nghiệp vụ.
- Cơ chế phân quyền linh hoạt thông qua bảng liên kết nhiều-nhiều.
- Dữ liệu vận đơn, giao nhận và lịch sử được tổ chức riêng.
- Các danh mục trạng thái được chuẩn hóa.
- Dữ liệu kho, sản phẩm, tồn kho và thanh toán có thể mở rộng độc lập.
- Bảng GPS được bổ sung mà không thay thế các bảng nghiệp vụ hiện có.
- Cơ chế transaction giúp hạn chế sai lệch dữ liệu khi thực hiện các nghiệp vụ liên quan đến nhiều bảng.

Bên cạnh đó, hệ thống vẫn có thể mở rộng trong tương lai theo hướng lưu lịch sử hành trình GPS, thống kê hiệu suất giao hàng, tính toán khoảng cách và thời gian giao hàng dự kiến.

### 11. Kết luận

Mô hình ERD của Hệ thống Quản lý Vận đơn được xây dựng nhằm phản ánh các thực thể và mối quan hệ cốt lõi trong quá trình quản lý tài khoản, vận đơn, giao nhận và theo dõi vị trí nhân viên vận chuyển.

Việc sử dụng mô hình cơ sở dữ liệu quan hệ kết hợp với các ràng buộc khóa chính, khóa ngoại, quan hệ một-nhiều và nhiều-nhiều giúp duy trì tính toàn vẹn dữ liệu và hỗ trợ các nghiệp vụ một cách nhất quán.

Việc bổ sung bảng `shipper_locations` cùng cơ chế truyền tải dữ liệu qua Apache Kafka và cập nhật qua WebSocket mở rộng khả năng giám sát vị trí Shipper theo thời gian thực.

Như vậy, cơ sở dữ liệu không chỉ đáp ứng phạm vi chức năng hiện tại mà còn tạo nền tảng để phát triển hệ thống quản lý vận đơn và giao nhận trong các giai đoạn tiếp theo.