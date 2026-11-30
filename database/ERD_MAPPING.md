# THIẾT KẾ CƠ SỞ DỮ LIỆU – PHÂN HỆ ADMIN

## 1. Tổng quan

Cơ sở dữ liệu của phân hệ Admin được xây dựng trên PostgreSQL, dựa trên mô hình ERD của hệ thống quản lý vận đơn DC Post.

Thiết kế đảm bảo tính toàn vẹn dữ liệu, quản lý các mối quan hệ giữa các thực thể và hỗ trợ tích hợp với các phân hệ khác trong hệ thống.

## 2. Phân nhóm dữ liệu

| Nhóm nghiệp vụ | Các bảng |
|---|---|
| Người dùng và phân quyền | users, roles, user_roles |
| Cửa hàng và nhân viên giao hàng | shops, shippers |
| Quản lý vận đơn | orders, order_items, order_statuses, order_status_history |
| Quản lý vận chuyển | shipments, shipment_items, shipment_statuses, shipment_tracking_events |
| Quản lý kho | warehouses, warehouse_staff, inventory, inventory_transactions |
| Quản lý sản phẩm | products |
| Thanh toán | payments, refunds |

## 3. Thiết kế và ràng buộc dữ liệu

### Người dùng và phân quyền

- Email không được trùng lặp.
- Số điện thoại phải duy nhất nếu được cung cấp.
- Hỗ trợ quản lý trạng thái và thời gian cập nhật tài khoản.
- Người dùng có thể được gán nhiều vai trò.

### Shop và Shipper

- Hồ sơ Shop và Shipper liên kết với bảng `users` thông qua `user_id`.
- Mỗi hồ sơ có quan hệ một – một với tài khoản tương ứng.
- Trạng thái hoạt động được quản lý thông qua tài khoản người dùng.

### Kho hàng

- Quản lý thông tin kho, số điện thoại, khu vực và trạng thái hoạt động.
- Lưu trữ thời gian tạo và cập nhật dữ liệu.

### Vận đơn và vận chuyển

- Sử dụng `customer_id` để xác định khách hàng của vận đơn.
- Lưu trữ thông tin người gửi, người nhận, địa chỉ, hàng hóa, khối lượng và ghi chú.
- Mỗi vận đơn liên kết với tối đa một bản ghi vận chuyển trong phạm vi triển khai hiện tại.
- `shipments.shipper_id` tham chiếu đến `users.user_id`.

### Lịch sử trạng thái

- Lưu trữ trạng thái, thời gian, người cập nhật và ghi chú.
- Sử dụng kiểu dữ liệu `timestamptz` cho các trường thời gian cần truy vết.
- Thực hiện cập nhật trạng thái và ghi lịch sử trong cùng một transaction nhằm đảm bảo tính nhất quán dữ liệu.

## 4. Phạm vi triển khai

Phân hệ Admin tập trung vào quản lý tài khoản, Shop, Shipper, kho hàng, vận đơn, điều phối và thống kê.

Các bảng liên quan đến thanh toán, hoàn tiền và tồn kho được xây dựng làm nền tảng cho việc tích hợp và phát triển các phân hệ tương ứng.

## 5. Tích hợp hệ thống

Các thay đổi về cấu trúc bảng, khóa chính, khóa ngoại và quan hệ giữa các thực thể cần được thống nhất giữa các thành viên trước khi tích hợp vào cơ sở dữ liệu chung của hệ thống DC Post.