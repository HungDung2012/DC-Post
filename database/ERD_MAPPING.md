# Ánh xạ ERD với hệ thống quản lý vận đơn

Các bảng chính được sử dụng gồm users, roles, user_roles, orders, order_statuses, order_items, order_status_history, shipments, shipment_statuses, shipment_items, shipment_tracking_events, warehouses, warehouse_staff, inventory, inventory_transactions, products, payments và refunds. Bổ sung hai bảng shops và shippers để lưu hồ sơ nghiệp vụ.

- `users`: lưu thông tin tài khoản, trạng thái, email và số điện thoại.
- `roles`, `user_roles`: lưu vai trò và quan hệ giữa tài khoản với vai trò.
- `shops`: lưu thông tin Shop; `user_id` tham chiếu tài khoản trong `users`.
- `shippers`: lưu khu vực, phương tiện và ghi chú của nhân viên vận chuyển; `user_id` tham chiếu tài khoản trong `users`.
- `warehouses`, `warehouse_staff`: lưu thông tin kho và nhân viên kho.
- `orders`, `order_items`: lưu thông tin vận đơn và hàng hóa.
- `shipments`, `shipment_items`: lưu thông tin giao nhận. `shipments.shipper_id` tham chiếu `users.user_id`, không tham chiếu `shippers.shipper_id`.
- `order_status_history`, `shipment_tracking_events`: lưu trạng thái, thời gian và tài khoản thực hiện thao tác.
- `payments`, `refunds`: lưu thông tin thanh toán và hoàn tiền.
- `products`, `inventory`, `inventory_transactions`: lưu thông tin sản phẩm và giao dịch tồn kho.

Trong phạm vi chương trình, mỗi vận đơn có tối đa một bản ghi trong `shipments`. Các thao tác cập nhật trạng thái được thực hiện trong transaction để dữ liệu vận đơn và lịch sử được lưu cùng nhau.
