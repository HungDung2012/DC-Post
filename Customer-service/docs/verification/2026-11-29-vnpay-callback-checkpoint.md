# Checkpoint Task 21 — VNPay callbacks và đối soát

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối 2b69926 (Task 20).
Java 21/MySQL 8.4 cục bộ, build/test tuần tự, heap 256 MB, 2 CPU. Không Docker.

## Triển khai

- IPN GET xác minh chữ ký, tham số trùng, ref/merchant/amount/status và metadata.
  Khóa shipment → payment, PAID và mở đồng bộ cùng transaction. Ack RspCode/Message
  HTTP 200 sau commit; lỗi transaction trả 99, không lộ dữ liệu nội bộ.
- Thành công đến sau failure được ghi nhận; failure cũ không xóa PAID. PAID sau
  hủy giữ giao dịch thực tế và không gửi đơn; ensureRefund/worker nối tại Task 24.
- Querydr adapter riêng, checksum PIPE/HMAC-SHA512, original CreateDate của pay,
  merchant/ref/amount/type correlation. JSON strict, tối đa 64 KiB và timeout hữu
  hạn cho toàn response. Fixtures Python độc lập, không ký expected bằng app signer.
- Scheduler claim vào next_check_at bằng transaction ngắn trước HTTP, lease bằng
  tổng timeout cộng 120 giây. Kết quả chỉ áp dụng nếu lease còn khớp và attempt
  còn PENDING/UNKNOWN. IPN hoặc worker mới không bị query cũ ghi đè. Restart query
  lại sau lease; lỗi/91/94/type refund/chưa rõ giữ UNKNOWN và hẹn 5 phút.
- Return chỉ 302 tới fixed path của frontend origin allowlist. Không tin success
  hoặc redirect do trình duyệt gửi, không cập nhật tiền hay gửi vận đơn từ Return.
- Candidate/atomic claim/retry sync chấp nhận VNPAY khi có PAID local; đơn chưa
  thanh toán vẫn bị chặn dù sync_status=PENDING. Shipping lỗi giữ nguyên PAID.
- Không migration hoặc bảng mới, vẫn 7 bảng. Không HTTP trong DB transaction.
  Payment scheduler có thể bật/tắt độc lập với shipment scheduler.
- OpenAPI 14 path/16 operation, thêm nhóm payments và contract IPN/Return riêng.

## TDD và review

| Bước | Bằng chứng |
|---|---|
| Query interface chưa tồn tại | Compile RED; không coi là assertion RED |
| Query adapter scaffold | 4 tests: 2 success errors do chưa implement, 2 rejection pass |
| Query adapter sau implementation | 4 pass, sau thêm timeout/config: 6 pass trong full suite |
| Callback trước controller | 11 tests: 10 failures HTTP 404, 1 concurrent ExecutionException bọc assertion 404 |
| Callback sau implementation | 11 pass |
| Reconciliation trước API | Compile RED vì thiếu class |
| Reconciliation scaffold | 2 unit failures; 7 IT: 5 assertion failures, 2 giữ nguyên trạng thái pass |
| Scheduling độc lập trước EnableScheduling | 4 tests, 1 assertion failure |
| OpenAPI sau có route, trước sửa customizer | 1 assertion failure vì IPN có 401 sai |
| Probe bỏ lease guard | Test_reconcile_008: 1 failure, expected UNKNOWN nhưng PAID; 0 errors/skips |
| Khôi phục guard, source cuối | 117 JVM/HTTP + 159 MySQL = 276 tests đạt |
| Review độc lập chỉ đọc | Không Critical/Important; Minor thiếu stale lease regression đã bổ sung và probe |

Probe chỉ thay đổi tạm thời để xác minh regression, guard đã khôi phục và install
lại trước full suite. Các ca đồng thời dùng transaction/thread thật, barrier/latch;
không sleep để giả lập race. Không thêm test hook, fixture hoặc mock vào app.

## Verification

| Kiểm tra | Kết quả |
|---|---|
| mvn -B -ntp -f customer-service/pom.xml install | BUILD SUCCESS |
| mvn -B -ntp -f test/backend/pom.xml verify -Pintegration | 276 tests, 0 failures/errors/skips |
| python test/tools/verify_packaging.py | Hai JAR Java 21 đúng layout, không test artifacts |
| Backend chạy Java trực tiếp | Startup thành công, Flyway V3 hợp lệ, không migration mới |
| Health / private endpoint không JWT | HTTP 200 / 401 |
| IPN không chữ ký / Return giả success | 200 RspCode 97 / 302 fixed frontend result path |
| OpenAPI đang chạy | 14 path/16 operation, 5 nhóm, IPN không khai báo Bearer/401 |
| git diff --check | Không lỗi whitespace |

customer_test tách customer_dev. Chỉ restart PID backend được quản lý đã xác minh,
không dừng Java khác. Logs .cache/task21-*.log không commit; .env/credential và
artifact không đưa vào Git.

Sandbox payment/query/IPN/refund thật **CHƯA CHẠY** do thiếu merchant/IPN; còn gate
xác minh refund cuối cùng. Test local không chứng minh tích hợp provider thực tế.
API đọc payment/lịch sử/CASH thuộc Task 22, hủy và refund Tasks 23–24; UI kết quả
thuộc Task 30. Return không thể hiển thị kết quả đầy đủ cho tới khi có UI/API này.
