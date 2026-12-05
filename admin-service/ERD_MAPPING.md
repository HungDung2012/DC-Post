# ÁNH XẠ ERD VỚI HỆ THỐNG QUẢN LÝ VẬN ĐƠN

## 1. Tổng quan

Cơ sở dữ liệu của hệ thống quản lý vận đơn được thiết kế nhằm quản lý tập trung thông tin tài khoản, phân quyền người dùng, vận đơn, giao nhận, kho hàng, tồn kho và thanh toán.

Hệ thống sử dụng **20 bảng dữ liệu**, được chia thành các nhóm chức năng có quan hệ với nhau thông qua khóa chính và khóa ngoại.

Ngoài các bảng chính theo mô hình ERD, hệ thống bổ sung hai bảng `shops` và `shippers` để lưu trữ hồ sơ nghiệp vụ riêng cho Shop và nhân viên vận chuyển.

## 2. Cấu trúc cơ sở dữ liệu

| STT | Tên bảng | Chức năng |
|---:|---|---|
| 1 | `users` | Quản lý tài khoản người dùng |
| 2 | `roles` | Quản lý danh sách vai trò |
| 3 | `user_roles` | Liên kết tài khoản với vai trò |
| 4 | `shops` | Lưu hồ sơ Shop |
| 5 | `shippers` | Lưu hồ sơ nhân viên vận chuyển |
| 6 | `warehouses` | Quản lý thông tin kho |
| 7 | `warehouse_staff` | Quản lý nhân viên kho |
| 8 | `orders` | Lưu thông tin vận đơn |
| 9 | `order_statuses` | Quản lý trạng thái vận đơn |
| 10 | `order_items` | Lưu chi tiết hàng hóa trong vận đơn |
| 11 | `order_status_history` | Lưu lịch sử thay đổi trạng thái vận đơn |
| 12 | `shipments` | Quản lý thông tin giao nhận |
| 13 | `shipment_statuses` | Quản lý trạng thái giao nhận |
| 14 | `shipment_items` | Lưu chi tiết hàng hóa giao nhận |
| 15 | `shipment_tracking_events` | Lưu lịch sử theo dõi giao hàng |
| 16 | `products` | Quản lý thông tin sản phẩm |
| 17 | `inventory` | Theo dõi số lượng tồn kho |
| 18 | `inventory_transactions` | Lưu lịch sử giao dịch tồn kho |
| 19 | `payments` | Quản lý thanh toán |
| 20 | `refunds` | Quản lý hoàn tiền |

## 3. Phân nhóm chức năng

### 3.1. Quản lý tài khoản và phân quyền

- `users`: Lưu thông tin tài khoản, email, số điện thoại và trạng thái người dùng.
- `roles`: Lưu danh sách vai trò trong hệ thống.
- `user_roles`: Liên kết người dùng với các vai trò tương ứng.

Quan hệ giữa `users` và `roles` được tổ chức thông qua bảng trung gian `user_roles`, giúp quản lý phân quyền linh hoạt.

### 3.2. Quản lý hồ sơ nghiệp vụ

- `shops`: Lưu thông tin hồ sơ Shop. Trường `user_id` tham chiếu đến tài khoản trong bảng `users`.
- `shippers`: Lưu khu vực phụ trách, phương tiện và ghi chú của nhân viên vận chuyển. Trường `user_id` tham chiếu đến `users.user_id`.

Việc tách hai bảng này giúp phân biệt thông tin tài khoản đăng nhập với thông tin phục vụ hoạt động nghiệp vụ.

### 3.3. Quản lý kho hàng

- `warehouses`: Lưu thông tin các kho hàng.
- `warehouse_staff`: Liên kết nhân viên với kho được phân công.
- `products`: Lưu thông tin sản phẩm.
- `inventory`: Theo dõi số lượng tồn kho.
- `inventory_transactions`: Ghi nhận các giao dịch làm thay đổi số lượng tồn kho.

Nhóm bảng này hỗ trợ quản lý hàng hóa và theo dõi biến động tồn kho trong quá trình vận hành.

### 3.4. Quản lý vận đơn

- `orders`: Lưu thông tin chính của vận đơn.
- `order_statuses`: Quản lý danh mục trạng thái vận đơn.
- `order_items`: Lưu danh sách hàng hóa thuộc từng vận đơn.
- `order_status_history`: Ghi nhận lịch sử thay đổi trạng thái và tài khoản thực hiện.

### 3.5. Quản lý giao nhận

- `shipments`: Lưu thông tin giao nhận gắn với vận đơn.
- `shipment_statuses`: Quản lý danh mục trạng thái giao nhận.
- `shipment_items`: Liên kết hàng hóa trong vận đơn với quá trình giao nhận.
- `shipment_tracking_events`: Lưu các sự kiện theo dõi giao hàng, thời gian và tài khoản thực hiện.

**Lưu ý về khóa ngoại:** Trường `shipments.shipper_id` tham chiếu trực tiếp đến `users.user_id`, không tham chiếu đến `shippers.shipper_id`.

Bảng `shippers` chỉ lưu hồ sơ nghiệp vụ, còn bảng `users` quản lý tài khoản và định danh người thực hiện thao tác.

### 3.6. Quản lý thanh toán

- `payments`: Lưu thông tin thanh toán của vận đơn.
- `refunds`: Lưu thông tin hoàn tiền liên quan đến giao dịch thanh toán.

Việc tách riêng hai bảng giúp quản lý quá trình thanh toán và hoàn tiền rõ ràng hơn.

## 4. Các mối quan hệ giữa các bảng

Các bảng trong cơ sở dữ liệu được liên kết với nhau thông qua khóa chính và khóa ngoại nhằm đảm bảo tính toàn vẹn và nhất quán dữ liệu.

### 4.1. Quan hệ tài khoản và phân quyền

| Bảng nguồn | Bảng đích | Khóa liên kết |
|---|---|---|
| users | user_roles | user_id |
| roles | user_roles | role_id |
| users | shops | user_id |
| users | shippers | user_id |
| users | warehouse_staff | user_id |
| warehouses | warehouse_staff | warehouse_id |

### 4.2. Quan hệ quản lý vận đơn

| Bảng nguồn | Bảng đích | Khóa liên kết |
|---|---|---|
| users | orders | customer_id |
| order_statuses | orders | status_id |
| orders | order_items | order_id |
| products | order_items | product_id |
| orders | order_status_history | order_id |
| order_statuses | order_status_history | old_status_id, new_status_id |
| users | order_status_history | changed_by |

### 4.3. Quan hệ quản lý giao nhận

| Bảng nguồn | Bảng đích | Khóa liên kết |
|---|---|---|
| orders | shipments | order_id |
| users | shipments | shipper_id |
| shipment_statuses | shipments | status_id |
| warehouses | shipments | current_warehouse_id |
| shipments | shipment_items | shipment_id |
| order_items | shipment_items | order_item_id |
| shipments | shipment_tracking_events | shipment_id |
| shipment_statuses | shipment_tracking_events | status_id |
| warehouses | shipment_tracking_events | warehouse_id, from_warehouse_id |
| users | shipment_tracking_events | scanned_by |

### 4.4. Quan hệ quản lý kho và tồn kho

| Bảng nguồn | Bảng đích | Khóa liên kết |
|---|---|---|
| warehouses | inventory | warehouse_id |
| products | inventory | product_id |
| products | inventory_transactions | product_id |
| warehouses | inventory_transactions | warehouse_id |
| shipments | inventory_transactions | shipment_id |
| users | inventory_transactions | performed_by |

### 4.5. Quan hệ thanh toán và hoàn tiền

| Bảng nguồn | Bảng đích | Khóa liên kết |
|---|---|---|
| orders | payments | order_id |
| payments | refunds | payment_id |

Các quan hệ trên được triển khai bằng khóa ngoại trong PostgreSQL. Một số trường khóa ngoại được cho phép NULL để phù hợp với từng giai đoạn xử lý nghiệp vụ, chẳng hạn nhân viên vận chuyển chưa được phân công hoặc giao dịch tồn kho chưa gắn với một vận đơn cụ thể.

Các bảng trung gian như `user_roles` và `warehouse_staff` hỗ trợ thiết lập quan hệ nhiều - nhiều giữa tài khoản với vai trò và giữa nhân viên với kho hàng.

## 5. Các quy tắc nghiệp vụ

### 5.1. Quan hệ giữa vận đơn và giao nhận

Trong phạm vi chương trình, mỗi vận đơn có tối đa một bản ghi tương ứng trong bảng `shipments`.

Trường `shipments.order_id` được sử dụng để liên kết với bảng `orders`.

### 5.2. Quản lý nhân viên vận chuyển

Thông tin tài khoản nhân viên vận chuyển được quản lý trong bảng `users`, còn thông tin nghiệp vụ được lưu trong bảng `shippers`.

Khi phân công giao hàng, `shipments.shipper_id` lưu mã tài khoản của nhân viên vận chuyển.

### 5.3. Quản lý lịch sử trạng thái

Khi trạng thái vận đơn thay đổi, hệ thống cập nhật trạng thái hiện tại và ghi nhận thông tin thay đổi vào `order_status_history`.

Đối với quá trình giao nhận, các sự kiện được ghi nhận trong `shipment_tracking_events`.

### 5.4. Đảm bảo tính nhất quán dữ liệu

Các thao tác cập nhật trạng thái được thực hiện trong transaction. Việc cập nhật dữ liệu chính và ghi nhận lịch sử được thực hiện trong cùng một giao dịch.

Nếu xảy ra lỗi, transaction được rollback nhằm tránh tình trạng dữ liệu trạng thái và lịch sử không đồng bộ.

## 6. Nguyên tắc thiết kế

Cơ sở dữ liệu được tổ chức theo các nguyên tắc:

- Phân chia dữ liệu theo từng nhóm nghiệp vụ.
- Sử dụng khóa chính để định danh bản ghi.
- Sử dụng khóa ngoại để liên kết giữa các bảng.
- Tách dữ liệu tài khoản khỏi hồ sơ nghiệp vụ.
- Tách trạng thái hiện tại khỏi dữ liệu lịch sử.
- Sử dụng transaction đối với các thao tác cần đảm bảo tính nhất quán.

## 7. Kết luận

Mô hình cơ sở dữ liệu gồm 20 bảng đáp ứng các chức năng quản lý tài khoản, phân quyền, vận đơn, giao nhận, kho hàng và thanh toán.

Việc tổ chức dữ liệu thành các nhóm chức năng riêng biệt giúp hệ thống dễ quản lý, thuận tiện trong quá trình phát triển và hỗ trợ mở rộng các nghiệp vụ khi cần thiết.