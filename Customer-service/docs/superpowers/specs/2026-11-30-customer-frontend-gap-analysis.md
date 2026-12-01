# Đối chiếu Frontend Customer: v0, đặc tả và Backend

Ngày phân tích: 30/11/2026; cập nhật ngày 01/12/2026. Trạng thái: **đã duyệt triển khai; nội dung phân tích bên dưới lưu lại thời điểm trước coding**, kết quả mới xem checkpoint.


> **Post-implementation update (2026-12-01):** The analysis below is the pre-implementation snapshot. The owner has approved implementation. Customer quote, local dashboard and refund read APIs plus Frontend source now exist. Warehouse/public tracking/Shipping aggregates and automatic refund execution remain pending. Live HTTP/browser acceptance is not complete. See [execution checkpoint](../../verification/2026-12-01-customer-frontend-checkpoint.md).

## 1. Cơ sở và giới hạn xác minh

- Đặc tả: `PROJECT_SPEC.md`, đặc biệt mục 3–11, 13–19, 22–23.
- Backend: source hiện tại trong `customer-service/`, gồm cả thay đổi chưa commit. HEAD tại thời điểm đọc là `e09453e`; không dùng riêng HEAD làm đại diện cho working tree.
- Kiểm tra các package auth, user, shipment, payment, refund, security, common, config, integration; controller/DTO được đối chiếu với service, repository, entity, migration và cấu hình liên quan. Backend có 128 file Java, gồm một lớp ứng dụng ở root package.
- UI: kiểm kê toàn bộ 79 file trong `ui-reference/`; đọc các trang, component nghiệp vụ, dữ liệu preview, primitive UI, stylesheet, cấu hình và tham chiếu asset. Lockfile và tệp sinh tự động chỉ được kiểm kê; không dùng chúng làm thiết kế nghiệp vụ.
- Frontend chính thức hiện tại: `customer-web/` đã có Vite, TypeScript strict, Tailwind và dependency stack yêu cầu, nhưng `App.tsx` chỉ là trang thông báo đang xây dựng.
- Đã thử đọc OpenAPI cục bộ: `localhost:8080/v3/api-docs` timeout; `localhost:18080/v3/api-docs` không kết nối được. `.env.example` chỉ định port 18080. Danh sách API dưới đây được xác nhận bằng source, **chưa xác minh response HTTP của tiến trình đang chạy**.
- Không chạy migration, khởi động service, thay đổi database, cài dependency hoặc kiểm thử giao dịch trong phiên phân tích. Không đọc/in secret từ `.env`.
- Không sửa Backend, Frontend hay `ui-reference/` trong giai đoạn này. Chỉ tạo tài liệu phân tích/kế hoạch; không commit các thay đổi có sẵn của người dùng.

## 2. Kết luận

Thiết kế v0 phù hợp phần lớn phạm vi Customer và có thể giữ lại hình thức. Tuy nhiên đây là prototype Next.js với dữ liệu và thao tác mô phỏng, chưa phải ứng dụng tích hợp.

Backend có xác thực, hồ sơ, tạo/list/detail/hủy vận đơn, khởi tạo VNPay, lịch sử và kết quả thanh toán. Chưa có API Customer báo phí, danh sách bưu cục, public tracking, dashboard hoặc lịch sử hoàn tiền. Luồng hoàn tiền tự động cũng chưa được triển khai: hiện chỉ có entity, enum, repository và schema.

Vì vậy không thể hoàn thành đầy đủ các kịch bản nghiệp vụ chỉ bằng việc chuyển UI sang Vite. Luồng tạo đơn bị chặn ở bước nhận báo phí ngay cả với HOME_PICKUP; DROP_OFF còn thiếu API danh sách bưu cục. Không được dùng POST tạo đơn như API thử phí bằng cách cố tình gây `FEE_CHANGED`.

## 3. API thực sự có trong source

Tiền tố dưới đây là đường dẫn Backend, không phải route trình duyệt. Response là DTO trực tiếp, không có envelope `{ data, success }` chung.

| Method | Đường dẫn | Request/response chính | Quyền, lưu ý |
|---|---|---|---|
| GET | `/api/v1/auth/csrf` | `{ token }` | Public; tạo CSRF cookie |
| POST | `/api/v1/auth/register` | `RegisterRequest` → `CustomerAccount`, HTTP 201 | Origin + CSRF; không tự đăng nhập |
| POST | `/api/v1/auth/login` | `{ email, password }` → `AuthSession` | Origin + CSRF; đặt refresh cookie |
| POST | `/api/v1/auth/refresh` | Refresh cookie → `AuthSession` | Origin + CSRF; xoay refresh token |
| POST | `/api/v1/auth/logout` | Không body → HTTP 204 | Bearer CUSTOMER + Origin + CSRF |
| GET | `/api/v1/customer/profile` | `CustomerProfile` | Bearer CUSTOMER |
| PUT | `/api/v1/customer/profile` | `{ fullName, phone, address }` → `CustomerProfile` | Không có trường cập nhật email |
| POST | `/api/v1/customer/change-password` | `{ currentPassword, newPassword }` → HTTP 204 | Thu hồi phiên và xóa refresh cookie |
| POST | `/api/v1/customer/shipments` | `CreateShipmentRequest` → `ShipmentCreated`, HTTP 201 | Bearer + `Idempotency-Key` |
| GET | `/api/v1/customer/shipments` | Query → `ShipmentListResponse` | Ownership trước phân trang |
| GET | `/api/v1/customer/shipments/{id}` | `ShipmentDetailResponse` | ID số; 404 cả khi không thuộc sở hữu |
| POST | `/api/v1/customer/shipments/{id}/cancellations` | `{ reason }` → `CancellationResponse` | Bearer + `Idempotency-Key`; reason bắt buộc |
| POST | `/api/v1/customer/shipments/{id}/payments/vnpay` | Không nhận amount → `{ paymentId, paymentUrl, expiresAt }` | Backend quyết định điều kiện tạo/tái sử dụng attempt |
| GET | `/api/v1/customer/payments` | Query → `PaymentListResponse` | Chỉ giao dịch của tài khoản hiện tại |
| GET | `/api/v1/customer/payments/{id}` | `PaymentSummary` | Đọc kết quả lưu trong DB; không tự truy vấn VNPay |
| GET | `/api/v1/payments/vnpay/return` | HTTP 302 | Chỉ điều hướng về `/dashboard/payments/result`, không có query định danh |
| GET | `/api/v1/payments/vnpay/ipn` | `{ RspCode, Message }` | Callback provider có chữ ký; Frontend không gọi |
| POST | `/api/v1/internal/shipments` | `CounterShipmentRequest` → `ShipmentCreated` | API key + `COUNTER_SHIPMENT_CREATE`; không dùng từ browser |
| POST | `/api/v1/internal/shipments/{id}/cash-confirmations` | Biên nhận + amount → `CashConfirmationResponse` | API key + `CASH_PAYMENT_CONFIRM`; không dùng từ browser |
| GET | `/api/v1/public/health` | Health | Không phải API tra cứu |

Nguồn: các controller trong `auth/controller`, `user/controller`, `shipment/controller`, `payment/controller` và `common/web/HealthController.java`.

### 3.1. DTO và phân trang cần giữ đúng

- `AuthSession`: `accessToken`, `expiresAt`, `account`. `refreshToken` và `refreshExpiresAt` bị `@JsonIgnore`, không có trong JSON. `CustomerAccount`: `id`, `fullName`, `email`, `phone`, `roles`.
- `CustomerProfile`: `id`, `fullName`, `email`, `phone`, `address`, `createdAt`; address có thể null.
- `CreateShipmentRequest`: `sender{name,phone,address}`, `recipient{name,phone,address}`, `parcel{weightKg,lengthCm,widthCm,heightCm}`, `items[{name,category,quantity,declaredValue,note}]`, `pickupMethod`, `dropOffWarehouseId`, `paymentMethod`, `confirmedFee`, `note`.
- Không gửi `customerId`, `createdBy`, `creationChannel`, mã vận đơn, trạng thái thanh toán/vận chuyển từ form Customer. Backend tự xác định ONLINE và người thực hiện.
- `ShipmentCreated`: `shipmentId`, `trackingCode`, `shippingFee`, `paymentMethod`, `syncStatus`.
- `ShipmentListResponse`: `items`, `page`, `size`, `totalElements`, `totalPages`, `capabilities`. Summary có `shipmentId`, `trackingCode`, `recipientName`, `recipientPhone`, `shippingFee`, `paymentMethod`, `pickupMethod`, `syncStatus`, `cancellationStatus`, `createdAt`; **không có paymentStatus hoặc shippingStatus**.
- List query hỗ trợ `page`, `size`, `q`, `paymentMethod`, `syncStatus`, `createdFrom` inclusive, `createdBefore` exclusive. `q` tìm code/tên/số điện thoại người nhận, tối đa 500 ký tự. `sort` có mặt trong controller nhưng bất kỳ giá trị nào cũng bị từ chối. Thứ tự cố định `createdAt DESC, id DESC`.
- `capabilities` hiện là `paymentMethodFilter=true`, `paymentStatusFilter=false`, `shippingStatusFilter=false`. Gửi paymentStatus/shippingStatus trả `FILTER_UNAVAILABLE`. Không có pickupMethod filter.
- `ShipmentDetailResponse`: `{ shipment, tracking }`; snapshot chứa thông tin gốc, items, parcel, phí, phương thức, ID bưu cục, sync và thông tin hủy. Không chứa payment summary, refund, tên bưu cục, deliveryResult, failureReason giao hàng, ETA hoặc canCancel/canPay.
- `tracking`: `availability` = `NOT_READY | AVAILABLE | UNAVAILABLE`, `sourceStatus`, `updatedAt`, `events[{sourceStatus,occurredAt,area}]`, `errorCode`. Chỉ gọi Shipping khi sync=SYNCED. Không có mô tả sự kiện phong phú như UI mẫu.
- `PaymentSummary`: `paymentId`, `shipmentId`, `trackingCode`, `amount`, `paymentMethod`, `paymentStatus`, `transactionRef`, `createdAt`, `updatedAt`, `paidAt`, `expiresAt`. Không có providerTransactionId/responseCode/failureReason cho browser.
- Payment list query hỗ trợ `page`, `size`, `shipmentId`, `paymentMethod`, `paymentStatus`. Không hỗ trợ tìm theo chuỗi transactionRef/code, ngày hoặc sort tùy chọn. Thứ tự cố định `createdAt DESC, paymentId DESC`.
- Cả hai list dùng page bắt đầu từ 0; size 1–100, page tối đa 1.000.000; UI có thể hiển thị page bắt đầu từ 1. Không lọc/sort riêng trang vừa tải rồi hiển thị như toàn bộ kết quả.

### 3.2. Enum thực tế

| Trục dữ liệu | Giá trị Backend | Quy tắc trình bày |
|---|---|---|
| paymentMethod | CASH, VNPAY | Tiền mặt, VNPay Sandbox |
| pickupMethod | HOME_PICKUP, DROP_OFF | Lấy tận nơi, gửi tại bưu cục |
| creationChannel | ONLINE, COUNTER | Chỉ đọc kênh tạo; không tạo màn nhân viên |
| syncStatus | WAITING_PAYMENT, PENDING, PROCESSING, SYNCED, UNKNOWN, BLOCKED, CANCELLED | Tiến trình đồng bộ của Customer, không phải trạng thái vận chuyển |
| cancellationStatus | NONE, REQUESTED, UNKNOWN, CONFIRMED, REJECTED | Kết quả/yêu cầu hủy riêng; chỉ CONFIRMED là đã hủy |
| paymentStatus | PENDING, UNKNOWN, PAID, FAILED, EXPIRED | Không gộp UNKNOWN thành thất bại hoặc tự hết hạn theo đồng hồ browser |
| refundStatus | PENDING, PROCESSING, SUCCESS, FAILED | Mới có enum/entity; chưa có API hay luồng xử lý |
| tracking.sourceStatus | Chuỗi từ Shipping | Không cố định thành 5 trạng thái của fixture; mã lạ hiển thị trung tính |

## 4. Authentication và Security

Nguồn chính: `SecurityConfiguration`, `AuthRequestGuardFilter`, `CustomerJwtFilter`, `InternalApiKeyFilter`, `AuthService`, `ProfileService`, `User`.

- JWT 24 giờ trong bộ nhớ Frontend; refresh token 7 ngày bằng cookie HttpOnly, SameSite=Lax, path `/api/v1/auth`, Secure theo cấu hình. Không lưu access token trong localStorage/sessionStorage.
- Cookie CSRF `XSRF-TOKEN` cũng có path `/api/v1/auth`. JavaScript chạy ở `/dashboard` không thể mặc định đọc cookie này. Lấy token từ body GET `/auth/csrf`, lưu trong bộ nhớ và gửi `X-XSRF-TOKEN` cho POST auth, với Axios `withCredentials: true`.
- POST auth cần Origin hợp lệ; browser cung cấp Origin, không cố gán header Origin bằng JavaScript. CORS cho phép Authorization, Content-Type, X-XSRF-TOKEN, Idempotency-Key; expose X-Correlation-ID và Retry-After.
- Bootstrap session có trạng thái đang xác minh; GET csrf rồi refresh một lần, gom các yêu cầu refresh đồng thời. Không để StrictMode tạo hai refresh song song với cùng refresh token đã xoay.
- Một tài khoản chỉ một phiên. Đăng nhập mới, logout và đổi mật khẩu ảnh hưởng hiệu lực access token cũ; route guard không thay thế ownership trên Backend.
- Refresh thành công mới tiếp tục request; 401 cuối cùng xóa phiên/cache riêng tư và về login. Không refresh lặp cho lỗi đăng nhập sai, 403, 404 hoặc lỗi mạng. POST nghiệp vụ không tự retry vì timeout; nếu retry sau 401 phải giữ nguyên body/key và tối đa một lần.
- Auth writes trừ logout và đường dẫn tracking public được guard rate limit 20 request/phút/IP theo implementation hiện tại. Tôn trọng 429/Retry-After; security matcher cho tracking chưa chứng minh đã có controller tracking.
- Sau đổi mật khẩu HTTP 204: xóa phiên và cache, chuyển login, thông báo đăng nhập lại. Không tiếp tục giữ người dùng trong dashboard như prototype.
- Không đưa API key nội bộ, JWT secret hoặc VNPay Hash Secret vào biến VITE hay browser. Chỉ gọi Customer Backend từ Frontend.

## 5. Ma trận khác biệt UI / đặc tả / Backend

| Khu vực | UI tham khảo | Đặc tả và Backend thực tế | Đề xuất trước triển khai |
|---|---|---|---|
| Trang chủ | Hero, dịch vụ, hướng dẫn, ảnh và form tracking; có code mẫu, rating 4.9/5, số liệu quảng bá | Nội dung giới thiệu tĩnh được phép; kết quả vận đơn phải thật | Giữ layout/ảnh; bỏ code/kết quả mẫu. Rating, hotline, email hỗ trợ cần nội dung xác nhận, không coi là dữ liệu thật |
| CTA gửi hàng | Một số nút dẫn register | Guest gửi hàng phải đến login | Giữ nút, đổi đích `/login?returnTo=...`; tài khoản đã login đến create |
| Đăng nhập | “Email hoặc số điện thoại”, remember, quên mật khẩu | Login chỉ `{email,password}`; không có remember/reset API | Đổi nhãn email; bỏ/khóa remember và reset có giải thích ngắn; không thêm nghiệp vụ reset |
| Đăng ký | Chỉ thông báo preview | API thật tạo CUSTOMER, không có session | RHF/Zod, gửi DTO; thành công chuyển login; confirm/terms chỉ thuộc UI |
| Hồ sơ | Sửa email, address bắt buộc, tên tối thiểu 2 | PUT chỉ fullName/phone/address; tên NotBlank, address nullable | Email read-only; address optional; validation theo DTO; không thêm đổi email |
| Đổi mật khẩu | Giả lập delay rồi unavailable, meter gợi ý | API thật, thu hồi phiên | Giữ form/meter; policy 8–72 ký tự và ≤72 byte UTF-8; thành công yêu cầu login lại |
| Sidebar/header | Tài khoản Minh Anh, avatar MA; chưa có đăng xuất thật | Đặc tả bắt buộc logout | Dữ liệu từ account/profile; thêm action logout theo style hiện tại |
| Tạo đơn | Wizard 4 bước, summary cạnh phải, prefill giả, bưu cục q1/q3, phí 32.000, code tự sinh | DTO lồng nhau, enum uppercase, warehouse ID INT dương; phí được xác nhận Backend | Giữ wizard; dùng profile; mapper form→DTO; không gửi warehouse ID chuỗi fixture |
| Nhận phí | `requestShippingFeePreview`, lỗi ngẫu nhiên | PricingClient có HTTP adapter nhưng chưa có endpoint Customer báo phí | Chặn bước xác nhận cho đến khi có API thật; không tính phí, không quote bằng POST tạo đơn |
| DROP_OFF | Chọn danh sách bưu cục fixture | WarehouseClient có list nội bộ, chưa có endpoint Customer | Giữ vị trí selector; chưa cho chọn/gửi ID giả; chờ API được Backend công bố |
| Danh sách vận đơn | Filter trạng thái, thanh toán, pickup, sort, phân trang trong mảng | Chỉ subset query và summary ở mục 3.1 | Chỉ bật filter được hỗ trợ; giữ vị trí cột thiếu dữ liệu với “Chưa có dữ liệu”; không N+1 lấy tracking/payment mỗi hàng |
| Chi tiết vận đơn | `/shipments/{trackingCode}`, fallback sang đơn mẫu | GET detail cần shipmentId số | URL dùng shipmentId, code chỉ là nhãn/copy/tracking; ID sai/không sở hữu hiện 404 thật |
| Chi tiết thanh toán trong đơn | Dữ liệu gộp sẵn trong fixture | Detail không có payment; có payment list lọc shipmentId | Tải lịch sử của đúng shipment theo API riêng; không lấy attempt mới nhất làm đại diện nếu còn PAID/UNKNOWN ở trang khác |
| Bưu cục trong chi tiết | Tên/địa chỉ bưu cục mẫu | Snapshot chỉ có dropOffWarehouseId | Hiện ID nếu cần; tên/địa chỉ chỉ khi API cung cấp, không đoán |
| Timeline và kết quả giao | Mô tả/ETA/kết quả/failureReason dựng sẵn | Tracking chỉ sourceStatus, thời gian, area; chưa có field kết quả độc lập | Render đúng dữ liệu; không sinh sự kiện “Đã tạo” vào timeline Shipping; phần chưa có dữ liệu hiện thông báo |
| Hủy đơn | `cancellable` fixture; lý do tùy chọn; thông báo thành công local | POST reason bắt buộc 1–500; trạng thái REQUESTED/UNKNOWN/CONFIRMED/REJECTED | Modal bắt buộc reason; request key bền trong lần thao tác; đọc kết quả Backend; không tự suy điều kiện vận chuyển |
| VNPay result | `/dashboard/payment-result`, chọn trạng thái xem trước | Backend chỉ redirect `/dashboard/payments/result`, bỏ toàn bộ query | Route chuẩn theo Backend, alias route cũ; bỏ state picker; lấy kết quả từ paymentId thật |
| Tương quan VNPay return | Fixture luôn biết giao dịch | Return không gửi paymentId/transactionRef | Trước redirect lưu context tối thiểu accountId/paymentId/shipmentId trong sessionStorage; không lưu token/PII/paymentUrl. Thiếu context dẫn lịch sử để chọn, không tự chọn giao dịch gần nhất |
| Thanh toán lại | Boolean fixture `canRetry` | Backend kiểm tra CASH/VNPAY, hủy, sync, PAID, PENDING/UNKNOWN và đối soát | Chỉ hiển thị hành động phù hợp dữ liệu đã biết; Backend quyết định cuối; xử lý PAYMENT_*; không tự quyết toán |
| Lịch sử thanh toán | Search code/ref, ngày, sort, thẻ tổng và provider ref/failureInfo | API không có q/ngày/sort tùy ý, summary không có provider ref/failureInfo | Bật method/status/phân trang; detail qua paymentId; khóa phần thiếu, không lọc page như toàn bộ dữ liệu |
| Dashboard | 6 cards, area/donut, range, recent route/status, toàn bộ fixture | Chưa có dashboard API; dữ liệu Customer có thể tổng hợp cục bộ | Bổ sung aggregate Customer; phần trạng thái giao hàng/delivered series chờ merge Shipping |
| Tổng phí đã thanh toán | Có trong trang payments, thiếu ở dashboard v0 | Đặc tả yêu cầu dashboard; Backend chưa có aggregate | Bổ sung card đồng bộ style khi có API; không cộng một page để báo tổng toàn tài khoản |
| Hoàn tiền | History/detail/timeline fixture và lời hứa tự động | Chỉ entity/repository; chưa có refund service/controller/provider refund implementation | Bổ sung API đọc history/detail và Frontend; tách riêng việc thực hiện tự hoàn, không hứa đã hoàn khi chưa có chứng cứ |

## 6. Các phụ thuộc cần quyết định

Đây là danh sách năng lực Backend còn thiếu theo đặc tả, **không phải API Contract mới**. Không đặt path/request/response giả cho chúng trong Frontend.

| Mã | Năng lực thiếu | Ảnh hưởng | Xử lý đề xuất |
|---|---|---|---|
| G01 | Customer API báo phí | Chặn hoàn tất tạo mọi vận đơn | Đề xuất facade Customer tái sử dụng PricingClient; còn chờ duyệt phương án và contract Pricing thật |
| G02 | Customer API bưu cục hợp lệ | Chặn DROP_OFF | Người dùng xác nhận dữ liệu có ở service khác; pending merge/contract, không xây nghiệp vụ Warehouse |
| G03 | Public tracking với allowlist dữ liệu | Chặn tra cứu Guest, scenario 3/9 | Người dùng xác nhận đã có ở service khác; pending merge/tích hợp, không tái sử dụng private detail cho Guest |
| G04 | Dashboard aggregate/time series và trạng thái hàng loạt | Chặn Recharts và nhiều metric, route/status recent | Bổ sung aggregate cục bộ Customer; chỉ phần phụ thuộc Shipping pending merge, không tải toàn bộ đơn/N+1 |
| G05 | API đọc refund và luồng thực hiện refund | History khác với thực hiện hoàn tiền; scenario 4/8 chưa đủ | Bổ sung history/detail theo ownership; tự hoàn vẫn là luồng Backend chưa triển khai, cần provider/reconciliation riêng |
| G06 | Status/payment summary trong shipment list, filters tương ứng | Thiếu cột/filter UI đã duyệt | Trước mắt chưa bật phần thiếu; nếu cần parity đầy đủ, Backend bổ sung vì đặc tả, không vì fixture |
| G07 | Delivery result, tên bưu cục, eligibility authoritative | Thiếu một phần shipment detail | Hiển thị thông tin có thật; đề xuất enrichment riêng khi contract bên ngoài sẵn sàng |
| G08 | Tổng phí/count tài chính; search/ngày/sort payment | Thiếu cards/filter payments | Trước mắt khóa filter và giữ card chưa có dữ liệu; nếu triển khai bổ sung phải duyệt contract Backend trước |
| G09 | Shipping/Pricing/Warehouse contract chính thức và Sandbox có thể chạy | Chưa chứng minh end-to-end dù có adapter HTTP | Adapter đang dùng `/dev/...`; xem `docs/references/integration-readiness.md`. Chưa coi là tích hợp service Go thật |
| G10 | Login bằng phone, quên mật khẩu, remember tùy chọn | UI thêm hơn API/đặc tả MVP | Thu gọn UI, không mở rộng Backend trong kế hoạch này |

Lưu ý G05: cả hủy confirmed lẫn callback PAID đến sau khi hủy hiện chưa có nơi tạo Refund. Đây là thiếu chức năng so với đặc tả, không chỉ thiếu màn lịch sử. Không tuyên bố scenario hoàn tiền đã sẵn sàng.

## 7. Phương án triển khai

1. **Khuyến nghị: triển khai theo khả năng Backend, giữ thiết kế, chặn rõ phần phụ thuộc.** Làm được nền tảng, public tĩnh, auth/profile, shipment list/detail/cancel, payment history/result trước. Chờ G01/G02/G03/G04/G05 để nghiệm thu đầy đủ. Không coi bản từng phần là hoàn thành toàn bộ đặc tả.
2. **Ưu tiên đủ nghiệp vụ trước Frontend:** chủ dự án duyệt và hoàn thiện các thiếu sót Customer Backend trước; sau đó port UI đồng bộ một lần. Đạt parity sớm khi code UI nhưng kéo dài thời gian bắt đầu Frontend.
3. **Thu hẹp bản phát hành đầu:** chỉ phát hành chức năng đã có API, ẩn menu/trang thiếu. Ít trạng thái chờ nhưng thay đổi navigation đã duyệt nhiều hơn; chỉ chọn nếu chủ dự án chấp nhận phạm vi MVP giảm.

Không chọn sao chép toàn bộ prototype rồi dùng mock làm fallback: trái yêu cầu và tạo cảm giác nghiệp vụ đã hoạt động.

## 8. Thiết kế chuyển đổi được đề xuất

- Tận dụng `customer-web/`, không scaffold lại, không ghi đè thay đổi người dùng.
- React Router cung cấp PublicLayout, CustomerLayout và layout result riêng giống v0. App bootstrap auth trước private routes; lazy loading theo feature.
- Giữ ShipFlow, Be Vietnam Pro, xanh #2563eb, navy #0f172a, cards, bảng/mobile cards, wizard và các breakpoint sẵn có. Tên workspace DC Post không tự động đổi thương hiệu đã duyệt.
- Tailwind CSS v4 + shadcn/ui. v0 dùng preset **base-nova/Base UI** và API `render`, `nativeButton`, `items`; scaffold hiện dùng new-york và dependency Radix. Đề xuất dùng Base UI cho component port để giữ DOM/data-slot và hình thức; bổ sung đúng dependency cần thiết, không trộn hai primitive cho cùng component. Đây vẫn là shadcn/ui, không phải thay stack.
- Chuẩn hóa `cn` về `@/lib/utils`; bỏ dependency tiện ích `cn` không cần thiết. Xác minh Recharts 3 và các type như `TooltipValueType` với phiên bản đã pin bằng typecheck thực tế.
- Giữ CSS Modules của thiết kế ở lần port đầu, tách token/layout chung; dùng Tailwind cho primitive/shared. Vite hỗ trợ CSS Modules. Không ép đổi toàn bộ style thành utility nếu gây thay đổi hình thức không cần thiết.
- Thay Next Link bằng React Router Link/NavLink, app page wrappers bằng route component/useParams, metadata bằng index.html và cập nhật title theo route. Không mang Next runtime, RSC, server action, Next config hoặc Vercel Analytics sang Vite.
- Chỉ copy asset được dùng (hero/login/icon); giữ original nguyên vẹn. Không copy placeholder-user hoặc mock ảnh vào dữ liệu tài khoản. Không import runtime từ `ui-reference/`.
- Axios giữ contract HTTP, TanStack Query giữ server state, RHF/Zod giữ form. Mapper chỉ đổi cấu trúc dữ liệu trình bày, không phát minh enum/field của API.
- Không import fixture vào source chính. Không thêm simulator, switch preview, fake delay, random error, fake success hoặc default record fallback. Skeleton/loading dựa vào request thật; empty chỉ sau response thành công có items rỗng.
- Format UTC theo `Asia/Ho_Chi_Minh`. Ngày lọc đổi sang UTC với đầu ngày inclusive và đầu ngày kế tiếp exclusive, không dựa múi giờ máy. Giá trị tiền chuẩn từ Backend; không tính cước. Giá trị khai báo là tổng mỗi dòng, không nhân lại quantity. Cộng giá trị khai báo dùng phép tính đơn vị nhỏ nguyên đã kiểm tra miền an toàn; không dùng cộng số thực trực tiếp cho tiền.
- ID BIGINT JSON number hiện tại phải kiểm tra safe integer trước khi dùng; không âm thầm làm tròn. Nếu vượt miền JS an toàn cần đề xuất thay đổi serialization riêng, không tự đổi DTO Backend thành string.

## 9. Quyết định đã chốt và phần còn chờ duyệt

- Đã chốt: đăng nhập chỉ nhận email; hồ sơ không sửa email; lý do hủy bắt buộc; chi tiết vận đơn dùng shipmentId.
- Đã yêu cầu đưa vào kế hoạch: dashboard từ dữ liệu Customer và lịch sử hoàn tiền. Phần dashboard phụ thuộc service khác pending đến khi merge source. Bưu cục và public tracking có ở bên khác theo xác nhận của người dùng, pending tích hợp, không xây lại nghiệp vụ đó.
- Báo phí: đã xem xét thêm ở mục 10; facade Customer là đề xuất chờ duyệt, không phải API đang tồn tại.
- Vẫn đề xuất giữ vị trí/menu/bố cục phần chờ API với trạng thái chưa khả dụng; address optional, bỏ remember/reset chưa hỗ trợ, thêm logout thật; giữ shadcn Base UI/CSS Modules và xác nhận nội dung liên hệ/rating trước phát hành.
- VNPay result: người dùng đã chốt lưu `{accountId,paymentId,shipmentId}` trong sessionStorage trước redirect; giữ xác minh account/ownership và GET trạng thái Backend như mục 11. Kế hoạch tổng thể vẫn chưa được duyệt để bắt đầu coding.
- Các bổ sung Customer Backend được mô tả thành prerequisite P1–P4 trong kế hoạch. **Chưa coding ứng dụng trước khi kế hoạch tổng thể được xác nhận.** Không sửa Backend để phù hợp fixture và không suy ra quyền mở rộng nghiệp vụ ngoài Customer.

## 10. Báo phí, dashboard và lịch sử hoàn tiền

**Báo phí:** `ShipmentCreationService` đã gọi `PricingClient.quote(FeeRequest)` với originAddress, destinationAddress, weightKg và ba kích thước; kiểm tra VND và so sánh confirmedFee. `PricingHttpAdapter` hiện gọi `/dev/pricing/quote`, đây là protocol development, chưa chứng minh contract service thật. Thiếu endpoint báo phí dành cho Customer. Đề xuất facade có xác thực, validation và mapping lỗi, tái sử dụng PricingClient; không tự tính giá, không cố tạo đơn sai phí để lấy FEE_CHANGED. Contract facade phải được triển khai/công bố ở Backend trước khi thêm client Frontend; nghiệm thu thực còn phụ thuộc Pricing.

**Dashboard:** bổ sung tổng đơn, chuỗi số đơn được tạo theo thời gian, recent và tổng phí PAID từ dữ liệu Customer. Khoảng ngày có giới hạn, đổi Asia/Ho_Chi_Minh sang UTC; thống kê theo tài khoản từ principal. Thanh toán phải tránh nhân tổng khi join items/refunds/attempts; refund trình bày riêng. Nếu hiển thị số hủy CONFIRMED cục bộ phải ghi rõ đó là kết quả hủy tại Customer. Các card chờ lấy hàng/đang giao/đã giao/thất bại, donut Shipping và delivered series pending merge; không suy diễn từ syncStatus. Giữ thiết kế sáu card, các vùng thiếu hiện chưa khả dụng thay vì số 0.

**Lịch sử hoàn tiền:** bổ sung API chỉ đọc list/detail trên bảng refunds hiện có, join payment → shipment để kiểm tra ownership, phân trang server. Không cần đợi worker tự hoàn mới viết API đọc; tuy nhiên hiện chưa có nơi tạo refund nên API thành công có thể trả danh sách rỗng thật. Frontend chỉ hiển thị field được DTO Backend công bố, không dựng timeline/số tổng từ một page. API đọc không kích hoạt hoàn tiền, không thêm nút hoàn thủ công hay retry ở Customer.

## 11. VNPay result: trang kết quả khác với thông báo thanh toán

1. Frontend xin thanh toán cho shipmentId; Backend trả paymentId, paymentUrl, expiresAt. Số tiền do Backend quyết định.
2. Frontend lưu context tối thiểu `{accountId,paymentId,shipmentId}` trong sessionStorage rồi mở paymentUrl trong cùng tab; không lưu token, PII hoặc signed URL.
3. Sau thao tác thanh toán, trình duyệt về GET `/api/v1/payments/vnpay/return`. `VnPayCallbackController` hiện chỉ redirect cố định sang `/dashboard/payments/result`, không chuyển tiếp paymentId và không cập nhật kết quả tài chính.
4. Độc lập với trình duyệt, VNPay gọi IPN đến Backend. `PaymentNotificationService` xác minh chữ ký, merchant, tham chiếu, amount và kết quả rồi mới lưu. Scheduler có thể đối soát qua query khi cần.
5. Trang result khôi phục auth, đọc context cùng tài khoản và GET `/api/v1/customer/payments/{paymentId}`. Hiển thị theo kết quả đã lưu: PAID, FAILED, EXPIRED hoặc đang xác minh PENDING/UNKNOWN. Không tin query trên URL browser.

Ví dụ minh họa: đơn 123 có paymentId 456. Khách quay lại website trước khi IPN đến thì trang kết quả hiển thị đang xác minh; sau khi Backend xác nhận PAID, lần GET tiếp theo mới báo thành công. Polling GET có giới hạn rồi chuyển sang nút làm mới; không tạo thanh toán mới để kiểm tra. Browser return không đồng nghĩa đã trả tiền và đóng browser không đồng nghĩa thất bại.

Giới hạn của context sessionStorage: mất tab/context hoặc quay về thiết bị khác thì không xác định chắc paymentId; hướng khách chọn giao dịch trong lịch sử, không tự lấy giao dịch mới nhất. Nếu cần hỗ trợ trường hợp này tốt hơn, có thể lập thay đổi Backend riêng để redirect kèm định danh đã xác thực; không dùng tham số tự khai để kết luận PAID.

## 12. Hoàn tiền tự động: source đang xử lý đến đâu?

**Hiện tại chưa có luồng tự động hoàn tiền chạy được.** Package refund chỉ có Refund, RefundStatus và RefundRepository. Schema V3 có unique payment_id/request_id, repository có claim PENDING → PROCESSING nhưng chưa có caller. Chưa có RefundService, scheduler, controller hoặc adapter gọi API refund VNPay.

- `CancellationStateService.request/finish` xác nhận hủy local/external nhưng không tạo Refund.
- `PaymentNotificationService.receive/applyQuery` lưu PAID và gọi `Shipment.enablePaidSync`; không tạo Refund khi PAID đến sau hủy.
- `Shipment.enablePaidSync` chặn đồng bộ lại khi hủy CONFIRMED. Điều này tránh gửi lại đơn đã hủy, **chưa hoàn lại tiền**. Payment vẫn PAID, cancellation vẫn CONFIRMED là hai trục độc lập.
- `docs/verification/2026-11-29-cancellation-checkpoint.md` ghi rõ Task 23 chưa tạo refund, nối ensureRefund/worker tại Task 24. Task 24 trong kế hoạch Backend ngày 24/11 là thiết kế tương lai, không phải chức năng đã triển khai.

Luồng cần hoàn thiện theo thiết kế Backend sẵn có: khi cùng thỏa VNPAY + PAID + hủy CONFIRMED, tạo đúng một refund toàn phần, bất kể PAID đến trước hay sau hủy; không hoàn CASH, chưa PAID, hủy pending/rejected. Tạo record trong transaction, gọi VNPay ngoài transaction. Worker claim PENDING → PROCESSING; chỉ SUCCESS khi có chứng cứ cuối cùng tương ứng đúng refund. Timeout/restart phải đối soát trước khi retry, không gửi lại mù. Refund FAILED không đổi payment PAID hay kết quả hủy.

Giới hạn chưa giải quyết: theo ghi chú nghiên cứu `docs/references/vnpay-sandbox.md`, provider chấp nhận yêu cầu/ResponseCode 00 chưa tự chứng minh hoàn tất; query chứng minh giao dịch gốc PAID cũng không chứng minh đã hoàn. Cần xác minh Sandbox/merchant về correlation refund/request, loại giao dịch, số tiền và trạng thái cuối. Chưa có kiểm chứng Sandbox mới trong lần rà soát này; không hứa tự hoàn hoạt động chỉ nhờ bổ sung màn lịch sử.

## 13. Ý tưởng bổ sung SePay để chuyển khoản thật — tạm gác

**Chỉ đạo mới nhất:** tạm bỏ qua cổng thanh toán mới, ưu tiên Frontend. Nội dung dưới đây chỉ lưu tham khảo, không thuộc đợt triển khai hiện tại và không cần chốt tài khoản SePay lúc này.

Người dùng muốn chuyển khoản thật và đang cân nhắc thêm SePay. Đây là mở rộng yêu cầu thanh toán so với đặc tả hiện ghi CASH/VNPAY Sandbox, cần cập nhật đặc tả và prerequisite Backend sau khi chốt, không chỉ thêm lựa chọn ở Frontend. Chưa thay thế VNPay hoặc tự coi SePay đã được phê duyệt triển khai.

Hướng khuyến nghị để thảo luận: giữ VNPay Sandbox và bổ sung chuyển khoản QR qua SePay nếu tài khoản/ngân hàng được SePay hỗ trợ. Backend tạo tham chiếu thanh toán riêng, Frontend hiển thị QR/thông tin chuyển khoản; Backend xác thực webhook và đối chiếu giao dịch nhận tiền, tài khoản nhận, nội dung tham chiếu, số tiền và chống trùng rồi mới PAID. Frontend polling GET trạng thái đã lưu, không xác nhận bằng ảnh biên lai, mở QR hoặc nút khách bấm. Chuyển khoản không nhất thiết có bước redirect/return như VNPay.

Thiết kế cần xử lý trả thiếu/thừa, sai nội dung, chuyển trùng, tiền đến sau khi attempt hết hạn hoặc sau hủy; không âm thầm ghi nhận sai hay bỏ qua tiền thật. Phải rà soát enum/DTO/validation, schema payment hiện phụ thuộc VNPay, lifecycle attempt, security webhook và semantics query trước khi triển khai; chưa đặt endpoint/payload/auth scheme SePay khi chưa đối chiếu tài liệu chính thức.

Nhận tiền qua SePay không tự chứng minh có thể tự hoàn về tài khoản người gửi. Cần xác minh riêng sản phẩm/quyền chi tiền, dữ liệu người nhận và API hoàn/chuyển tiền nếu có; không tái sử dụng worker refund VNPay một cách máy móc hoặc báo SUCCESS khi mới chuyển sang xử lý thủ công. Chưa chốt phần này thì luồng hủy đơn đã trả tiền qua SePay chưa đủ điều kiện nghiệm thu toàn bộ đặc tả.

VNPay Sandbox là môi trường kiểm thử, không nhận tiền thật, nhưng không có cơ sở kết luận nó chỉ hiện QR và không hỗ trợ kết quả: tài liệu đã lưu mô tả IPN/query/return. Hiện tượng QR không cập nhật cần kiểm tra phương thức kiểm thử, merchant và khả năng truy cập IPN; chưa chẩn đoán được chỉ từ mô tả. Muốn nhận tiền thật qua VNPay cần merchant production riêng.

Giới hạn xác minh SePay: thử tải `https://docs.sepay.vn/tich-hop-webhooks.html` không thành công. Khi quay lại hạng mục này mới cần xác minh ngân hàng, điều kiện tài khoản, phí, sản phẩm cổng thanh toán và quyền chi/hoàn tiền theo tài liệu chính thức trước khi lập contract.

Kế hoạch thực hiện: [2026-11-30-customer-frontend-implementation.md](../plans/2026-11-30-customer-frontend-implementation.md).
