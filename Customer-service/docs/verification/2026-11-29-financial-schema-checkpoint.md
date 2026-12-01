# Checkpoint Task 19 — financial schema và cạnh tranh

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối 10c1e3a (Task 18).
Java 21/MySQL 8.4 cục bộ, build/test tuần tự, mỗi JVM heap 256 MB và 2 CPU.
Không Docker, không thêm dependency hoặc API Contract bên ngoài.

## Thay đổi

- V3 tạo đúng payments và refunds, đưa tổng số lên 7 bảng nghiệp vụ. Có FK local
  không cascade để không tự xóa lịch sử theo shipment/payment. Unique TxnRef,
  refund.payment_id và refund.request_id; các định danh dùng ASCII case sensitive.
- DECIMAL(15,2) và CHECK VND nguyên không âm. Constructor chặn cả phần lẻ nhỏ hơn
  độ chính xác cột trước khi MySQL làm tròn; kiểm tra miền tiền 13 chữ số nguyên.
  Giới hạn wire VNPay 12 chữ số sau nhân 100 được kiểm tra ở Task 20.
- Giữ merchant và CreateDate pay gốc, status provider riêng response code, expiry
  và lịch query UTC. CASH không bị buộc tạo merchant/reference VNPay giả.
  ID payment/refund provider riêng, vẫn là chuỗi có thể có số 0 đầu.
- Refund có lịch đối soát và JSON metadata nhỏ, giữ được nhiều request ID/thời gian/
  mã kết quả. Getter trả bản sao bất biến; không lưu secret hoặc toàn bộ payload.
- JPA PaymentStatus gồm PENDING/UNKNOWN/PAID/FAILED/EXPIRED; RefundStatus gồm
  PENDING/PROCESSING/SUCCESS/FAILED. Không gộp trạng thái sync hay vận chuyển.
- findBlockingAttempts yêu cầu transaction đang có, caller phải khóa shipment
  trước khi query và tạo attempt trong cùng transaction. FOR UPDATE đọc dữ liệu
  hiện hành kể cả transaction đã có snapshot REPEATABLE READ cũ.
- claimPending cập nhật nguyên tử PENDING → PROCESSING, cập nhật updated_at và
  không claim lại PROCESSING/SUCCESS/FAILED. Caller phải commit transaction ngắn
  trước HTTP; kiểm tra eligibility, ghi metadata request và gửi/đối soát thuộc
  Task 24, chưa có worker/HTTP refund trong Task 19.

Không thêm unique "một PAID mỗi shipment": phải giữ giao dịch thực tế ngoài dự
kiến nếu provider báo thu tiền. Cơ chế chặn attempt mới thuộc service dùng khóa
shipment và repository, không phải khả năng tự động của lời gọi save tùy ý.
Không thêm integration_tasks, scheduler tài chính hoặc endpoint chưa tới task.

## TDD và review

| Bước | Bằng chứng |
|---|---|
| FinancialSchemaIT trước V3 | 8 tests, 8 assertion failures vì thiếu bảng, 0 errors/skips |
| FinancialSchemaIT sau V3 | 8 pass |
| Persistence tests viết trước entity/repository | test-compile thất bại vì các type chưa có; không coi là runtime assertion RED |
| Sau implementation | 17 financial tests pass; sau thêm transaction/metadata cases: 19 |
| Probe bỏ FOR UPDATE tạm thời | Test_findBlockingAttempts_002 fail: expected 1 attempt, actual 2; 0 errors/skips |
| Khôi phục FOR UPDATE | Install lại artifact và chạy toàn suite thành công |
| Review độc lập chỉ đọc source/tests | Không có Critical/Important/Minor trong phạm vi Task 19 |

Probe là kiểm tra khả năng phát hiện lỗi của test, không phải kết quả của source
cuối. Barrier đặt sau khi cả hai transaction tạo snapshot và trước shipment lock;
không dùng sleep để giả lập race. Test claim dùng hai transaction/worker thật.
Test mới nằm hoàn toàn trong test/backend; không có test hook trong ứng dụng.
ShipmentSchemaIT cập nhật danh sách đầy đủ thành 7 bảng theo migration mới.

## Verification source cuối

| Kiểm tra | Kết quả |
|---|---|
| mvn -B -ntp -f customer-service/pom.xml install | BUILD SUCCESS |
| mvn -B -ntp -f test/backend/pom.xml verify -Pintegration | 95 JVM/HTTP + 129 MySQL = 224 tests, 0 failures/errors/skips |
| information_schema.tables qua FinancialSchemaIT | Đúng 7 bảng nghiệp vụ và flyway_schema_history |
| python test/tools/verify_packaging.py | Hai JAR Java 21 đúng layout, không test artifacts |
| Backend mới chạy trực tiếp Java | Flyway validate 3 migrations, áp dụng V3 vào customer_dev, startup thành công |
| GET /api/v1/public/health | HTTP 200, UP |
| GET /api/v1/customer/shipments không JWT | HTTP 401 |
| git diff --check | Không lỗi whitespace |

customer_test tách customer_dev, cùng MySQL cài trực tiếp. Backend được restart
bằng PID được quản lý đã đối chiếu tên process và thời điểm khởi động, không
dừng Java khác. Không in credential và không commit .env/cache/artifact.

Logs cục bộ: .cache/task19-schema-red.log, task19-schema-green.log,
task19-persistence-red.log, task19-financial-green.log, task19-persistence-final.log,
task19-current-read-probe.log, task19-install-final.log, task19-full-verify.log,
task19-development-startup.log. Không commit logs.

Smoke VNPay thật **chưa chạy**, gate merchant/IPN/refund cuối cùng của Task 18 còn
nguyên. Không tuyên bố đã thanh toán/hoàn tiền Sandbox. Bước tiếp: Task 20 — chữ ký,
payment URL và payment attempt bằng TDD với fixture độc lập trong test/.
