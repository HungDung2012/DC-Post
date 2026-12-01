# Điều kiện sẵn sàng tích hợp Customer

Cập nhật 29/11/2026 sau Task 23. Chỉ Customer; không xác lập API Contract cho Go.

| Dependency | Bằng chứng hiện có | Còn thiếu trước tích hợp thật |
|---|---|---|
| MySQL/Java cục bộ | V3, thanh toán/lịch sử, hủy local/external và lease đối soát; không Docker | Refund thuộc Task 24; database test tách development |
| Shipping | Interface, HTTP adapter theo protocol development; mock chỉ trong test/ | Contract tiếp nhận, xác thực, idempotency, tra cứu theo ref, hủy/đối soát, status và PII allowlist được nhóm xác nhận |
| Cancellation lookup | Interface mặc định UNSUPPORTED, giữ UNKNOWN và không resend; tests xác minh bằng mock trong test/ | Chưa có HTTP contract query hủy authoritative; không dùng submission NOT_FOUND suy diễn đã hủy, chưa xác minh Shipping thật |
| Pricing | Tích hợp abstraction và test protocol development | Contract địa chỉ, đơn vị, xác minh lại phí, semantics lỗi |
| Warehouse | Abstraction/list/validation development | Contract và kiểu ID thật; hiện INT tạm theo chủ dự án, chưa được nhóm xác nhận |
| Internal Customer/CASH | API xác nhận, service principal/quyền riêng, khóa shipment và biên nhận scoped service; xem customer-api.md | Nhóm thống nhất nguồn actor ID, key, mapping biên nhận và báo thu tiền thật; CUSTOMER JWT không thay service key |
| VNPay protocol | Đã đọc 3 trang chính thức HTTP 200, [ghi chú giao thức](vnpay-sandbox.md) | Signing URL, IPN và querydr đã có fixture/adapter; refund và Sandbox thực tế còn thiếu |
| VNPay merchant | .env chưa có TmnCode/HashSecret/IPN URL | Merchant Sandbox và quyền payment/query/refund; không đưa credential vào Git/log |
| VNPay IPN | Tài liệu yêu cầu server-to-server HTTPS | URL công khai có SSL, đăng ký với VNPay, chứng minh callback tới backend; localhost không đủ |
| VNPay refund | Có mô tả request/response, pending 05/06 và duplicate 94 | Xác nhận semantics cuối cùng và cách query đúng refund; trước đó giữ PROCESSING, không tự gửi lại |

## Gate trước khi chạy Sandbox

1. Cấp merchant Sandbox và xác nhận quyền PAY/querydr/refund; nạp secret qua môi
   trường riêng. Chỉ báo trạng thái đã cấu hình, không xuất raw URL có chữ ký/key.
2. Thiết lập HTTPS IPN tới backend, đăng ký với VNPay và xác minh server-to-server;
   Return URL chỉ điều hướng. Không thay bằng frontend tự khai PAID.
3. Chạy PAY với số tiền kiểm soát, xác minh amount ×100, timezone, chữ ký, merchant
   và reference; query phải trả cùng payment và không nhầm status với API response.
4. Kiểm tra callback trùng, sai chữ ký/số tiền, Return thiếu IPN, callback đến muộn;
   đơn VNPAY chỉ được đồng bộ sau PAID được xác minh. PAID và lỗi Shipping vẫn hiển
   thị “Đang xử lý — Đã thanh toán, đang đồng bộ vận đơn”.
5. Xác minh hoàn toàn phần type=02 sau PAID + hủy được xác nhận; phân biệt accepted,
   05/06/94, kết quả cuối cùng và query payment gốc. Cần bằng chứng correlation
   refund transaction ID trước bật SUCCESS tự động. Timeout không resend mù.
6. Ghi kết quả thực chạy và giới hạn trong checkpoint, che PII và định danh nhạy
   cảm; không commit secret, callback nguyên gốc hoặc tài khoản thử ngân hàng.

## Trạng thái hiện tại

Smoke payment/query/IPN/refund thật: **CHƯA CHẠY**. Không có bằng chứng quyền
merchant, public IPN hay hoàn tiền cuối cùng. Tài liệu protocol đủ cơ sở chuẩn bị
schema và TDD fixture; không phải chứng nhận tích hợp thực tế hoặc hoàn thành
Task 32. Chi tiết chưa rõ của provider phải giữ trạng thái chưa xác định, không
thay bằng dữ liệu giả. Không thêm bảng integration_tasks hoặc hạ tầng mới.
