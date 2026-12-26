# Checkpoint Task 18 — tài liệu VNPay và readiness

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối Task 17 tại 07e5af8.
Chỉ thay tài liệu; không sửa source, database, migration hoặc dependency.

## Kết quả đối chiếu

- [VNPay Sandbox](../references/vnpay-sandbox.md): nguồn chính thức, 2.1.0 và
  HMAC-SHA512; canonical URL pay/IPN khác chuỗi pipe query/refund; amount ×100,
  GMT+7; acknowledgement và mapping kết quả. Ghi rõ khác biệt ví dụ Java/PHP
  thay vì sao chép timezone sai hoặc xem một status 00 là đủ.
- Chốt trường dữ liệu tối thiểu cho Task 19 theo giao thức: snapshot merchant,
  CreateDate gốc, provider status, expiry/check time và metadata refund nhỏ.
  Giữ nguyên 7 bảng được duyệt, không tạo integration_tasks.
- [Integration readiness](../references/integration-readiness.md): liệt kê gate
  merchant, HTTPS IPN, refund cuối cùng và contract bên ngoài. Không công bố
  development protocol là API Contract chính thức Go.
- Design và plan cập nhật tương ứng; vẫn giữ PAID khi Shipping lỗi, chỉ gửi
  VNPAY sau thanh toán được xác minh và không resend refund chưa rõ kết quả.

## Bằng chứng và giới hạn

| Kiểm tra trong Task 18 | Kết quả |
|---|---|
| GET thư mục tài liệu VNPay | HTTP 403, không dùng làm nguồn nội dung |
| GET trang PAY chính thức | HTTP 200, 96.261 bytes |
| GET trang querydr&refund chính thức | HTTP 200, 46.666 bytes |
| GET trang chuyển đổi thuật toán chính thức | HTTP 200, 96.499 bytes |
| Kiểm tra .env chỉ theo presence | TmnCode/HashSecret/IPN URL chưa có; không in giá trị |
| Review độc lập, chỉ đọc docs và nguồn tải | Không có Critical/Important; đủ cơ sở schema/fixture |
| Kiểm tra UTF-8 và local Markdown links | Không có ký tự thay thế hoặc liên kết local hỏng |
| git diff --check | Không lỗi whitespace |

Bản tải nguồn nằm trong `.cache/task18-pay.html`, `task18-query-refund.html`,
`task18-hash.html` và bản text tương ứng, không commit. Không gọi API giao dịch,
không dùng credential hay dữ liệu thanh toán cá nhân.

**CHƯA CHẠY:** smoke PAY/query/IPN/refund trên merchant thật. Quyền merchant,
public IPN và cách xác nhận/correlation kết quả refund cuối cùng chưa được kiểm
chứng. Không kết luận query payment gốc chứng minh refund, không tự bật SUCCESS
cho refund trước khi giải quyết gate này. Checklist kiểm tra merchant trong
Task 18 còn mở, không đánh dấu hoàn thành tích hợp thực tế.

Không chạy lại Java/Maven/MySQL tests vì không thay code. Con số 205 test ở Task
17 là bằng chứng lịch sử, không phải kết quả chạy lại của Task 18. Không chạy
Docker hoặc thêm công cụ kiểm thử. Không thay .env, .gitignore hay package-lock
root của người dùng.

Bước tiếp theo: Task 19 — schema payment/refund bằng TDD và MySQL cục bộ. Gate
Sandbox được giữ rõ ràng cho các bước tích hợp, không chặn fixture test theo plan.
