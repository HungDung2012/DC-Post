# Customer API v1

Cập nhật Task 17, 29/11/2026. Base URL development: `http://localhost:18080`.
Tài liệu này mô tả API đã triển khai do Customer Backend sở hữu. Không định nghĩa
API Contract cho backend Go, Pricing, Warehouse hoặc nghiệp vụ vận chuyển.

## Endpoint hiện có

| Nhóm | Method | Path | Thành công | Xác thực |
|---|---|---|---|---|
| public | GET | `/api/v1/public/health` | 200, `{ "status": "UP" }` | Không cần token |
| auth | GET | `/api/v1/auth/csrf` | 200, `{ "token": "…" }`, cookie XSRF-TOKEN | Không cần token |
| auth | POST | `/api/v1/auth/register` | 201, CustomerAccount | Origin + CSRF |
| auth | POST | `/api/v1/auth/login` | 200, AuthSession + refresh cookie | Origin + CSRF |
| auth | POST | `/api/v1/auth/refresh` | 200, AuthSession + refresh cookie mới | Origin + CSRF + refresh cookie |
| auth | POST | `/api/v1/auth/logout` | 204, xóa refresh cookie | Origin + CSRF + Bearer |
| customer | GET | `/api/v1/customer/profile` | 200, CustomerProfile | Bearer |
| customer | PUT | `/api/v1/customer/profile` | 200, CustomerProfile | Bearer |
| customer | POST | `/api/v1/customer/change-password` | 204, thu hồi phiên | Bearer |
| customer | POST | `/api/v1/customer/shipments` | 201, ShipmentCreated | Bearer + Idempotency-Key |
| customer | GET | `/api/v1/customer/shipments` | 200, trang vận đơn | Bearer |
| customer | GET | `/api/v1/customer/shipments/{id}` | 200, snapshot + tracking | Bearer |
| customer | POST | `/api/v1/customer/shipments/{id}/payments/vnpay` | 200, VnPayPaymentResponse | Bearer |
| internal | POST | `/api/v1/internal/shipments` | 201, ShipmentCreated | X-API-Key + Idempotency-Key |

Hiện có 12 path, 14 operation. Không có API sửa/xóa vận đơn. API callback/query/refund,
hủy, tra cứu công khai, dashboard, báo phí và danh sách bưu cục cho Frontend còn
ở các task sau; chưa xuất bản các endpoint này trong OpenAPI. Quyền xác nhận CASH
đã được chuẩn bị trong security nhưng controller nghiệp vụ chưa được triển khai.

## Quy ước HTTP và bảo mật

Request body dùng `Content-Type: application/json`. Thành công trả DTO trực tiếp,
không bọc trong `{success,data}`. HTTP 204 không có body. Lỗi trả
`Content-Type: application/problem+json`. Mọi response đi qua correlation filter
có `X-Correlation-ID` do server sinh; client dùng ID này để báo lỗi, không gửi secret.

Customer gửi `Authorization: Bearer <accessToken>`. Access token có hạn 24 giờ,
giữ trong memory ở Frontend. Refresh cookie có hạn 7 ngày, HttpOnly, SameSite=Lax,
Path=/api/v1/auth, Secure theo AUTH_COOKIE_SECURE. Login mới thay thế phiên cũ;
refresh xoay token. Logout/đổi mật khẩu thu hồi cả access cũ. Không trả refresh token
trong JSON, không lưu access trong localStorage.

Trước POST auth: gọi GET csrf với credentials, giữ cookie XSRF-TOKEN và gửi token
trong header `X-XSRF-TOKEN`. Gửi `Origin` thuộc allowlist, mặc định
`http://localhost:5173`; áp dụng cả HTTP client cục bộ. CORS cho phép credential theo
allowlist, không dùng wildcard. Trình duyệt được đọc X-Correlation-ID và Retry-After.
Auth writes trừ logout giới hạn 20 request/phút/IP trực tiếp mỗi tiến trình;
không tin X-Forwarded-For. Rate limiting cho tracking áp dụng khi endpoint được triển khai.

Internal dùng `X-API-Key` riêng theo service, không dùng JWT Customer. Key trống
thì không cấp quyền; `counter` cần COUNTER_SHIPMENT_CREATE. Không đưa API key lên
Frontend. Cơ chế phối hợp với nhóm gọi API còn cần xác minh ở Task 32.

## Authentication và hồ sơ

| Thao tác | Body | Response |
|---|---|---|
| register | fullName, email, phone, password | id, fullName, email, phone, roles; chỉ CUSTOMER |
| login | email, password | accessToken, expiresAt, account |
| refresh | Không cần body; dùng cookie | accessToken, expiresAt, account |
| logout | Không cần body | Không có body |
| PUT profile | fullName, phone, address (nullable) | Hồ sơ cập nhật |
| change-password | currentPassword, newPassword | Không có body; cần đăng nhập lại |

Email đăng nhập là trường chỉ đọc ở profile. Tên tối đa 255 ký tự, địa chỉ tối đa
500 ký tự. Điện thoại 10–11 chữ số bắt đầu bằng 0, hỗ trợ chuẩn hóa +84 và dấu phân
cách thông thường. Mật khẩu đăng ký/đổi tối thiểu 8 ký tự, tối đa 72 byte UTF-8 theo
BCrypt; không trim. Chi tiết: [authentication và hồ sơ](references/customer-auth-api.md).

## Tạo và đọc vận đơn

POST online nhận sender, recipient, parcel, items, pickupMethod, dropOffWarehouseId,
paymentMethod, confirmedFee, note. Sender/recipient có name/phone/address; parcel
có weightKg/lengthCm/widthCm/heightCm; items có name/category/quantity/declaredValue/note.
Khối lượng và kích thước dương, quantity nguyên dương, declaredValue không âm;
declaredValue là giá trị cả dòng hàng, không phải COD. confirmedFee là VND nguyên
không âm; backend xác minh lại qua Pricing, không tự sinh phí.

Online dùng HOME_PICKUP hoặc DROP_OFF; DROP_OFF cần dropOffWarehouseId INT dương
được adapter xác minh. ID bưu cục/nhân viên tạm INT, chưa phải contract đã chốt với
service khác. customerId/actor/channel online lấy từ principal và luồng backend.

Idempotency-Key bắt buộc 1–128 ký tự ASCII hiển thị không khoảng trắng, phân biệt
hoa thường. Cùng scope/key/payload chuẩn hóa replay cùng đơn HTTP 201, không gọi lại
dependency. Cùng key khác payload trả 409 IDEMPOTENCY_CONFLICT. Phí mới trả 409
FEE_CHANGED và currentFee; client cần cho người dùng xác nhận lại trước request mới.

ShipmentCreated gồm shipmentId, trackingCode, shippingFee, paymentMethod, syncStatus.
CASH bắt đầu PENDING; VNPAY bắt đầu WAITING_PAYMENT. Tạo đơn thành công chưa có nghĩa
Shipping đã nhận hoặc thanh toán đã thành công. Scheduler và đối soát hoạt động
riêng; hiện VNPAY còn bị chặn gửi đến Task 21 nối kết quả PAID đã xác minh.

POST internal nhận `{createdBy, customerId, shipment}`. createdBy INT dương, customerId
phải bỏ qua hoặc null khi chưa có cơ chế xác minh liên kết; shipment chỉ DROP_OFF.
Backend gán COUNTER, source service từ principal và giữ snapshot Guest, không tạo
tài khoản hoặc tự ghép theo phone/email. Xem [counter API](references/customer-counter-api.md).

GET list hỗ trợ page=0, size=20 (1–100), q, paymentMethod, syncStatus, createdFrom,
createdBefore. page tối đa 1.000.000; q tối đa 500 ký tự, tìm chuỗi con mã/tên/phone
người nhận; %, _ và ! được hiểu là ký tự thường. Ngày ISO-8601 nằm trong miền
MySQL DATETIME, cận dưới bao gồm và cận trên không bao gồm. Sort cố định
createdAt DESC, shipmentId DESC. paymentStatus/shippingStatus chưa khả dụng, trả
400 FILTER_UNAVAILABLE nếu truyền; sort tùy ý trả 400 INVALID_SHIPMENT_QUERY.

Trang thành công có cấu trúc chung PageResponse, kèm capabilities của feature:

```json
{
  "items": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "capabilities": {
    "paymentMethodFilter": true,
    "paymentStatusFilter": false,
    "shippingStatusFilter": false
  }
}
```

Task 17 chuẩn hóa `content` thành `items`, `errors` thành `fieldErrors`; client dùng
tên mới, không có alias cũ. Các endpoint chưa có Frontend nghiệp vụ sử dụng.
Ownership và count được giới hạn trong SQL trước phân trang. Trang ngoài phạm vi
trả items rỗng. Chi tiết dòng và filter: [shipment API](references/customer-shipment-api.md).

GET detail trả `{shipment, tracking}`; ID không tồn tại hoặc của Customer khác đều
404 SHIPMENT_NOT_FOUND. Snapshot/items được giữ khi Shipping lỗi, response vẫn 200
với tracking.availability=UNAVAILABLE và errorCode an toàn. NOT_READY nghĩa chưa
đồng bộ; AVAILABLE chỉ khi adapter trả dữ liệu hợp lệ. Không suy ra trạng thái vận
chuyển hoặc thanh toán từ syncStatus. Không lộ request key/hash hoặc metadata scheduler.

## Tạo giao dịch VNPay (Task 20)

POST `/api/v1/customer/shipments/{id}/payments/vnpay` yêu cầu Bearer, không cần
request body. HTTP 200 gồm paymentId, paymentUrl, expiresAt (UTC). Backend lấy
customer từ principal, phí từ shipment, merchant và Return URL từ cấu hình;
Frontend chuyển hướng tới paymentUrl. Không nhận số tiền hoặc đích redirect từ client.

Attempt có hạn 15 phút. Gọi lại khi PENDING chưa hết hạn trả cùng ID/reference/expiry;
URL ký theo IP trực tiếp của request hiện tại, không tin X-Forwarded-For. Khóa
shipment trong transaction ngăn hai request tạo hai attempt. Tạo URL chỉ ký cục bộ,
không gọi HTTP tới provider khi đang giữ khóa.

Chỉ chủ sở hữu đơn VNPAY, WAITING_PAYMENT, chưa hủy và không có yêu cầu hủy đang
xử lý mới được mở thanh toán. PAID, UNKNOWN, nhiều attempt chưa rõ hoặc PENDING
hết hạn bị chặn; không tự coi hết hạn là chưa thu tiền. FAILED/EXPIRED đã xác định
cho phép attempt mới khi đơn còn đủ điều kiện. Callback và đối soát thuộc Task 21.

HTTP 404 SHIPMENT_NOT_FOUND che giấu tài nguyên không thuộc chủ sở hữu. HTTP 409:
PAYMENT_NOT_ALLOWED, PAYMENT_ALREADY_PAID, PAYMENT_RECONCILIATION_REQUIRED hoặc
VNPAY_AMOUNT_UNSUPPORTED. HTTP 503 VNPAY_UNAVAILABLE khi thiếu/sai cấu hình hoặc
merchant đã đổi so với attempt cũ. Lỗi cấu hình/số tiền không tạo attempt mới.
VND phải nguyên không âm, sau nhân 100 tối đa 12 chữ số.

Task 20 giữ payment PENDING và shipment WAITING_PAYMENT. Chưa có IPN/Return/query
handler, chưa xác nhận PAID hoặc gửi đơn VNPAY. Chưa chạy giao dịch Sandbox thật.

## Error contract

Ví dụ lỗi validation (correlation ID minh họa):

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "Dữ liệu không hợp lệ",
  "instance": "/api/v1/customer/shipments",
  "code": "VALIDATION_ERROR",
  "correlationId": "dc1db46b-8a58-4303-a3c5-8b76a70676f6",
  "fieldErrors": { "items[0].quantity": "must be greater than 0" }
}
```

status/title là HTTP chuẩn; detail là thông báo an toàn. Client xử lý theo code,
không so sánh chuỗi detail. fieldErrors chỉ có khi validation xác định được trường,
map field-path → message, không chứa giá trị bị từ chối. instance có thể có ở lỗi MVC;
lỗi filter không bắt buộc có. FEE_CHANGED bổ sung currentFee là số VND đã xác minh.

| HTTP | Code | Cách xử lý |
|---|---|---|
| 400 | VALIDATION_ERROR | Hiển thị fieldErrors |
| 400 | INVALID_REQUEST | Kiểm tra JSON, header, kiểu query/path |
| 400 | INVALID_SHIPMENT, INVALID_SHIPMENT_QUERY, FILTER_UNAVAILABLE | Sửa dữ liệu hoặc bỏ filter chưa hỗ trợ |
| 400 | CURRENT_PASSWORD_INVALID | Yêu cầu nhập lại mật khẩu hiện tại |
| 401 | UNAUTHENTICATED | Phiên/credential không hợp lệ; refresh hoặc đăng nhập theo luồng auth |
| 403 | FORBIDDEN, CSRF_INVALID, ORIGIN_REJECTED, CORS_REJECTED | Kiểm tra quyền, Origin hoặc CSRF; không lặp refresh mù |
| 404 | SHIPMENT_NOT_FOUND | Không phân biệt thiếu tài nguyên với không sở hữu |
| 404 | RESOURCE_NOT_FOUND | Không có resource/route được MVC phục vụ |
| 405 | METHOD_NOT_ALLOWED | Dùng method được hỗ trợ, xem Allow header |
| 406 | NOT_ACCEPTABLE | Dùng Accept tương thích |
| 409 | ACCOUNT_CONFLICT | Email/phone đã được sử dụng |
| 409 | IDEMPOTENCY_CONFLICT, FEE_CHANGED | Giải quyết payload/key hoặc xác nhận lại phí |
| 415 | UNSUPPORTED_MEDIA_TYPE | Gửi JSON |
| 429 | RATE_LIMITED | Chờ theo Retry-After (giây) |
| 502 | EXTERNAL_INVALID_RESPONSE, EXTERNAL_UNAUTHORIZED | Dependency trả dữ liệu/xác thực lỗi; không giả dữ liệu |
| 503 | EXTERNAL_CONNECT_TIMEOUT, EXTERNAL_READ_TIMEOUT, EXTERNAL_UNAVAILABLE, EXTERNAL_UNKNOWN_OUTCOME, TRACKING_UNAVAILABLE | Thử lại tạo đơn với cùng key khi phù hợp; không tạo mutation bên ngoài trùng |
| 500 | INTERNAL_ERROR | Báo correlation ID, không hiển thị thông tin nội bộ |

Route ngoài allowlist có thể bị security từ chối trước MVC. Không trả stack trace,
SQL, token, cookie, credential hoặc nguyên response dependency. Không đổi giao dịch
đã PAID thành FAILED vì Shipping lỗi; các API callback/query và hoàn tiền sẽ bổ sung tại task tương ứng.

## OpenAPI và Swagger

- Swagger UI: `/swagger-ui/index.html`.
- Đặc tả tổng: `/v3/api-docs`; nhóm: `/v3/api-docs/auth`, `/customer`, `/internal`, `/public`.
- Nhóm và security scheme mô tả Bearer, API key, cookie/CSRF; không có giá trị key/token thật.
- OPENAPI_ENABLED=false tắt công bố spec/UI khi cần cấu hình triển khai.

Kiểm thử ErrorResponseIT gọi spec thật, xác minh 12 path hiện có, nhóm, security,
response 201, schema items/fieldErrors và không lộ principal/credential. Toàn bộ test,
mock và fixture ở test/, không thêm endpoint kiểm thử vào ứng dụng.
