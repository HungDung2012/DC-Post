# Kết quả kiểm tra Frontend Customer — 01/12/2026

## Kiểm tra kỹ thuật

| Kiểm tra | Trạng thái | Phạm vi bằng chứng |
|---|---|---|
| TypeScript strict | PASS | `npm.cmd --prefix customer-web run typecheck` |
| Production build | PASS | `npm.cmd --prefix customer-web run build`; không phải nghiệm thu UI |
| Backend service build | PASS | JDK 21; Maven install skipTests |
| Backend unit suite | PASS | Suite riêng `test/backend`: 133 tests, 0 failures/errors/skipped |
| SPA static deep link | PASS | HTTP 200 tại `/`, `/login`, `/dashboard/shipments/123`, `/dashboard/payments/result`, `/tra-cuu?ma=ABC`; chỉ trả app shell |
| Backend prerequisites IT | BLOCKED | MySQL `Plugin 'mysql_native_password' is not loaded`, lỗi trước application context |
| Thao tác UI/E2E, responsive, keyboard, đối chiếu hình ảnh | CHƯA CHẠY | Không có công cụ trình duyệt trong phiên; Backend health chưa phản hồi |

Không coi HTTP 200 app shell là đã mở được hồ sơ hay thanh toán. Không coi unit tests với mock adapter là đã tích hợp Pricing/Shipping/VNPay thật.

## Những điều cần có để chạy thủ công

1. MySQL dev và Backend Customer hoạt động; dùng database test riêng nếu chạy integration suite có dọn dữ liệu.
2. Hai tài khoản Customer A/B và dữ liệu thuộc từng tài khoản. Không tạo route/helper seed trong production.
3. Pricing/Shipping hoạt động theo contract thực tế; VNPay merchant, return URL và IPN đúng môi trường cho các ca thanh toán.
4. Mở `http://localhost:5173`, bật Network/Console. Lưu timestamp, HTTP status, correlation ID và ảnh đã che PII; không lưu Authorization/cookie vào tài liệu.
5. Chạy từng bước trong checklist; điền kết quả thực tế và bằng chứng. Các phụ thuộc chưa merge giữ PENDING, không dùng fixture production để vượt qua.

## Các phần pending có chủ đích

- M07: public tracking chờ source/contract bên khác.
- M09: danh mục bưu cục và DROP_OFF chờ source/contract bên khác.
- M21: thực thi hoàn tiền tự động chưa có trong phạm vi đợt này. Lịch sử đọc không đủ chứng minh hoàn tiền.
- Phần Shipping của M22: chờ API aggregate bên liên quan; metric local vẫn cần nghiệm thu với dữ liệu thật.
- M15/M17/M18/M19/M20/M25: phụ thuộc môi trường thanh toán/Shipping và trạng thái persisted thực tế.

Toàn bộ M01–M26 hiện **CHƯA CHẠY qua trình duyệt**, kể cả các mục có source hoàn chỉnh. Danh sách dưới đây sẽ được bổ sung kết quả sau khi môi trường sẵn sàng.

| Scenario | Status | Evidence |
|---|---|---|
| M01 | NOT RUN | Browser/API environment required |
| M02 | NOT RUN | Browser/API environment required |
| M03 | NOT RUN | Browser/API environment required |
| M04 | NOT RUN | Browser/API environment required |
| M05 | NOT RUN | Browser/API environment required |
| M06 | NOT RUN | Browser/API environment required |
| M07 | NOT RUN | Browser/API environment required |
| M08 | NOT RUN | Browser/API environment required |
| M09 | NOT RUN | Browser/API environment required |
| M10 | NOT RUN | Browser/API environment required |
| M11 | NOT RUN | Browser/API environment required |
| M12 | NOT RUN | Browser/API environment required |
| M13 | NOT RUN | Browser/API environment required |
| M14 | NOT RUN | Browser/API environment required |
| M15 | NOT RUN | Browser/API environment required |
| M16 | NOT RUN | Browser/API environment required |
| M17 | NOT RUN | Browser/API environment required |
| M18 | NOT RUN | Browser/API environment required |
| M19 | NOT RUN | Browser/API environment required |
| M20 | NOT RUN | Browser/API environment required |
| M21 | NOT RUN | Browser/API environment required |
| M22 | NOT RUN | Browser/API environment required |
| M23 | NOT RUN | Browser/API environment required |
| M24 | NOT RUN | Browser/API environment required |
| M25 | NOT RUN | Browser/API environment required |
| M26 | NOT RUN | Browser/API environment required |
