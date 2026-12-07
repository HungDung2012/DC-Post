# Checkpoint Task 23 — Hủy vận đơn an toàn

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối e09453e (Task 22).
Java 21/MySQL 8.4 cục bộ, build/test tuần tự, heap 256 MB, 2 CPU. Không Docker.

## Triển khai

- POST Customer cancellations nhận reason và Idempotency-Key, kiểm tra ownership
  dưới khóa shipment. Thiếu/foreign/guest cùng 404, không tin actor/customer ID từ body.
  ID người thực hiện kiểm tra miền INT tạm của schema.
- Hủy LOCAL chỉ WAITING_PAYMENT/PENDING, count=0 và started_at=null; ghi CONFIRMED,
  cancelledAt/actor và sync CANCELLED trong cùng transaction. Cùng key/reason
  trả trạng thái mới nhất, thay key/reason bị 409, không ghi đè audit.
- External lưu REQUESTED rồi claim UNKNOWN + lease trước HTTP cancel. Chỉ xác
  nhận đúng kết quả mới CONFIRMED/EXTERNAL; timeout/invalid/restart giữ UNKNOWN.
  UNKNOWN chỉ query cancellation, không resend lệnh hủy.
- Đã từng claim nhưng chưa rõ tiếp nhận giữ REQUESTED, tra cứu submission. FOUND
  mới mở lần gửi hủy đầu tiên; NOT_FOUND/UNSUPPORTED không đủ để hủy tại chỗ.
- Lease ở cancellation_next_check_at, xử lý ngoài transaction, guard request key/
  lease/status chống worker cũ ghi đè. Scheduler có batch nhỏ, cô lập lỗi mỗi đơn,
  bật/tắt độc lập với đồng bộ đơn; không migration hoặc thêm bảng, vẫn 7 bảng.
- REJECTED không vô hiệu đơn: candidate/claim/retry cho phép tiếp tục khi đủ điều
  kiện. PAID chỉ mở WAITING_PAYMENT khi cancellation NONE/REJECTED; hủy CONFIRMED
  không sống lại. Không tự định nghĩa trạng thái vận chuyển hay điều kiện hủy ngoài.
- Không tạo refund trong Task 23; nối ensureRefund và worker tại Task 24.

## TDD và review

| Bước | Bằng chứng |
|---|---|
| Trước cancellation endpoint | 10 tests: 9 assertion failures HTTP 404, ownership/anonymous đã có guard |
| Local/external implementation | 10 tests đạt |
| Query capability chưa có | Compile RED; thêm interface/DTO với UNSUPPORTED, chưa coi là assertion RED |
| Query trước orchestration | 18 tests: 6 assertion failures, gồm missing lookup, lease và REJECTED claim |
| Query sau implementation | 18 tests đạt |
| Scheduler/candidate scaffold | 4 unit assertion failures, 1 MySQL candidate assertion failure |
| Scheduler/candidates implementation | 4 unit + 19 MySQL tests đạt |
| OpenAPI trước customizer | 1 assertion failure do thiếu response lỗi cancellation |
| Full suite lần đầu | 1 test cũ Task 15 còn coi REJECTED là chặn mọi claim |
| Điều chỉnh expectation theo Task 23 | Test cũ chỉ chặn REQUESTED/UNKNOWN/CONFIRMED; test mới xác minh REJECTED được claim |
| Full suite cuối | 121 JVM/HTTP + 196 MySQL = 317 tests, 0 failures/errors/skips |
| Review độc lập chỉ đọc | Core và scheduler/candidates không Critical/Important/Minor |

Tests đồng thời dùng barrier/latch/khóa MySQL thật; HTTP mock chỉ trong test/,
không có test hook trong app. Không giữ transaction trong khi gọi Shipping.
Đã clean build cả application và test module; không dùng bytecode IDE cũ làm bằng chứng.

## Verification

| Kiểm tra | Kết quả |
|---|---|
| mvn -B -ntp -f customer-service/pom.xml clean install | BUILD SUCCESS |
| mvn -B -ntp -f test/backend/pom.xml clean verify -Pintegration | 317 tests, 0 failures/errors/skips |
| python test/tools/verify_packaging.py | Cả hai JAR Java 21 đúng layout, không test artifacts |

customer_test tách customer_dev. Credentials .env, log/cache/artifact không commit.
Không dừng Java khác; chỉ restart backend do workspace quản lý sau khi xác minh PID.

## Giới hạn tích hợp

Shipping query cancellation chưa có contract chính thức. Interface mặc định
UNSUPPORTED; HTTP adapter không tự thiết kế endpoint Go. UNKNOWN giữ đang xử lý
và không resend cho tới khi có cách đối soát authoritative. Submission NOT_FOUND
không thay thế xác nhận hủy. Chưa chứng minh tích hợp Shipping thật.

VNPay merchant/IPN/refund Sandbox thực tế vẫn chưa xác minh. Tạo/đối soát refund
thuộc Task 24; UI hủy/kết quả sẽ nối ở task giao diện tương ứng.
