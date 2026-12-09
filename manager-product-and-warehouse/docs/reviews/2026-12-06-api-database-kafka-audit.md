# Rà soát API, database, luồng xử lý và Kafka

Ngày kiểm tra: 06/12/2026. Commit được kiểm tra: `f7e3c5f0`.

Kết luận: các module biên dịch và các bộ test hiện có chạy qua, nhưng còn lỗi tích hợp, lỗi luồng và các điểm nghẽn Kafka/WebSocket. Chưa có bằng chứng chịu tải hoặc chịu lỗi để kết luận hệ thống xử lý được mọi trường hợp quá tải.

Đây là audit source hiện tại, không phải triển khai tính năng. Không sửa source ứng dụng, migration hoặc dữ liệu. Phạm vi thay đổi được phép vẫn tuân theo `docs/00_Project_Context_And_Scope_Guard.md`; nhận xét về Admin/Shipper/Customer chỉ mô tả code đang tồn tại và ranh giới tích hợp, không mở rộng phạm vi warehouse.

## Phạm vi và mức độ xác nhận

- Đọc router, middleware, DTO, usecase/service, repository, migration, cấu hình Docker và các màn hình liên quan trong warehouse, Customer và Admin.
- Đối chiếu API phía gọi với phía nhận; kiểm tra idempotency, khóa dữ liệu, chuyển trạng thái, payment/cancellation và đường GPS Kafka → DB → WebSocket.
- P1: chặn một luồng chính hoặc nguy cơ phá contract schema. P2: sai nghiệp vụ/quyền, mất cập nhật hoặc suy giảm vận hành ở tình huống cụ thể. P3: dư thừa/cải thiện cục bộ.
- Các finding bên dưới được xác nhận bằng code; những tình huống chưa mô phỏng bằng hệ thống chạy thật được ghi rõ. Không dùng kết quả unit test để suy ra throughput hay độ bền dữ liệu của Kafka.
- Không kiểm tra được schema PostgreSQL đang chạy: kết nối read-only tới endpoint local cấu hình cho Admin bị từ chối tại `localhost:15432`; Docker Desktop Linux engine cũng chưa chạy. Không khởi động ứng dụng có AutoMigrate và không chạy migration lên database người dùng.

## API mới đã có nhưng Customer chưa nối

Warehouse đã có các endpoint sau tại `internal/delivery/http/router.go:24`:

| Nhu cầu | Endpoint hiện có bên Go | Tình trạng Customer |
| --- | --- | --- |
| Chọn bưu cục | `GET /api/v1/public/warehouses/drop-off` | Adapter vẫn gọi `/dev/warehouse/locations`; frontend tạo đơn chưa có luồng chọn bưu cục hoàn chỉnh |
| Tra cứu công khai | `GET /api/v1/public/shipments/tracking/:tracking_code` | Màn hình public chỉ hiển thị chưa khả dụng, chưa gọi API |
| Tiếp nhận kiện Customer | `POST /api/v1/internal/shipments/submissions` | Adapter vẫn gọi `/dev/shipping/submissions` |
| Đối soát tiếp nhận | `GET /api/v1/internal/shipments/submissions/:tracking_code` | Adapter vẫn gọi đường dẫn development |
| Yêu cầu hủy | `POST /api/v1/internal/shipments/submissions/:tracking_code/cancel` | Adapter vẫn dùng giao thức development |
| Đối soát yêu cầu hủy | `GET /api/v1/internal/shipments/submissions/:tracking_code/cancellations/:request_key` | `ShippingClient.findCancellation` vẫn mặc định `UNSUPPORTED` |
| Đọc tracking nội bộ | `GET /api/v1/internal/shipments/tracking/:tracking_code` | Adapter vẫn gọi `/dev/shipping/tracking/...` |
| Tổng hợp trạng thái khách hàng | `GET /api/v1/internal/customers/:customer_id/shipments/summary` | Dashboard Customer vẫn trả `shippingMetricsAvailability = UNAVAILABLE` |

Không có căn cứ nói những API mới trên là dư. Public/internal/authenticated có mục đích và quyền khác nhau. Phần thiếu chính hiện tại là tích hợp phía gọi và kiểm thử xuyên hai service.

Kafka đang truyền **GPS shipper cho màn hình Admin**. Không thấy producer/consumer Kafka trong luồng scan vận đơn warehouse hoặc frontend Customer. Do đó việc có bản đồ GPS chưa chứng minh Customer nhận được trạng thái vận đơn theo thời gian thực.

## Các finding cần xử lý

### A01 — P1: contract Customer và warehouse vẫn chưa tương thích

Bằng chứng:

- `Customer-service/server/src/main/java/com/dcpost/customer/integration/warehouse/WarehouseHttpAdapter.java:21` gọi `/dev/warehouse/locations`.
- `Customer-service/server/src/main/java/com/dcpost/customer/integration/shipping/ShippingHttpAdapter.java:23` và các method tiếp theo gọi `/dev/shipping/...`.
- `Customer-service/server/src/main/java/com/dcpost/customer/integration/common/DevelopmentHttpTransport.java` đọc JSON ở root và chưa cung cấp `X-API-Key` cho Go. Header `Idempotency-Key` đã có ở cả hai bên.
- Go yêu cầu `X-API-Key` ở nhóm internal. Response có envelope `success/message/data` tại `pkg/response/response.go:19`.
- `CustomerParcelSubmitReq` tại `internal/dto/shipment_dto.go:68` yêu cầu `external_customer_id`, dùng snake_case và contact/parcel dạng phẳng. `ShipmentSubmission` bên Java dùng camelCase, contact/parcel dạng lồng và chưa mang customer ID.

Trigger: cấu hình các base URL Warehouse/Shipping của Customer trỏ trực tiếp tới service Go hiện tại. Hậu quả: gọi sai route; chỉ đổi URL vẫn gặp lỗi auth, payload hoặc parse response. Đơn Customer chưa thể đồng bộ xuyên service theo contract mới.

Hướng khắc phục: mapping đầy đủ contract, identity đã xác thực, header và envelope; nối cancellation lookup/dashboard/public tracking; thêm test contract gọi HTTP thật giữa hai service. Không chỉ thay chuỗi URL. Pricing/VNPay là dependency/phạm vi khác, không suy ra đã tích hợp chỉ vì warehouse merge thành công.

### A02 — P2: scan ORDER có thể xóa kho hiện tại và làm sai quyền STAFF

Vị trí: `internal/usecase/shipment_usecase.go:211` đến phần cập nhật shipment ở dòng 219; fallback kiểm tra kho ở dòng 169 và 354.

Trigger: đơn ORDER đã chuyển từ kho A tới B. STAFF kho B scan `OUT_FOR_DELIVERY` hoặc `DELIVERY_FAILED` mà bỏ `warehouse_id`, là request hợp lệ theo `docs/04_API_Specification.md:284`.

`eventWarehouse` lấy trực tiếp từ request; chỉ nhánh CUSTOMER_PARCEL được fallback về `scanWarehouse`. Nhánh ORDER ghi `current_warehouse_id = NULL`. Lần scan/đọc sau fallback về kho A, khiến STAFF kho B có thể bị 403, STAFF kho A lại có quyền, còn tracking mất vị trí hiện tại.

Cần giữ kho hiện tại đã xác định khi request không chuyển kho. Thiếu test ORDER scan bỏ field ở kho đích khác kho nguồn; các test scan hiện có đều truyền warehouse ID.

### A03 — P2: WebSocket chậm chặn consumer Kafka và các client khác

Vị trí: `admin-service/backend/internal/tracking/tracking.go:131` và lời gọi Broadcast tại dòng 281.

`Broadcast` giữ mutex toàn cục, ghi từng socket tuần tự và đặt write deadline 4 giây. Consumer gọi trực tiếp hàm này trước khi lấy message tiếp theo.

Trigger: nhiều client kết nối nhưng không đọc/đọc chậm, làm đầy buffer socket. Với N client chậm, một vòng broadcast có thể mất gần 4 × N giây trước khi loại các socket lỗi. Trong thời gian đó consumer bị chặn; client khỏe, thao tác thêm/xóa connection và GPS tiếp theo đều bị ảnh hưởng.

Cần tách writer của từng client khỏi consumer, queue giới hạn và quy tắc loại client chậm; kiểm tra có giới hạn số connection. Chưa có test slow-client isolation hoặc load test để đo lag.

### A04 — P2: GPS đến muộn ghi đè GPS mới

Vị trí: `admin-service/backend/internal/tracking/tracking.go:266`; `admin-service/frontend/src/pages/TrackingMap.tsx:108`.

Trigger: GPS t2 đã ghi, sau đó request GPS t1 cũ hơn đến muộn nhưng vẫn nằm trong cửa sổ thời gian được chấp nhận. Upsert cập nhật tọa độ và `recorded_at` vô điều kiện; frontend cũng thay vị trí vô điều kiện.

Kafka giữ thứ tự message theo partition, không tự sắp xếp theo thời điểm đo GPS. Hậu quả: latest location trong DB và bản đồ lùi về vị trí cũ, kể cả sau khi refresh.

Cần quy tắc latest theo thời gian/sequence và bảo vệ ở DB, không chỉ frontend; kiểm tra thêm replay và duplicate.

### A05 — P2: reconnect WebSocket không lấy lại GPS bị bỏ lỡ

Vị trí: `admin-service/frontend/src/pages/TrackingMap.tsx:101`, dòng 112 và 124.

Snapshot chỉ tải khi mount hoặc bấm làm mới. Khi reconnect, `onopen` chỉ đổi trạng thái connected. Trong khi đó consumer đã lưu DB và commit những event xảy ra lúc trình duyệt offline.

Trigger: Admin mất mạng trong lúc shipper di chuyển, rồi kết nối lại sau khi shipper dừng gửi GPS. Bản đồ giữ vị trí cũ đến khi có event tiếp theo hoặc refresh thủ công.

Cần catch-up bằng snapshot/replay khi reconnect, kèm bảo vệ ordering để snapshot cũ không ghi đè event mới.

### A06 — P2: Kafka chưa có volume cho log trong Compose

Vị trí: `admin-service/docker-compose.yml:25`.

Log được đặt ở `/tmp/kraft-combined-logs`, nhưng Compose không gắn volume vào thư mục này. Nếu xóa/recreate container mà không có cấu hình storage bên ngoài, topic data và group offsets không được bảo toàn.

Trigger: API đã trả 202 sau publish, consumer chưa ghi DB, rồi broker container bị recreate. Event đã được chấp nhận có thể mất. Các vị trí đã lưu DB là một trường hợp khác, không có nghĩa backlog cũng được bảo vệ.

Cần persistent storage và kiểm tra thực tế quy trình recreate/recovery. Single broker/replication factor 1 vẫn không cung cấp HA dù đã có volume.

### A07 — P2: thu hồi quyền Admin chưa đóng socket GPS đang mở

Vị trí: `admin-service/backend/internal/handlers/tracking.go:126`; `admin-service/backend/internal/tracking/tracking.go:109` đến 150.

Handshake kiểm tra tài khoản/quyền, nhưng Hub chỉ lưu connection, không lưu identity, expiry hoặc cơ chế revoke. Trigger: Admin A mở tracking; Admin B disable A hoặc gỡ role Admin. Các REST request mới của A bị chặn nhưng socket cũ vẫn nhận GPS cho đến khi tự ngắt hoặc server restart.

Cần quy định và kiểm tra vòng đời quyền của connection. Thiếu test revoke/disable sau handshake.

### A08 — P2: xóa Shipper có thể xóa cả tài khoản Admin có nhiều role

Vị trí: `admin-service/backend/internal/handlers/handlers.go:608` và 625.

Trigger: gán cả Admin và Shipper cho một tài khoản qua API quản lý user, tài khoản chưa có lịch sử operational; gọi `DELETE /api/v1/admin/shippers/:id` với **shipper ID**. Nhánh chưa có history clear toàn bộ role rồi hard-delete user, trong khi nhánh có history lại chủ động bảo toàn Admin.

Các endpoint Shipper update/status cũng chưa có guard chống tự khóa tương ứng với `/admin/users`. Có thể xóa/khóa chính Admin đang đăng nhập qua đường Shipper, kể cả Admin cuối cùng.

Cần thống nhất semantics xóa role Shipper và xóa tài khoản, áp dụng guard cho mọi đường ghi cùng tài khoản. Chưa có test mixed-role/self-delete tương ứng.

### A09 — P1 có điều kiện: Admin AutoMigrate không tương thích schema warehouse dùng chung

Vị trí: `admin-service/backend/internal/database/database.go:76`; `admin-service/backend/internal/models/models.go:97`, 120 và 155; `migrations/000004_customer_integration.up.sql:6`.

Admin AutoMigrate cả order/warehouse/shipment/payment. Model Admin có `shipments.order_id NOT NULL`, nhưng migration Customer parcel cho phép NULL. Admin dùng `orders.customer_id`, trong khi warehouse dùng `custom_id` và yêu cầu `warehouse_id`; history có `changed_at` khác `change_at`.

Nếu cùng trỏ vào schema `dc_post`, AutoMigrate có thể lỗi khi đổi cột trên dữ liệu sẵn có hoặc áp constraint khiến tiếp nhận parcel thất bại. GORM còn chưa tắt tạo FK từ associations, khác contract warehouse cấm FK/CHECK.

Đã đối chiếu mã thư viện đúng phiên bản đang dùng: GORM 1.25.12 phát hiện nullable khác model, PostgreSQL driver 1.5.9 thực thi `ALTER COLUMN ... SET NOT NULL`. Do đó xung đột `order_id` có cơ sở từ đường DDL thực tế; chưa chạy DDL này lên DB người dùng.

Điều kiện quan trọng: Admin mặc định dùng `shipment_admin`; cấu hình local đọc trong audit cũng không trỏ DB tên `dc_post`. Vì vậy đây là blocker khi hợp nhất DB/schema, không phải khẳng định database hiện tại đã bị phá. Chưa truy cập được DB sống để xác nhận schema thực tế.

Cần một chủ sở hữu migration cho từng bảng/schema và model tương thích trước khi dùng DB chung. Không bật AutoMigrate cả hai bộ model vào cùng schema để thử.

### A10 — P2: thiếu index cho nhiều truy vấn bảng chi tiết trên PostgreSQL

Vị trí: `migrations/000002_init_order_shipment_schema.up.sql:90`; các query trong `internal/repository/postgres/order_repository.go:128`, 146; `payment_repository.go:36`, 73; `shipment_repository.go:48`, 215.

Migrations chưa tạo index phù hợp cho các lookup `order_items(order_id)`, `order_status_history(order_id)`, `payments(order_id)`, `refunds(payment_id)`, `shipments(order_id)` và `shipment_items(shipment_id)`.

Khi các bảng tăng, query theo đơn có thể phải scan nhiều dữ liệu, kể cả lookup nằm trong transaction tạo shipment/hủy order. Điều này làm tăng thời gian giữ transaction/lock và áp lực pool. PRIMARY KEY của bản ghi chi tiết không thay thế index theo ID cha.

Cần EXPLAIN trên lượng dữ liệu đại diện trước khi chọn index cụ thể, cân nhắc các cột ORDER BY. Chưa có số đo live để định lượng mức giảm hiệu năng.

### A11 — P3: một index PostgreSQL trùng hoàn toàn

Vị trí: `migrations/000004_customer_integration.up.sql:56` và 59.

UNIQUE `(operation_type, tracking_code, idempotency_key)` đã tạo B-tree; `idx_shipment_idemp_lookup` lặp lại đúng các cột và thứ tự. Index phụ không thêm lợi ích lookup nhưng tăng storage và chi phí ghi. Đây là phần dư có bằng chứng; xử lý bằng migration tiến tới phù hợp thay vì sửa lịch sử migration đã áp dụng.

## Các trường hợp quá tải/chịu lỗi còn thiếu kiểm chứng

| Tình huống | Code hiện tại | Kết luận audit |
| --- | --- | --- |
| Kafka/broker mất kết nối lúc publish | Producer đồng bộ, request có timeout 6 giây | Có giới hạn chờ; chưa thử outage, timeout sau broker đã nhận, hoặc chiến lược gửi lại của client |
| Database consumer lỗi tạm thời | Retry sau 2 giây, chưa commit trước khi lưu thành công | Giảm nguy cơ mất event khi DB lỗi; chưa có test recovery/lag |
| Một event lỗi DB vĩnh viễn | Retry vô hạn, không phân loại/quarantine, consumer loop đơn | Có thể chặn các GPS phía sau; cần chính sách lỗi rõ ràng, không đưa mọi lỗi DB tạm thời vào DLQ |
| Nhiều client WebSocket chậm | Broadcast đồng bộ, mutex chung | Có điểm nghẽn A03, chưa cô lập client chậm |
| GPS trùng/đến muộn/replay | Upsert theo shipper nhưng không bảo vệ event time | Chưa an toàn cho latest-location, xem A04 |
| Browser offline rồi reconnect | Kết nối lại nhưng chưa catch-up | Có thể mất cập nhật trên UI, xem A05 |
| Broker bị recreate | Không volume log theo Compose | Chưa bền dữ liệu, xem A06 |
| Chạy nhiều instance backend cùng consumer group | Kafka chia event giữa consumer; Hub chỉ ở memory từng instance | Socket ở instance khác có thể không nhận event; cần thiết kế fan-out trước khi scale ngang |
| Tăng số lượng shipper hoặc partition | Compose mặc định một partition; một loop consume | Chưa có throughput/lag/latency budget và thử nghiệm scaling |
| Tắt server khi đang xử lý | Consumer dùng context.Background; CloseProducer chưa được gọi trong main | Chưa có graceful drain/shutdown có kiểm chứng |
| Gọi API danh sách với limit rất lớn | `internal/usecase/product_usecase.go:140` chỉ có default/kiểm tra số dương, không có trần limit | Thiếu giới hạn quy mô response; cần kiểm tra admission control và pool khi tải đồng thời |

Không thấy bộ test Kafka riêng cho các tình huống trên. `go test ./...` tại Admin ghi rõ package `internal/tracking` không có test. Cũng chưa thấy bằng chứng capacity từ k6/JMeter/benchmark hoặc metrics consumer lag, retry, queue, slow clients đủ để đưa ra con số tải an toàn.

## Database và code: điều không nên kết luận là dư

- Không có FK/CHECK trong migration warehouse là yêu cầu dự án; không báo thiếu chúng như một bug. Referential integrity cần được kiểm tra trong Go.
- `orders.warehouse_id NOT NULL`, `shipments.delivered_at TIMESTAMPTZ NULL`, `order_status_history.change_at` có trong migration warehouse theo contract. Điều này chưa chứng minh DB đang chạy đã áp dụng đúng tất cả migration.
- Các bảng cùng tên trong MySQL Customer và PostgreSQL warehouse/Admin không tự động là bảng dư. Cần phân biệt dữ liệu khách khai báo, snapshot tiếp nhận và nguồn trạng thái vận hành.
- Parcel snapshot/JSON items dùng để tiếp nhận và đối soát khác với sản phẩm tồn kho. Không xóa chỉ vì chúng cũng chứa tên hàng/số lượng.
- `RefundRepository.claimPending` và entity refund hiện là scaffold cho task chưa triển khai; chưa đủ căn cứ xóa như dead code. Luồng tự tạo/đối soát refund còn pending theo `Customer-service/docs/customer-api.md:119`; API đọc refund không đồng nghĩa đã hoàn tiền tự động.
- `CloseProducer` có định nghĩa nhưng chưa được gọi: nên kiểm tra sử dụng trong shutdown, không mặc định xóa.
- Chưa có bằng chứng API production nào hoàn toàn unreachable hoặc dư để xóa. Bộ adapter `/dev/...` là phần cần thay thế/nối contract khi tích hợp, không xóa cơ học trước khi có adapter chạy được.

Các cơ chế tốt đã có: khóa tồn kho theo thứ tự product ID, transaction cho stock/order, advisory lock cho idempotency parcel; Customer có claim/lease và khóa payment/shipment; Kafka dùng key theo user, persist DB trước commit; GPS frontend giới hạn request đồng thời và giảm tần suất gửi; WebSocket dùng ticket ngắn hạn một lần.

## Kiểm tra đã chạy trong lượt audit

| Lệnh / phạm vi | Kết quả mới |
| --- | --- |
| `go test ./...` tại manager-product-and-warehouse | PASS |
| `go test ./...` tại admin-service/backend | PASS; tracking/middleware/database không có test riêng |
| `mvn.cmd -q -f Customer-service/server/pom.xml -DskipTests package` | PASS |
| `mvn.cmd -q -f Customer-service/server/pom.xml -DskipTests install` | PASS; dùng artifact source hiện tại để chạy module test |
| `mvn.cmd -q -f Customer-service/test/backend/pom.xml test` | PASS: 133 tests, 0 failures/errors/skipped |
| `npm.cmd run build` tại Customer-service/client | PASS |
| `npm.cmd run build` tại admin-service/frontend | PASS; cảnh báo chunk lớn khoảng 1.36 MB trước gzip |
| `npm.cmd test` tại manager-product-and-warehouse/frontend | PASS: 49 tests, 9 files |
| `npm.cmd run build` tại manager-product-and-warehouse/frontend | PASS |

Môi trường ban đầu không có Go trên PATH; audit dùng Go 1.25.5 portable tải từ go.dev, đối chiếu SHA256 và giải nén trong thư mục tạm. Dependency frontend được cài theo package-lock; lỗi leaflet ban đầu chỉ do node_modules thiếu, không được tính là lỗi source. Một số bước build/test phải chạy ngoài sandbox vì esbuild bị chặn spawn; các lần chạy lại đều thành công.

Không chạy Maven profile integration (`*IT`), migration/AutoMigrate vào DB thật, Kafka fault test, browser E2E hoặc load test. Các test repository Go hiện dùng fake transaction/querier, nên PASS không chứng minh đã kiểm tra PostgreSQL sống.

## Thứ tự ưu tiên đề nghị

1. Nối đúng contract Customer ↔ warehouse và chốt ranh giới schema/migration trước khi ghép hệ thống chạy chung.
2. Sửa các lỗi luồng/quyền A02, A07, A08; thêm regression test theo trigger đã nêu.
3. Cô lập WebSocket chậm, bảo vệ latest GPS, catch-up reconnect và persistent Kafka storage.
4. Kiểm tra retry/quarantine, fan-out nhiều instance, shutdown và giới hạn request/response; bổ sung index dựa trên EXPLAIN.
5. Trên môi trường tách biệt, chạy load/fault test với tiêu chí định lượng: tải GPS mục tiêu, số socket, lag tối đa, p95/p99, thời gian recovery, memory và số event được chấp nhận nhưng không tồn tại sau recovery.

Chỉ sau bước kiểm thử định lượng mới có cơ sở công bố mức tải được hỗ trợ; không có test hữu hạn nào chứng minh mọi tình huống quá tải đều được xử lý.
