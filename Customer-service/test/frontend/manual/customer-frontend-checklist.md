# Checklist Frontend Customer M01-M26

Tham chiếu: [kế hoạch](../../../docs/superpowers/plans/2026-11-30-customer-frontend-implementation.md), [kết quả](customer-frontend-results.md).

Chạy trên trình duyệt với API thật; quan sát Network, Console và dữ liệu persisted. Mỗi ca ghi kết quả thực tế, timestamp, correlation ID và ảnh đã che PII. Không dùng mock để đánh dấu pass.

Điều kiện chung: Backend hoạt động; hai tài khoản Customer A/B; cấu hình public VITE_API_BASE_URL đúng origin/CORS; dữ liệu thanh toán và vận đơn theo môi trường. Các gate bên ngoài chưa mở được đánh dấu pending.

| Mã | Thao tác cần thực hiện | Kết quả mong đợi / gate |
|---|---|---|
| M01 | Guest mở home, bấm gửi hàng, login rồi trở lại | Giữ thiết kế, login/returnTo đúng; không redirect ngoài origin |
| M02 | Register hợp lệ, trùng email/phone, mật khẩu Unicode quá 72 byte | 201 thật/chuyển login hoặc lỗi đúng; không session giả |
| M03 | Login sai/đúng, reload private, nhiều request 401, StrictMode | Không refresh vòng lặp/refresh song song; token chỉ memory |
| M04 | Login mới thay phiên, logout, back, đổi tài khoản | Phiên cũ bị Backend từ chối; không lộ cache tài khoản trước |
| M05 | GET csrf rồi POST auth từ dashboard, thử lỗi CSRF/Origin/429 | Header token đúng, credentials đúng, lỗi/Retry-After rõ |
| M06 | Update profile, email readonly, address null; đổi password | Lưu response thật, snapshot không đổi; password success về login |
| M07 | Guest tracking code đúng/sai, service lỗi, 429 | Timeline thật, privacy response và DOM; B3 |
| M08 | HOME_PICKUP/CASH với nhiều items, declaredValue dòng | Tạo một kiện thật, đúng DTO/phí, không tự xác nhận thu tiền; B1 |
| M09 | DROP_OFF với bưu cục thật, ID sai | Đúng ID/API, invalid bị chặn; B1+B2 |
| M10 | Quote lỗi/đổi input/chênh phí trước submit | Không phí giả, quote cũ không dùng; xác nhận mức phí mới; B1 |
| M11 | Double click create, timeout sau commit rồi retry | Giữ cùng key/payload, không đơn trùng, không sinh code client |
| M12 | List q/date/method/page, filter chưa hỗ trợ | Count/phân trang server đúng, ngày theo VN, không lọc riêng page |
| M13 | Customer B mở shipment/payment ID của A | 404/guard đúng; không fallback record và không lộ PII |
| M14 | Detail NOT_READY/UNAVAILABLE/available rỗng/sourceStatus lạ | Snapshot vẫn có, không sự kiện/trạng thái vận chuyển giả |
| M15 | Tạo VNPay, return trước IPN, query URL giả, reload | Đọc persisted status; không tự PAID; B7 cho Sandbox thật |
| M16 | Result mất context/khác account, nhiều giao dịch | Hướng history/chọn đúng; không tự chọn mới nhất |
| M17 | Payment FAILED/EXPIRED/PENDING/UNKNOWN, retry | Backend kiểm tra; unknown không tạo lần thu mới mù |
| M18 | PAID và Shipping sync lỗi | Giữ PAID, hiển thị đang xử lý/lỗi sync, không thu lại/tự refund |
| M19 | Hủy local/external confirmed/rejected/timeout, reason thiếu | Chỉ CONFIRMED báo đã hủy; pending không báo hoàn |
| M20 | Hủy lặp cùng key/reason và đổi key/reason | Replay hoặc conflict theo Backend, không yêu cầu mới mù |
| M21 | PAID rồi cancel, late PAID sau cancel, refund cuối cùng | Refund toàn phần đúng Backend, không duplicate/accepted→SUCCESS; B5b+B7 |
| M22 | Dashboard range/aggregate/Recharts, hai tài khoản | Dữ liệu đúng scope/timezone, không hardcode/N+1; B4a, phần Shipping B4b |
| M23 | Refund list/detail với 4 trạng thái và ownership | Không manual retry/partial/cash refund; B5a |
| M24 | 1440→360px, Tab/Escape/zoom/reduced motion | Bố cục bảo toàn, không mất control, focus hợp lý |
| M25 | Tắt Backend/Shipping rồi mở lại | Lỗi thật/retry hữu hạn, không fallback mock, không mất record đã tạo |
| M26 | Deep link và alias tracking/result trên build preview | Router/SPA fallback đúng, :id số và code không lẫn |
