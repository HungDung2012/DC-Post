# DC Post — Customer

Phân hệ Customer của hệ thống quản lý vận đơn Microservices. Đặc tả:
[PROJECT_SPEC.md](PROJECT_SPEC.md),
[GPS Customer: cấu hình và chạy thử](docs/customer-gps-tracking.md),
[thiết kế](docs/superpowers/specs/2026-11-24-customer-service-design.md),
[kế hoạch](docs/superpowers/plans/2026-11-24-customer-service-implementation.md).

## Trạng thái

Đã triển khai Backend đăng ký, đăng nhập, refresh/logout, bảo mật HTTP, hồ sơ và đổi
mật khẩu (Tasks 01–09). Access token có hạn 24 giờ; refresh có hạn 7 ngày.
Frontend `client/` đã có giao diện Customer từ v0: xác thực, hồ sơ, tạo/list/detail
vận đơn, thanh toán/VNPay result, dashboard cục bộ và lịch sử hoàn tiền chỉ đọc.
API báo phí, dashboard và refund history được bổ sung trong phạm vi Customer.
Kiểm thử trình duyệt và tích hợp thực tế còn chờ môi trường Backend hoạt động;
xem [checkpoint Frontend](docs/verification/2026-12-01-customer-frontend-checkpoint.md).
Tasks 11–12 đã có schema
shipments/shipment_items, snapshot và dịch vụ tạo đơn chống trùng, xác minh lại phí.
Task 13 đã có [API nội bộ tạo đơn tại quầy](docs/references/customer-counter-api.md)
với xác thực service và quyền riêng. Task 14 đã có [API Customer tạo/list/detail](docs/references/customer-shipment-api.md),
giới hạn quyền sở hữu và giữ snapshot khi Shipping lỗi. Task 15 đã có
[scheduler MySQL và atomic claim](docs/references/shipment-synchronization.md), gửi CASH
và chặn VNPAY khi chưa có dữ liệu thanh toán xác minh. Task 16 đã có phục hồi sau
restart, đối soát UNKNOWN và retry có backoff khi đủ bằng chứng an toàn. Thanh toán có tạo attempt, IPN và query tại Tasks 20–21.
Task 22 đã có xác nhận CASH qua service có quyền và lịch sử thanh toán theo quyền
sở hữu, chống thu trùng; không thêm bảng. Task 23 đã có hủy local/external, giữ
trạng thái đang xử lý khi chưa rõ và scheduler đối soát; hoàn tiền thuộc Task 24.
Task 17 chuẩn hóa [Customer API và error contract](docs/customer-api.md): phân trang
dùng `items`, validation dùng `fieldErrors`, Problem Details có correlation ID.
Swagger tại `/swagger-ui/index.html` có năm nhóm auth/customer/internal/public/payments;
chỉ công bố endpoint Customer đã triển khai.
Tích hợp ngày 06/12/2026 đã nối các API Warehouse Go thật, gồm tạo/đối soát/hủy,
bưu cục, tracking và thống kê; xem [hợp đồng và cước nội bộ](docs/warehouse-bridge-and-local-pricing.md).
Cước mặc định 20.000 VND/kg đầu và 5.000 VND/kg tăng thêm làm tròn lên,
lưu trong `shipments.shipping_fee` có sẵn, không thêm bảng.
Xem [bằng chứng checkpoint](docs/verification/2026-11-24-identity-checkpoint.md)
và [cách gọi API xác thực](docs/references/customer-auth-api.md).
Checkpoint mới nhất: [Hủy vận đơn an toàn](docs/verification/2026-11-29-cancellation-checkpoint.md).

## Yêu cầu môi trường

- JDK 21 LTS, Maven 3.9, Node >=22.12, npm và MySQL 8.4 cài trực tiếp.
- Development và kiểm thử không cần Docker. Theo yêu cầu ngày 24/11/2026,
- Xem [phiên bản đã xác minh](docs/references/toolchain.md).

Với môi trường Windows hiện tại, chọn JDK 21 chỉ cho terminal:

```powershell
$env:JAVA_HOME = 'C:/Program Files/Java/jdk-21.0.12.1'
$env:Path = "$env:JAVA_HOME/bin;" + $env:Path
mvn -version
```

## Build

Chạy từ root repository:

```powershell
mvn -f server/pom.xml clean install
npm.cmd --prefix client ci
npm.cmd --prefix client run typecheck
npm.cmd --prefix client run build
```

Backend có plain JAR cho module test phụ thuộc và JAR `-exec.jar` để chạy.
Maven cache ở `.cache/maven`, không đưa vào Git.
`.mvn/jvm.config` giới hạn heap Maven 256 MB; JVM kiểm thử cũng giới hạn 256 MB
và 2 CPU. Đây là giới hạn heap mỗi tiến trình, không phải tổng RAM toàn dự án.

## Chạy development

Sao chép `.env.example` thành `.env` nếu chưa có, thay DB_URL/DB_USERNAME/DB_PASSWORD
bằng thông tin MySQL cài trên máy và thay các key minh họa bằng giá trị cục bộ.
Không commit `.env`. Chưa có merchant VNPay vẫn build được; tích hợp Sandbox thật cần
credential và IPN URL được xác minh ở giai đoạn thanh toán.

```powershell
# Chỉ thực hiện lần đầu, khi chưa có .env:
Copy-Item .env.example .env
# Sửa thông tin MySQL trong .env trước khi chạy.
# Nạp file KEY=value thuần; không dùng dấu nháy bao quanh giá trị.
Get-Content .env | ForEach-Object {
    if ($_ -match '^([A-Z][A-Z0-9_]*)=(.*)$') {
        [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
    }
}
java -Xms32m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2 -jar server/target/customer-service-0.1.0-SNAPSHOT-exec.jar
```

MySQL phải đang chạy, có database `customer_dev` và tài khoản ứng dụng tương ứng.
Service Windows hiện có tên `MySQL84`; có thể bật trong Services nếu đang dừng.
Không dùng lại credential Docker cũ nếu MySQL cục bộ chưa có tài khoản đó.

Mở terminal khác cho Frontend:

```powershell
npm.cmd --prefix client run dev
```

Frontend mặc định gọi `http://localhost:18080`. Nếu cần đổi URL, sao chép
`client/.env.example` thành `client/.env.local`, sửa `VITE_API_BASE_URL`
và khởi động lại Vite (build lại nếu chạy preview). Vite không tự đọc `.env` ở root.
Chỉ đặt cấu hình công khai trong biến `VITE_*`.

Checklist nghiệm thu: [kiểm thử Frontend thủ công](test/frontend/manual/customer-frontend-checklist.md).
Bưu cục/DROP_OFF, public tracking và chỉ số Shipping đã nối Warehouse;
cần cấu hình URL/API key đúng và chạy hai backend để kiểm thử trình duyệt.
Trạng thái vận đơn tự làm mới mỗi 15 giây khi đang xử lý; dashboard cập nhật mỗi phút.
Chưa triển khai worker tự hoàn tiền hoặc cổng thanh toán mới.

Frontend: http://localhost:5173. Backend: http://localhost:18080 (SERVER_PORT trong .env).
Database development: `localhost:3306/customer_dev`.
VITE_API_BASE_URL được đưa vào frontend lúc build, không được dùng để lưu secret.
API key nội bộ được cấu hình riêng bằng INTERNAL_COUNTER_API_KEY và
INTERNAL_CASHIER_API_KEY. Để trống thì service tương ứng không được cấp quyền.
OPENAPI_ENABLED điều khiển Swagger/OpenAPI; mặc định bật cho development.

Spring Boot không tự đọc `.env`; đoạn PowerShell ở trên chỉ nạp biến vào terminal
hiện tại, không in secret hoặc thực thi nội dung file. Có thể dùng cấu hình Environment
Variables của IDE thay thế. Health: `/api/v1/public/health`.
Mock tích hợp chạy bằng `python test/mock-server/server.py`; xem
[hướng dẫn mô phỏng](test/mock-server/README.md). Không cần bật mock để chạy unit test.
Scheduler mặc định xử lý tối đa 10 đơn cần đối soát rồi 10 đơn CASH hoặc VNPAY PAID đến hạn mỗi chu kỳ;
nghỉ 10 giây sau chu kỳ. SHIPMENT_SYNC_ENABLED=false tắt scheduler. PROCESSING quá
2 phút được đối soát; UNKNOWN tra cứu lại sau 1 phút, không tự gửi lại. Retry an toàn
dùng backoff từ 30 giây, tối đa 5 lần submit. Adapter hiện tại chưa cho retry sau
NOT_FOUND khi chưa xác minh contract. Xem [cấu hình và điều kiện retry](docs/references/shipment-synchronization.md).
VNPAY chỉ được gửi khi có payment PAID đã xác minh; lỗi Shipping vẫn giữ nguyên PAID.

Task 18 đã đối chiếu [giao thức VNPay](docs/references/vnpay-sandbox.md) và ghi
[điều kiện tích hợp](docs/references/integration-readiness.md). Smoke Sandbox
payment/query/IPN/refund chưa chạy do thiếu merchant và IPN; chưa xác minh cách
xác nhận refund cuối cùng. Không tự báo SUCCESS hoặc gửi lại refund chưa rõ.

Task 19 đã tạo schema/JPA payment và refund, giữ đúng 7 bảng nghiệp vụ. Đây là
lớp lưu trữ và primitive khóa/claim. Xem [checkpoint Task 19](docs/verification/2026-11-29-financial-schema-checkpoint.md).

Task 20 có POST `/api/v1/customer/shipments/{id}/payments/vnpay`: tạo attempt và
URL ký HMAC-SHA512, khóa chống tạo trùng, dùng phí từ backend. Thiếu merchant trả
503 an toàn và không lưu attempt mới. IPN/Return/query và mở đồng bộ đơn đã PAID
đã có tại Task 21; hiện chưa chạy luồng thanh toán đầy đủ trên Sandbox. Xem
[checkpoint Task 20](docs/verification/2026-11-29-vnpay-payment-attempt-checkpoint.md).

Task 21 đã có IPN, Return điều hướng cố định và querydr với checksum PIPE.
Scheduler đối soát lưu lease trực tiếp trên payments, HTTP ngoài transaction,
không kết luận thất bại từ timeout hoặc hết hạn local. Không thêm bảng/migration.
PAID sau hủy được giữ để nối hoàn tiền ở Task 24; hiện chưa có worker refund.
VNPAY_RESULT_URL phải dùng origin trong CORS allowlist và path kết quả cố định;
VNPAY_RECONCILIATION_ENABLED=false tắt đối soát độc lập với scheduler vận đơn.
Xem [checkpoint Task 21](docs/verification/2026-11-29-vnpay-callback-checkpoint.md).

## Kiểm thử

Xem [test/README.md](test/README.md). Test chỉ nằm trong `test/`, không nằm trong
source ứng dụng. Build/install lại Backend trước khi chạy module test độc lập.
`mvn -f test/backend/pom.xml test` chạy nghiệp vụ và HTTP adapter trên JVM,
không cần MySQL hoặc Docker. Test database chạy riêng với MySQL cục bộ,
database `customer_test`, cấu hình bằng TEST_DB_URL/TEST_DB_USERNAME/TEST_DB_PASSWORD.

Frontend dùng `npm.cmd --prefix client test` cho kiểm thử schema, payload và lịch
làm mới bằng Node test runner; kết hợp typecheck/build và checklist trình duyệt.
