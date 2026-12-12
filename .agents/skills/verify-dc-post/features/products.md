# Sản phẩm

Admin và nhân viên xem danh mục, tìm theo tên hoặc mã, mở chi tiết, thêm và sửa sản phẩm.

## Sub-features

- `product-list-search` hiển thị và lọc danh mục.
- `product-detail` mở tên, mã và đơn giá của sản phẩm.
- `product-create` và `product-edit` lưu thông tin danh mục.

## How to get to it (user POV)

- Chọn **Sản phẩm** ở điều hướng chính hoặc mở `/#san-pham`.
- **Tổng quan** hiển thị đường **Xem danh mục sản phẩm** cho phiên Customer.
- Dùng ô **Tìm sản phẩm**, nút **Thêm sản phẩm**, hoặc các nút **Xem chi tiết** và **Sửa sản phẩm** ở hàng mục tiêu.

## Driving it with Chrome DevTools CLI

Preconditions:

- Doctor báo khỏe. Chọn `ADMIN #1` hoặc `STAFF #22` để thay đổi dữ liệu.
- Dùng mã thử nghiệm mới, ví dụ `VRF-CATALOG` trên DB vừa dọn.

- **Tạo.** Chạy `Open-Url "$WebUrl/#san-pham"`, `Invoke-Click 'button' 'Thêm sản phẩm'`, `Set-Field 'textbox' 'Mã sản phẩm' 'VRF-CATALOG'`, `Set-Field 'textbox' 'Tên sản phẩm' 'Sản phẩm kiểm chứng'` và `Set-Field 'spinbutton' 'Đơn giá' '125000'`. Chụp biểu mẫu rồi `Invoke-Click 'button' 'Xác nhận'`. Bảng `Danh mục sản phẩm` hiển thị mã, tên và giá trên một hàng.
- **Tìm và xem.** Chạy `Set-Field 'searchbox' 'Tìm sản phẩm' 'VRF-CATALOG'`. Đợi hàng khớp hiển thị, rồi `Invoke-Click 'button' 'Xem chi tiết'`. Ngăn `Chi tiết sản phẩm` có cùng mã, tên và giá.
- **Sửa.** Trở lại danh sách và chạy `Invoke-Click 'button' 'Sửa sản phẩm'`, `Set-Field 'spinbutton' 'Đơn giá' '130000'`, `Invoke-Click 'button' 'Xác nhận'`. Mở lại chi tiết để xác nhận giá mới.
- **Bằng chứng.** Lưu ảnh biểu mẫu và chi tiết, snapshot danh mục và bản ghi `products` theo `product_code`.

## Gotchas

- Mã sản phẩm phải duy nhất và bị khóa trong biểu mẫu sửa. Giá nhập phải lớn hơn 0.
- Biểu mẫu tồn kho dùng ID số `product_id`. Lấy ID bằng truy vấn chỉ đọc theo mã sản phẩm vừa tạo.
- Tạo và sửa danh mục dùng Warehouse DB. Có thể chạy trực tiếp trên `/#san-pham` với stack cô lập.
- Khi thử lối từ Tổng quan bằng phiên Customer, chạy `Invoke-Click 'link' 'Xem danh mục sản phẩm'` và kiểm tra quyền thực tế. API danh mục hiện giới hạn ở `ADMIN` và `STAFF`, nên phiên Customer có thể mở route nhưng gặp phản hồi `403`.
