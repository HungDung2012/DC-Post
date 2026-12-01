# Checkpoint Task 20 — VNPay payment attempt

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối 5050612 (Task 19).
Java 21/MySQL cục bộ, build/test tuần tự, JVM heap 256 MB, 2 CPU. Không Docker.

## Kết quả triển khai

- HMAC-SHA512, canonicalization PHP/UTF-8, xử lý trường rỗng riêng PAY/callback,
  từ chối tham số callback trùng và so sánh digest constant-time.
- URL PAY 2.1.0 dùng VND nguyên nhân 100 tối đa 12 chữ số, giờ GMT+7 và cấu hình
  server. Tạo URL chỉ ký cục bộ, không gọi HTTP khi giữ transaction.
- PaymentService khóa shipment trước đọc attempt hiện hành; owner/method/hủy/PAID/
  UNKNOWN guards, reference duy nhất, phí backend, expiry 15 phút. PENDING hợp lệ
  được replay; hết hạn không tự mở attempt mới. FAILED/EXPIRED cho retry đủ điều kiện.
- POST Customer trả paymentId/paymentUrl/expiresAt; IP lấy từ servlet remoteAddr,
  không tin X-Forwarded-For. Lỗi cấu hình/amount trước insert; merchant đổi chặn replay.
- OpenAPI có 12 path/14 operation, endpoint mới có Bearer và problem 404/409/503.
- Không migration, giữ 7 bảng và WAITING_PAYMENT. Chưa có IPN/Return/query handler,
  chưa ghi PAID hoặc mở đồng bộ VNPAY. Các phần đó thuộc Task 21.

## TDD và review

| Bước | Kết quả |
|---|---|
| Signer RED → GREEN | 3 assertion failures → 3 pass |
| Adapter URL RED → GREEN | 3 assertion failures → 6 pass cùng signer |
| Service RED → GREEN | 6 assertion failures → 12 pass cùng signer/adapter |
| Endpoint RED → GREEN | 10 tests: 8 failures do thiếu route, 2 service pass → 10 pass |
| OpenAPI RED → GREEN | 1 failure thiếu error responses → 1 pass |
| Review source/tests độc lập, chỉ đọc | Không có Critical/Important/Minor |

Fixture Python stdlib, đối chiếu Node crypto, không dùng signer Java tạo expected.
Trường ví dụ chính thức dùng key fixture công khai vì không có merchant secret
công khai. Không tuyên bố tái hiện chữ ký merchant thật. Test đồng thời dùng hai
transaction MySQL thực, chỉ lưu một attempt. Không thêm test hook trong ứng dụng.

## Verification

| Kiểm tra | Kết quả |
|---|---|
| mvn -B -ntp -f customer-service/pom.xml install | BUILD SUCCESS |
| mvn -B -ntp -f test/backend/pom.xml verify -Pintegration | 107 JVM/HTTP + 139 MySQL = 246 tests, 0 failures/errors/skips |
| python test/tools/verify_packaging.py | Hai JAR Java 21 đúng layout, không test artifacts |
| Backend restart trực tiếp Java, chỉ PID được quản lý | Startup thành công, Flyway V3 hợp lệ |
| Health / private endpoint không JWT | HTTP 200 / 401 |
| OpenAPI đang chạy | 12 path/14 operation, payment POST và 404/409/503 |
| git diff --check | Không lỗi whitespace |

Logs cục bộ trong .cache/task20-*.log; không commit logs, .env hoặc artifact.
Database customer_test tách customer_dev. Không dừng Java khác.

VNPay Sandbox thật **CHƯA CHẠY**: thiếu merchant/IPN; không tuyên bố thanh toán
hoặc hoàn tiền thành công. Gate refund cuối cùng còn nguyên. Bước tiếp: Task 21.
