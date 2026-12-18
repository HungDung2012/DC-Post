# Tồn kho & Lịch sử

Admin và nhân viên xem lượng tồn theo kho, nhập/xuất nội bộ, kiểm kê và đối chiếu lịch sử giao dịch.

## Sub-features

- `stock-list` chọn kho, tìm theo tên/mã và lọc tồn thấp.
- `stock-import`, `stock-export` và `stock-adjust` thay đổi tồn theo nghiệp vụ.
- `stock-history` xem và lọc lịch sử theo kho, sản phẩm, vận đơn, loại và ngày UTC.

## How to get to it (user POV)

- Chọn **Tồn kho & Lịch sử** ở điều hướng chính hoặc mở `/#ton-kho`.
- Từ **Tổng quan**, chọn **Thao tác nhanh** → **Quản lý tồn kho** với phiên vận hành.
- Trong **Hàng tồn kho**, chọn **Kho / Bưu cục** rồi dùng **Nhập kho**, **Xuất kho nội bộ** hoặc **Kiểm kê / Điều chỉnh**.
- Chọn tab **Lịch sử ra/vào kho** để xem và lọc giao dịch.

## Driving it with Chrome DevTools CLI

Preconditions:

- Doctor báo khỏe. Kho và sản phẩm thử nghiệm đã tồn tại. Dùng tên kho `$whName` và các ID số `$whId`, `$productId` tương ứng.
- `STAFF #22` đã có quyền kho. Khi chạy script đầy đủ, script chuẩn bị quyền trong DB cô lập sau bước tạo kho qua UI.

- **Nhập kho tự động.** Chạy `powershell.exe -NoProfile -ExecutionPolicy Bypass -File .agents/skills/verify-dc-post/scripts/drive-stock-flow.ps1`. Journey tạo kho và sản phẩm dưới Admin, sau đó đổi phiên sang Staff.
- **Chọn kho.** Chạy `Open-Url "$WebUrl/#ton-kho"`, `Invoke-Click 'link' 'Tồn kho & Lịch sử'`, hoặc từ **Tổng quan** chạy `Invoke-Click 'link' 'Quản lý tồn kho'`. Với Staff, xác nhận nút `Nhập kho` đang vô hiệu hóa. Chạy `Select-Option 'Kho / Bưu cục' "$whName · #$whId"`. Nút được bật và bảng tồn hoặc trạng thái trống của kho đã chọn hiển thị.
- **Nhập 25.** Chạy `Invoke-Click 'button' 'Nhập kho'`, `Set-Field 'spinbutton' 'Mã sản phẩm 1' "$productId"`, `Set-Field 'spinbutton' 'Số lượng 1' '25'`, rồi `Invoke-Click 'button' 'Xác nhận'`. Với sản phẩm mới, hàng chứa đúng mã và tồn thực tế 25.
- **Tìm và lọc tồn.** Chạy `Set-Field 'searchbox' 'Tìm hàng tồn kho' $productCode`. Chọn `Invoke-Click 'checkbox' 'Chỉ hiện tồn thấp'` để kiểm tra bộ lọc. Mặt hàng khả dụng 25 biến mất khi bật lọc và xuất hiện lại khi tắt.
- **Xuất và kiểm kê.** Với mặt hàng đang có 25, chạy `Invoke-Click 'button' 'Xuất kho nội bộ'`, điền ID và số lượng 5 vào hai trường như khi nhập, rồi xác nhận. Tồn còn 20. Chạy `Invoke-Click 'button' 'Kiểm kê / Điều chỉnh'`, điền ID và `Set-Field 'spinbutton' 'Số lượng thực tế' '18'`, rồi xác nhận. Tồn thực tế còn 18.
- **Lịch sử.** Chạy `Invoke-Click 'tab' 'Lịch sử ra/vào kho'`. Dòng nhập chứa đúng kho, mã sản phẩm, `Nhập kho`, `+25` và `#22`. Dùng `Select-Option 'Kho giao dịch' "$whName · #$whId"`, `Select-Option 'Loại giao dịch' 'Nhập kho'` và `Invoke-Click 'button' 'Áp dụng'` để lọc, rồi `Invoke-Click 'button' 'Xóa bộ lọc'` để phục hồi.
- **Bằng chứng.** Lưu ảnh hộp thoại, ảnh/snapshot hai bảng và dòng DB theo cặp kho/sản phẩm. Với lần nhập độc lập, `inventory.quantity` là `25` và có đúng một giao dịch `IMPORT:25:22`. Ghi thêm network và console.

## Gotchas

- Admin tự chọn kho đầu tiên. Staff bắt đầu ở `Chọn kho` và phải chọn kho trước. Chọn được kho trên UI vẫn cần quyền tương ứng trong `warehouse_staff` để API đọc tồn và ghi giao dịch.
- Luồng nhập/xuất/kiểm kê dùng Warehouse DB. Nếu chuẩn bị quyền qua **Phân công** trên UI, cần `admin-service` như [feature Kho & Nhân viên](./warehouses-and-staff.md).
- Đường qua **Tổng quan** với phiên vận hành gọi danh sách đơn Customer. Để kiểm chứng cả đường đó, chuẩn bị `customer-service` theo [feature Đơn hàng & Vận đơn](./orders-and-shipments.md).
- Kiểm kê nhập tổng số lượng thực tế. Lịch sử hiển thị chênh lệch. Khung ngày trong lịch sử dùng UTC.
