# Ánh xạ ERD với bản Admin V2

Giữ các bảng users, roles, user_roles, orders, order_statuses, order_items, order_status_history, shipments, shipment_statuses, shipment_items, shipment_tracking_events, warehouses, warehouse_staff, inventory, inventory_transactions, products, payments, refunds. Bổ sung shops và shippers cho hồ sơ nghiệp vụ. `orders.customer_id` dùng thay cho `custom_id` trong hình ERD. `changed_at`, `scanned_at`, `created_at` dùng thời gian timestamptz, không dùng decimal hoặc date thuần vì cần truy vết giờ phút.

- users: thêm status, updated_at; email unique; phone unique khi khác rỗng.
- shops/shippers: user_id tham chiếu users, hồ sơ 1-1; trạng thái lấy từ users. shipments.shipper_id tham chiếu users.user_id (không phải shippers.shipper_id).
- warehouses: bổ sung phone, area, status và mốc thời gian.
- orders: bổ sung tên, điện thoại, địa chỉ người gửi/nhận, khu vực, hàng hóa, khối lượng, ghi chú để tiếp nhận vận đơn và lọc báo cáo. Một orders có tối đa một shipments trong bản này (unique order_id), phù hợp vận đơn đơn kiện; cần chỉnh nếu nhóm yêu cầu tách nhiều kiện.
- history và tracking events lưu ghi chú, người cập nhật, trạng thái; update trạng thái trong transaction.
- Các bảng thanh toán, hoàn tiền và tồn kho được giữ làm nền tích hợp, chưa có module quản trị đầy đủ tương ứng.

Các bổ sung là quyết định triển khai để đáp ứng yêu cầu PDF; cần thống nhất với nhóm trước khi tích hợp database chung.
