# Checkpoint Task 17 — Customer API và error contract

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối Task 16 tại f138608.
JDK 21/MySQL 8.4 cục bộ, không Docker. Không thêm bảng, migration hoặc dependency.

## Kết quả

- [Customer API v1](../customer-api.md) mô tả 11 path/13 operation đã triển khai:
  auth, profile, tạo/list/detail shipment, tạo counter và health. Bao gồm security,
  idempotency, pagination, error codes và giới hạn tích hợp. Không xuất bản endpoint
  Go, Pricing/Warehouse hoặc API payment/refund/tracking/dashboard chưa triển khai.
- Error contract dùng application/problem+json với type/title/status/detail/code/
  correlationId; validation có fieldErrors map field-path → message. FEE_CHANGED
  có currentFee đã xác minh. Lỗi filter và MVC khớp X-Correlation-ID trong header.
- Handler giữ semantics HTTP và headers của lỗi MVC; malformed JSON, thiếu header,
  query/path sai kiểu được INVALID_REQUEST 400, method 405, media type 415. Lỗi
  bất ngờ trả INTERNAL_ERROR 500 an toàn; không echo exception, SQL hoặc rejected input.
- BusinessException là base cho lỗi nghiệp vụ có status/code/safeDetail; hiện dùng
  bởi ShipmentQueryException. Mapping các mã shipment/auth/dependency giữ nguyên.
- ShipmentListResponse triển khai PageResponse interface, dùng items/page/size/
  totalElements/totalPages, giữ capabilities. Không bọc success/data hoặc lồng page.
  Task 17 đổi content → items và errors → fieldErrors, không giữ alias cũ; tài liệu
  và regression được cập nhật trước khi triển khai Frontend nghiệp vụ.
- Springdoc có nhóm auth/customer/internal/public, security schemes cho JWT,
  internal API key và cookie/CSRF, response schema và correlation header. Principal
  nội bộ được ẩn, register mô tả HTTP 201; không có giá trị token/key trong spec.
- ApiProblem đăng ký cùng response references sau bước Springdoc clone/prune để
  giữ map fieldErrors có additionalProperties.type=string. Không đặt global path
  filter vì Springdoc ưu tiên nó hơn bộ lọc group. packages-to-scan giới hạn code
  Customer; từng group dùng path filter riêng. Kiểm tra cả spec tổng lẫn từng nhóm.

Không thay đổi quyền sở hữu dữ liệu, kiến trúc, auth TTL, database hoặc luồng sync.
VNPAY vẫn chưa được gửi đến Shipping trước Task 21 xác minh PAID. Frontend hiện còn
scaffold; các API chưa triển khai được ghi rõ, không xem mock protocol là contract thật.

## TDD và review

ErrorResponseIT được viết trước thay đổi source, chạy trên Spring Boot/security và
MySQL thật; chỉ PricingClient được mock để kiểm soát response/lỗi dependency. Không
thêm probe, test hook hoặc test profile vào ứng dụng. Mỗi test có Javadoc và tên
Test_<method>_<number>.

| Kiểm tra | Kết quả |
|---|---|
| RED ban đầu ErrorResponseIT | 12 tests, 6 assertion failures, 0 errors |
| GREEN tập trung | 10 unit/HTTP + 25 MySQL IT, 0 failures/errors/skips |
| ErrorResponseIT cuối | 12 pass |
| ShipmentOwnershipIT sau chuẩn hóa items | 13 pass |

Các ca giữ nguyên đã pass từ baseline được ghi nhận là regression, không tạo RED
giả: 401, permission 403, private 404, fee/idempotency 409, rate limit 429 và dependency
502/503. Các assertion RED phát hiện fieldErrors, binding contract, fallback 500,
protocol errors, items và schema/grouping OpenAPI còn thiếu.

Kiểm thử mới kiểm tra input bị từ chối không lộ trong body; header/body correlation
khớp; rate limit thật trả Retry-After; request tạo đơn ghi/read MySQL thật; schema
thật có items và fieldErrors string map, nhóm chỉ chứa prefix đúng, không có principal
hoặc credential. Không dùng mock cho controller, security, handler hay OpenAPI.

Review độc lập chỉ đọc source/tests/docs, gồm phần đăng ký schema và filter riêng
từng group: không có Critical/Important. Reviewer không chạy build/test; kết quả
dưới đây được xác minh từ phiên triển khai.

## Verification

| Kiểm tra | Kết quả |
|---|---|
| `mvn -B -ntp -f customer-service/pom.xml install` sau source cuối | BUILD SUCCESS |
| `mvn -B -ntp -f test/backend/pom.xml verify -Pintegration` | 95 unit/HTTP + 110 MySQL IT = 205, 0 failures/errors/skips |
| `python test/tools/verify_packaging.py` | Hai JAR Java 21 đúng layout, không test artifacts |
| `git diff --check` | Không lỗi whitespace |
| Backend chạy trực tiếp JAR mới | Startup thành công; Flyway validate 2 migrations, schema hiện hành |
| GET http://localhost:18080/api/v1/public/health | 200, UP |
| GET /api/v1/customer/shipments không JWT | 401 |
| GET /swagger-ui/index.html | 200 |
| GET /v3/api-docs | 200, 11 path |
| GET /v3/api-docs/auth | 5 path, 0 path ngoài nhóm |
| GET /v3/api-docs/customer | 4 path, 0 path ngoài nhóm |
| GET /v3/api-docs/internal | 1 path, 0 path ngoài nhóm |
| GET /v3/api-docs/public | 1 path, 0 path ngoài nhóm |

Build/test chạy tuần tự, heap mỗi JVM 256 MB, 2 CPU; backend dùng Serial GC.
customer_test tách customer_dev. Không đọc/in credential ra output hoặc commit .env;
mọi test/mock/fixture/config/script kiểm thử chỉ trong test/. Không chạy Docker.

Log cục bộ không commit: .cache/task17-error-red.log, task17-error-green.log,
task17-openapi-diagnostic.log, task17-install.log, task17-full-verify.log,
task17-development-startup.log (các tên rút gọn cùng nằm trong .cache/).

Bước tiếp theo: Task 18 — xác minh tài liệu và điều kiện VNPay trước migration tài chính.
