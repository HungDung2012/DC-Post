# Kiểm thử Customer

Toàn bộ mã, cấu hình, fixture, mock và script kiểm thử nằm trong `test/`.
Module Maven này không được đưa vào dependency hoặc image của ứng dụng.

Trong PowerShell, chọn JDK 21 cho terminal hiện tại:

```powershell
$env:JAVA_HOME = 'C:/Program Files/Java/jdk-21.0.12.1'
$env:Path = "$env:JAVA_HOME/bin;" + $env:Path
mvn -version
mvn -f customer-service/pom.xml clean install
mvn -f test/backend/pom.xml test
```

Lệnh `test` chạy test nghiệp vụ và HTTP adapter trên JVM, không cần Docker, MySQL
hoặc Python server. `.mvn/jvm.config` và cấu hình module test giới hạn heap 256 MB,
2 CPU và dùng Serial GC để giảm bộ nhớ. Không chạy Maven và các build khác song song
trên máy hiện tại. Giới hạn heap không bao gồm toàn bộ bộ nhớ native của JVM.

Unit test dùng tên class `*Test`; integration test dùng `*IT`. Mỗi method có Javadoc,
tên `Test_<methodName>_001` và số tăng dần. Build/install lại Backend sau khi sửa source
để module test không chạy với artifact cũ.

Nhóm `*IT` chỉ chạy khi chọn profile `integration`, cần MySQL cài trực tiếp đang chạy.
Mặc định dùng `localhost:3306/customer_test`, tài khoản `customer_test`;
development dùng database riêng `customer_dev`. Chuẩn bị database/tài khoản test
trong MySQL cục bộ, rồi thiết lập biến môi trường trong terminal (không commit mật khẩu):

```powershell
$env:TEST_DB_URL = 'jdbc:mysql://localhost:3306/customer_test?connectionTimeZone=UTC'
$env:TEST_DB_USERNAME = 'customer_test'
# Đặt TEST_DB_PASSWORD bằng mật khẩu tài khoản MySQL test của bạn qua IDE hoặc terminal.
mvn -f test/backend/pom.xml verify -Pintegration
```

Không trỏ test vào database development hoặc production. Không cần database server
thứ hai; hai database và tài khoản được phân quyền riêng có thể dùng chung MySQL cục bộ.
`test/compose.yml` chỉ được giữ làm tham chiếu lịch sử, không được tự khởi chạy trên máy này.

Hiện có 121 test nghiệp vụ/HTTP (45 identity/auth/profile, 18 adapter, 1 tracking generator,
18 tạo đơn/biểu diễn lỗi HTTP, 3 query/enrichment, 10 sync/scheduler/config, 4 cancellation scheduler/config, 22 VNPay signing/URL/service/query/scheduler) và 196 integration tests MySQL (27 identity/auth/profile,
8 schema vận đơn, 4 persistence/domain, 6 tạo đơn/idempotency, 9 counter API, 13 Customer shipment API,
14 sync/atomic claim, 17 recovery/retry, 12 error/API contract, 19 financial schema/persistence/concurrency, 10 VNPay payment attempt, 20 IPN/reconciliation/paid sync, 18 CASH/payment ownership, 19 cancellation). Checkpoint Task 23 đã chạy toàn bộ 317 test trên Java/MySQL cục bộ, không Docker.
Các ca mới kiểm tra chuẩn hóa snapshot, xác minh phí, replay trước dependency,
hai request đồng thời cùng key (cùng hoặc khác payload), retry collision tracking,
rollback toàn bộ khi một item lỗi và HTTP dependency chạy ngoài transaction.
CounterShipmentIT kiểm tra endpoint thật qua HTTP filters/MockMvc và MySQL: service source,
guest không có user, chặn liên kết customer chưa xác minh, actor INT không bị cắt số,
scope giữa hai service, replay dữ liệu chuẩn hóa, conflict payload/actor, concurrent create
và phân quyền CASH. Probe tạo counter cũ đã bỏ để không trùng mapping endpoint thật;
probe CASH còn giữ cho security test đến task triển khai xác nhận tiền mặt.
ShipmentCreationHttpTest vẫn chỉ dùng probe để kiểm tra Problem Details;
controller tạo đơn ONLINE thật được kiểm tra trong ShipmentOwnershipIT tại Task 14.
ShipmentOwnershipIT xác minh cả SQL count/search/ownership, phân trang ổn định,
snapshot/items và HTTP enrichment ngoài transaction. ShipmentQueryServiceTest kiểm tra
payload tracking sai vẫn giữ snapshot và từ chối Instant vượt phạm vi MySQL DATETIME.
ShipmentSyncClaimIT xác minh claim commit trước HTTP, worker cạnh tranh dùng barrier/latch,
due/cancellation/VNPAY guard, candidate limit/order, stale result và backoff cho connect
timeout chắc chắn chưa gửi; lỗi không chắc chắn không tự gửi lại. Có một ca gọi ShippingHttpAdapter thật tới HTTP server loopback, kiểm tra
payload/key và PROCESSING đã thấy từ connection MySQL khác. Profile test tắt scheduler
nền; ShipmentSyncSchedulerTest kiểm tra batch độc lập, lỗi một worker không chặn worker
tiếp theo và wiring bật/tắt task bằng ApplicationContextRunner. ShipmentRecoveryIT kiểm tra
restart từ trạng thái MySQL, PROCESSING hết hạn, UNKNOWN có lease, hai worker đối soát
đồng thời, worker cũ không ghi đè, FOUND/NOT_FOUND/UNSUPPORTED, giới hạn attempt và
đổi trạng thái hủy/phương thức thanh toán khi đang tra cứu. HTTP loopback thật mô phỏng
HTTP 500, response sai và read timeout sau khi server nhận POST, sau đó GET FOUND;
chỉ một POST được gửi. ShipmentSyncPropertiesTest kiểm tra backoff có trần, cấu hình
sai và processing timeout phải lớn hơn tổng timeout adapter. Không thêm test hook vào app.
ErrorResponseIT gọi controller/security/MySQL thật, chỉ mock Pricing: validation có
fieldErrors; malformed JSON/query/header; 401/403/404/409/429/502/503 và lỗi bất ngờ
500 không lộ dữ liệu; pagination dùng items. Test gọi OpenAPI thật và từng nhóm,
xác minh security, 201, schema map string, route ownership và không lộ principal/key.
Integration tests kiểm tra migration, rollback khi ghi role lỗi, refresh đồng thời,
CSRF/CORS/API key, thu hồi token và đổi mật khẩu. Các tài khoản fixture được rollback
hoặc xóa sau test. Nhánh lỗi liên kết role dùng repository spy chỉ ở test để đưa ra
role ID không tồn tại; kiểm tra FK và rollback vẫn chạy trên MySQL thật.

FinancialSchemaIT kiểm tra đúng 7 bảng và Flyway, unique reference/request/payment
refund, DECIMAL(15,2), VND nguyên, enum local và FK không cascade. FinancialPersistenceIT
kiểm tra JPA/UTC/provider metadata, JSON request history, query attempt PENDING/UNKNOWN/
PAID dưới shipment lock và current read, hai transaction cùng snapshot cũ chỉ tạo
một attempt, atomic claim refund chỉ một worker và không claim lại PROCESSING.
Đây là primitive persistence, chưa phải kiểm thử luồng thanh toán/hoàn tiền thật.
Không gọi VNPay Sandbox; eligibility, metadata trước HTTP và reconciliation thuộc
Tasks 20–24. Bằng chứng tại docs/verification/2026-11-29-financial-schema-checkpoint.md.

Để chạy riêng một integration class không chạy lại unit suite:

```powershell
mvn -f test/backend/pom.xml test-compile failsafe:integration-test failsafe:verify -Pintegration '-Dit.test=IdentitySchemaIT'
```

Lifecycle verify ở trên chạy cả hai suite. Maven được cấu hình thất bại nếu suite được chọn không có test; không coi việc
biên dịch module là đã kiểm thử nghiệp vụ thành công.

Mock Python độc lập: `python test/mock-server/smoke.py`. Test
`DevelopmentAdapterTest` tự bật HTTP server JVM trên cổng ngẫu nhiên, chạy trong
suite mặc định. Chưa có contract Go thì các test này chỉ xác minh giao thức mô phỏng.

Surefire/Failsafe nạp Mockito bằng Java agent của module test, không đưa agent hoặc
Mockito vào JAR ứng dụng. DEBUG=false được đặt riêng cho tiến trình kiểm thử để
không kế thừa biến DEBUG của máy. HTTP tests tắt việc in toàn request khi thất bại,
tránh đưa token/cookie vào output.

Kiểm tra cách đóng gói sau khi build Backend:

```powershell
python test/tools/verify_packaging.py
```

Task 20: VnPaySignerTest/VnPayHttpAdapterTest dùng fixture độc lập Python/Node,
PaymentServiceTest kiểm tra guards và replay. PaymentAttemptIT kiểm tra controller,
security, phí backend, pending replay, hai transaction đồng thời, hết hạn/UNKNOWN,
merchant rotation và lỗi amount trước insert. OpenAPI Task 20 công bố 12 path/14 operation.
Không chạy VNPay Sandbox thật; IPN/query thuộc Task 21.

Task 21: VnPayQueryHttpAdapterTest có 6 ca HTTP loopback, fixture PIPE/HMAC Python
độc lập, checksum request JCA trong test, JSON trùng/trailing/type, correlation,
amount, timeout và response size. PaymentReconciliationTest có 4 ca batch/config,
bao gồm scheduler độc lập với shipment scheduling và tắt worker theo cấu hình.
PaymentNotificationIT có 20 ca MySQL/MockMvc: IPN, Return, duplicate/concurrent,
late PAID, canceled paid, claimed lease trước HTTP, UNKNOWN/query91/type02,
IPN thắng query cũ, worker cũ không ghi đè lease mới, một submit VNPAY PAID,
Shipping lỗi giữ PAID, retry chắc chắn chưa gửi và chặn resubmit sau hủy.
Probe bỏ lease guard làm regression Test_reconcile_008 fail; guard đã khôi phục,
full suite cuối đạt. Test profile tắt cả hai scheduler, không ảnh hưởng app config.
OpenAPI tại Task 21 có 14 path/16 operation. Sandbox thật vẫn chưa chạy.

Task 22: CashPaymentIT có 11 ca xác nhận, phân quyền, kiểm tra số tiền/phương thức,
replay đúng timestamp, late CASH sau hủy và 3 dạng race. Race cùng biên nhận trên
hai vận đơn lặp 5 lần với transaction thật; regression bắt MySQL 1213 dưới
REPEATABLE READ, đã sửa transaction CASH sang READ_COMMITTED để tránh gap lock.
Shipment vẫn khóa và unique transaction_ref vẫn bảo vệ ghi trùng.
PaymentOwnershipIT có 7 ca list/count/pagination/filter, foreign/guest/anonymous,
safe projection và GET không mutation. ErrorResponseIT xác minh OpenAPI hiện có
17 path/19 operation, security riêng và lỗi CASH/payment detail.

Task 23: ShipmentCancellationIT có 19 ca local/external, quyền sở hữu, reason/key,
idempotency, timeout, submission lookup, cancellation lookup, lease, stale worker,
hai request, claim-vs-cancel và PAID-vs-cancel bằng barrier/latch/transaction thật.
CancellationReconciliationTest có 4 ca batch/config; scheduler bật/tắt độc lập.
Test_sync_003 của Task 15 chỉ chặn REQUESTED/UNKNOWN/CONFIRMED; Task 23 bổ sung
Test_rejected_001 chứng minh REJECTED được tiếp tục khi đủ điều kiện.
OpenAPI hiện 18 path/20 operation. Mock lookup chỉ ở test/; HTTP adapter thật chưa
có contract lookup hủy, mặc định UNSUPPORTED, không tự gửi lại cancel khi UNKNOWN.
