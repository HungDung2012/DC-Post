# Phiếu gửi hàng

Thiết kế đã được người dùng duyệt ngày 07/12/2026, với điều chỉnh QR chỉ chứa
chuỗi mã vận đơn, không phải đường dẫn tra cứu.

- Sau khi tạo thành công, tải dữ liệu từ API chi tiết vận đơn đã có để hiển thị
  phiếu. Khi lỗi tải, giữ thông báo tạo thành công và cho thử tải lại phiếu.
- Trang chi tiết có mục mở phiếu, tải PDF và mở PDF để in.
- Phiếu gồm mã vận đơn, thời điểm tạo (giờ Việt Nam), người gửi/nhận và số điện
  thoại/địa chỉ, kiện hàng, danh sách hàng, ghi chú, hình thức gửi/thanh toán,
  tổng phí vận chuyển và tổng giá trị hàng khai báo ở dòng riêng.
- Giá trị khai báo của mỗi dòng đã là tổng dòng; không nhân thêm số lượng.
  Tổng tiền của phiếu là phí vận chuyển đã lưu, không cộng giá trị hàng.
- Đây là phiếu gửi hàng, không phải hóa đơn thuế hay xác nhận đã thanh toán.
- QR tạo bằng `qrcode` trong trình duyệt, chứa nguyên văn `trackingCode`.
  Không gửi tên, địa chỉ hoặc mã vận đơn đến dịch vụ tạo QR bên ngoài.
- PDF tạo bằng `pdfmake` với font Roboto có sẵn (hỗ trợ tiếng Việt), A4, tự
  xuống dòng/phân trang và lặp tiêu đề bảng khi danh sách hàng dài. Thư viện
  PDF/font được tải khi người dùng yêu cầu xuất; dùng cùng ảnh QR với bản xem.
- Nút tải lưu tên `phieu-gui-hang-<ma-van-don>.pdf`; nút mở/in mở PDF trong
  tab mới để dùng chức năng in của trình xem PDF. Báo lỗi tại chỗ nếu bị chặn
  tab hoặc tạo PDF thất bại, có thể thử lại.
- Không thay đổi backend/API/database hoặc luồng thanh toán hiện có.

Kiểm thử: giải mã ảnh QR và so sánh chính xác mã vận đơn; trích xuất PDF để
kiểm tra dấu tiếng Việt, phí, người gửi/nhận và các trang; kiểm tra trình duyệt
cho xem phiếu, tải PDF, mở để in, và xử lý lỗi tải dữ liệu.

## Chạy kiểm thử

Trong `Customer-service/client/`:

```powershell
npm ci
npm test
npm run build
npx playwright install chromium
npm run preview -- --host 127.0.0.1 --port 5175 --strictPort
```

Trong terminal thứ hai, cùng thư mục:

```powershell
$env:RECEIPT_TEST_URL = 'http://127.0.0.1:5175'
npm run test:receipts:browser
```

Kiểm thử trình duyệt giả lập API ở lớp mạng bằng dữ liệu trong
`test/frontend/fixtures/shipment-receipt.mjs`, không cần backend/database và
không tạo vận đơn thật. Trình xem PDF gốc của trình duyệt không hoạt động
nhất quán trong chế độ headless: kiểm thử xác minh tab in nhận URL Blob có
MIME `application/pdf`; thao tác mở hộp thoại/chọn máy in do trình xem PDF
của người dùng đảm nhiệm. QR được giải mã thật và PDF được trích xuất thật
trong `npm test`.

Nếu dùng Chromium cài sẵn, đặt `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` trỏ tới
file thực thi. Đặt `RECEIPT_SCREENSHOTS=1` để lưu ảnh desktop/mobile trong
thư mục tạm. Không ghi thông tin cá nhân thật vào bộ dữ liệu kiểm thử.
