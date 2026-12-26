# Kho & Nhân viên

Admin quản lý kho hoặc bưu cục và quyền nhân viên theo từng kho. Nhân viên xem được danh sách kho.

## Sub-features

- `warehouse-list` hiển thị mã kho, tên và địa chỉ.
- `warehouse-create` và `warehouse-edit` lưu thông tin kho từ biểu mẫu.
- `warehouse-staff-assign` và `warehouse-staff-remove` thêm hoặc gỡ quyền theo mã người dùng.

## How to get to it (user POV)

- Chọn **Kho & Nhân viên** ở điều hướng chính hoặc mở `/#kho`.
- Từ **Tổng quan**, chọn **Thao tác nhanh** → **Xem kho / bưu cục** với phiên vận hành.
- Với phiên Admin, mở biểu mẫu từ **Thêm kho**, **Sửa kho**, **Phân công** hoặc **Gỡ nhân viên** ở hàng kho mục tiêu.

## Driving it with Chrome DevTools CLI

Preconditions:

- Doctor báo khỏe. Chọn `ADMIN #1` để thao tác, hoặc `STAFF #22` để xem danh sách.
- Để phân công, Admin owner phải xác nhận được một nhân viên thử nghiệm đang hoạt động. Để gỡ, dùng kho đã có liên kết của nhân viên đó.

- **Danh sách.** Chạy `Open-Url "$WebUrl/#kho"`, `Invoke-Click 'link' 'Kho & Nhân viên'`, hoặc từ **Tổng quan** chạy `Invoke-Click 'link' 'Xem kho / bưu cục'`. Kiểm tra bảng `Danh sách kho` khi có dữ liệu.
- **Tạo kho.** Chạy `Invoke-Click 'button' 'Thêm kho'`, `Set-Field 'textbox' 'Tên kho' 'Kho kiểm chứng'`, `Set-Field 'textbox' 'Địa chỉ' '1 Đường Kiểm Chứng'` rồi `Invoke-Click 'button' 'Xác nhận'`. Tên và địa chỉ xuất hiện trên cùng hàng, đồng thời có bản ghi tương ứng trong `warehouses`.
- **Sửa kho.** Chọn `Invoke-Click 'button' 'Sửa kho'` ở hàng mục tiêu. Điền địa chỉ mới bằng `Set-Field 'textbox' 'Địa chỉ' '2 Đường Kiểm Chứng'`, rồi `Invoke-Click 'button' 'Xác nhận'`. Địa chỉ đổi trong bảng nhưng mã kho giữ nguyên.
- **Phân công hoặc gỡ.** Bấm `Invoke-Click 'button' 'Phân công'` hoặc `Invoke-Click 'button' 'Gỡ nhân viên'` ở hàng cần thử. Điền `Set-Field 'spinbutton' 'Mã người dùng' $staffId` và chạy `Invoke-Click 'button' 'Xác nhận'`. Kiểm tra phản hồi thành công và sự xuất hiện hoặc biến mất của cặp `warehouse_id`/`user_id` trong `warehouse_staff`.
- **Bằng chứng.** Lưu ảnh biểu mẫu, ảnh danh sách sau khi lưu, snapshot và kết quả SQL theo đúng mã kho.

## Gotchas

- **Phân công** gọi `admin-service` để xác minh nhân viên. Cấu hình tích hợp cần `ADMIN_BASE_URL` (mặc định `http://host.docker.internal:8080`) và `ADMIN_API_KEY` khớp Admin owner. Stack cô lập thiếu dịch vụ hoặc key sẽ trả `503 ERR_OWNER_UNAVAILABLE`. Ghi đây là điều kiện chưa đạt khi kiểm chứng chức năng Phân công.
- **Gỡ nhân viên** thao tác trên liên kết thuộc Warehouse DB. Luồng gỡ cần liên kết sẵn để chứng minh có thay đổi.
- Journey nhập kho bỏ thao tác **Phân công** và tạo riêng liên kết quyền thử nghiệm cho `STAFF #22` trên DB cô lập. Nó chứng minh nghiệp vụ kho và tồn. Chứng minh **Phân công** cần chạy theo bước tích hợp ở trên.
- Đường qua **Tổng quan** với phiên vận hành gọi danh sách đơn Customer. Nếu muốn kiểm chứng đường đó với network sạch, chuẩn bị `customer-service` theo [feature Đơn hàng & Vận đơn](./orders-and-shipments.md).
