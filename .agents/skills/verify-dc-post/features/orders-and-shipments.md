# Đơn hàng & Vận đơn

Admin hoặc nhân viên xem đơn gửi Customer, mở chi tiết và chuyển sang hành trình vận đơn. Màn hình hành trình hỗ trợ tra cứu theo mã và cập nhật trạng thái theo quyền.

## Sub-features

- `orders-list-search` tải và tìm đơn gửi Customer.
- `order-detail` xem người gửi, người nhận, hàng khai báo và trạng thái.
- `shipment-track` tra cứu độc lập hoặc từ chi tiết đơn. Phiên Customer dùng kết quả công khai.
- `shipment-scan` ghi một sự kiện hành trình hợp lệ.

## How to get to it (user POV)

- Chọn **Đơn hàng** ở điều hướng chính hoặc mở `/#don-hang`. Bấm mã vận đơn trong bảng để mở chi tiết.
- Từ **Tổng quan**, chọn **Xem đơn gửi** với phiên vận hành hoặc **Tra cứu vận đơn** với phiên Customer.
- Chọn **Xem hành trình vận đơn** trong chi tiết đơn, **Vận đơn & Hành trình** ở điều hướng, hoặc mở `/#van-don` để tra cứu. Route `/#van-don?code=...` mở kết quả theo mã.
- Với phiên vận hành có quyền và trạng thái phù hợp, dùng **Quét mã cập nhật hành trình**.

## Driving it with Chrome DevTools CLI

Preconditions:

- Doctor báo khỏe. Chọn `ADMIN #1` hoặc phiên Staff có quyền kho để kiểm tra đơn gửi và quét. Chọn `CUSTOMER #105` để kiểm tra kết quả công khai của vận đơn thử nghiệm.
- Dùng `$trackingCode` lấy từ một đơn thử nghiệm có thật trong Customer. Để tra cứu hoặc quét, Warehouse phải có bản ghi xử lý tương ứng và trạng thái đầu vào phù hợp.

- **Danh sách và tìm đơn.** Chạy `Open-Url "$WebUrl/#don-hang"`, `Invoke-Click 'link' 'Đơn hàng'` hoặc từ **Tổng quan** chạy `Invoke-Click 'link' 'Xem đơn gửi'`. Điền `Set-Field 'searchbox' 'Tìm đơn gửi' $trackingCode` và chạy `Invoke-Click 'button' 'Tìm kiếm'`. Mã thử nghiệm xuất hiện trong bảng `Đơn gửi Customer`.
- **Chi tiết và liên kết.** Chạy `Invoke-Click 'button' $trackingCode`. Kiểm tra thông tin đơn thử nghiệm, sau đó `Invoke-Click 'link' 'Xem hành trình vận đơn'`. Hành trình hiển thị mã tương ứng.
- **Tra cứu trực tiếp.** Chạy `Open-Url "$WebUrl/#van-don"`, `Invoke-Click 'link' 'Vận đơn & Hành trình'`, hoặc từ **Tổng quan** của Customer chạy `Invoke-Click 'link' 'Tra cứu vận đơn'`. Điền `Set-Field 'searchbox' 'Mã vận đơn' $trackingCode` và chạy `Invoke-Click 'button' 'Tra cứu'`. Kiểm tra mã, trạng thái và sự kiện. Lặp lại từ URL chứa mã nếu kiểm tra deep link.
- **Quét hành trình.** Với vận đơn đang ở trạng thái cho phép chuyển sang `IN_TRANSIT`, chạy `Invoke-Click 'button' 'Quét mã cập nhật hành trình'`, `Select-Option 'Trạng thái hành trình' 'Đang luân chuyển'` và `Set-Field 'textbox' 'Ghi chú' 'Quét kiểm chứng'`. Chọn kho đi/đến nếu ca thử yêu cầu, rồi `Invoke-Click 'button' 'Xác nhận'`. Xác nhận sự kiện mới trong `Lịch sử giao hàng` và một bản ghi tương ứng trong `shipment_tracking_events`.
- **Bằng chứng.** Lưu ảnh và snapshot chi tiết/hành trình với dữ liệu thử nghiệm, network cho lần đọc hoặc lần quét và kết quả SQL chỉ đọc khi có thay đổi.

## Gotchas

- Danh sách, tìm kiếm và chi tiết **Đơn hàng**, cùng tổng đơn gần đây ở **Tổng quan**, cần `customer-service` với `CUSTOMER_BASE_URL` (mặc định `http://host.docker.internal:18080`) và `CUSTOMER_READ_API_KEY` có quyền `SHIPMENT_READ`. Thiếu dịch vụ hoặc key có thể trả `503 ERR_OWNER_UNAVAILABLE`. Stack cô lập chưa thiết lập luồng này.
- Tra cứu và quét trên Warehouse có thể chạy khi đã có vận đơn xử lý. Đơn Customer mới cần đi qua cầu nối tiếp nhận để có bản ghi đó. Phân công shipper hoặc xác minh nhân sự phục vụ luồng tích hợp cần `admin-service` với `ADMIN_BASE_URL` và `ADMIN_API_KEY`. Hai thao tác này thuộc luồng tích hợp riêng.
- Với Staff, kiểm tra quyền tại kho hiện tại và các kho trong lần quét. Trạng thái kết thúc có thể ẩn nút quét. Khi chưa có đơn hoặc vận đơn phù hợp, ghi điều kiện còn thiếu cùng bằng chứng lỗi của đường thử.
