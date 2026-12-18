# Bản đồ kiểm chứng DC-Post

Chọn mục theo màn hình cần kiểm chứng. Các lệnh dùng helper PowerShell gọi Chrome DevTools CLI, với cùng phiên trình duyệt từ lúc mở trang đến khi lưu bằng chứng.

## Điều kiện chung

- Chạy Launch và Doctor trong [skill](../SKILL.md) trên stack `dcpost-verify` tại `http://localhost:13000` với dữ liệu dùng thử.
- Khởi tạo `common.ps1` và `cdp.ps1` trong một tiến trình PowerShell. Chọn vai trò trong `Phiên truy cập` trên đúng route cần thử.
- Các lệnh theo hàng dùng chỉ số mặc định 0 khi dữ liệu đã giới hạn còn đúng hàng mục tiêu. Với nhiều hàng, lấy snapshot mới, tìm hàng theo mã hoặc tên rồi thao tác trên UID của hàng đó.
- Lưu ảnh và snapshot của thao tác và kết quả, cùng log network/console. Đối chiếu thay đổi bằng truy vấn chỉ đọc. Khi thiếu dịch vụ hoặc dữ liệu tiền đề, ghi route, lỗi và điều kiện còn thiếu.

## Tính năng

- [Kho & Nhân viên](./warehouses-and-staff.md) bao gồm danh sách kho, tạo/sửa và phân công/gỡ nhân viên.
- [Sản phẩm](./products.md) bao gồm tìm kiếm, xem chi tiết, thêm và sửa sản phẩm.
- [Tồn kho & Lịch sử](./inventory-and-history.md) bao gồm chọn kho, nhập/xuất, kiểm kê và lọc lịch sử. `drive-stock-flow.ps1` tự động chứng minh đường nhập kho cùng các bước tạo kho và sản phẩm.
- [Đơn hàng & Vận đơn](./orders-and-shipments.md) bao gồm danh sách/chi tiết đơn Customer, tra cứu và quét hành trình.
