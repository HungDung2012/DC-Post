> Current runtime contract: [warehouse bridge and local pricing](warehouse-bridge-and-local-pricing.md), including default local tariff and real tracking/summary routes. Earlier provisional `/dev` warehouse/shipping examples below are historical.

# Customer API v1

GPS tracking is implemented at authenticated `GET /api/v1/customer/shipments/{id}/gps`;
see [GPS contract and setup](customer-gps-tracking.md). Only the owner can read it.

Cập nhật tích hợp Warehouse và cước nội bộ, 06/12/2026. Base URL development: `http://localhost:18080`.
Tài liệu này mô tả API đã triển khai do Customer Backend sở hữu. Không định nghĩa
API Contract cho backend Go, Pricing, Warehouse hoặc nghiệp vụ vận chuyển.

## Endpoint hiện có

| Nhóm | Method | Path | Thành công | Xác thực |
|---|---|---|---|---|
| public | GET | `/api/v1/public/health` | 200, `{ "status": "UP" }` | Không cần token |
| public | GET | `/api/v1/public/warehouses/drop-off` | 200, `{items:[{warehouseId,name,address}]}` | Không cần token |
| public | GET | `/api/v1/public/tracking/{code}` | 200, tracking công khai đã lọc | Không cần token |
| auth | GET | `/api/v1/auth/csrf` | 200, `{ "token": "…" }`, cookie XSRF-TOKEN | Không cần token |
| auth | POST | `/api/v1/auth/register` | 201, CustomerAccount | Origin + CSRF |
| auth | POST | `/api/v1/auth/login` | 200, AuthSession + refresh cookie | Origin + CSRF |
| auth | POST | `/api/v1/auth/refresh` | 200, AuthSession + refresh cookie mới | Origin + CSRF + refresh cookie |
| auth | POST | `/api/v1/auth/logout` | 204, xóa refresh cookie | Origin + CSRF + Bearer |
| customer | GET | `/api/v1/customer/profile` | 200, CustomerProfile | Bearer |
| customer | PUT | `/api/v1/customer/profile` | 200, CustomerProfile | Bearer |
| customer | POST | `/api/v1/customer/change-password` | 204, thu hồi phiên | Bearer |
| customer | POST | `/api/v1/customer/shipments` | 201, ShipmentCreated | Bearer + Idempotency-Key |
| customer | POST | `/api/v1/customer/quotes` | 200, phí server tính | Bearer |
| customer | GET | `/api/v1/customer/dashboard` | 200, local metrics và Shipping metrics/availability | Bearer |
| customer | GET | `/api/v1/customer/refunds` | 200, trang lịch sử hoàn tiền | Bearer |
| customer | GET | `/api/v1/customer/refunds/{id}` | 200, chi tiết hoàn tiền | Bearer |
| customer | GET | `/api/v1/customer/shipments` | 200, trang vận đơn | Bearer |
| customer | GET | `/api/v1/customer/shipments/{id}` | 200, snapshot + tracking | Bearer |
| customer | GET | `/api/v1/customer/shipments/{id}/gps` | 200, ShipmentGps, no-store | Bearer, owner only |
| customer | POST | `/api/v1/customer/shipments/{id}/payments/vnpay` | 200, VnPayPaymentResponse | Bearer |
| payments | GET | `/api/v1/payments/vnpay/ipn` | 200, RspCode/Message | Chữ ký VNPay |
| payments | GET | `/api/v1/payments/vnpay/return` | 302, trang kết quả cố định | Điều hướng |
| internal | POST | `/api/v1/internal/shipments` | 201, ShipmentCreated | X-API-Key + Idempotency-Key |
| internal | POST | `/api/v1/internal/shipments/{id}/cash-confirmations` | 200, CashConfirmationResponse | X-API-Key, CASH_PAYMENT_CONFIRM |
| customer | GET | `/api/v1/customer/payments` | 200, trang giao dịch | Bearer |
| customer | GET | `/api/v1/customer/payments/{id}` | 200, PaymentSummary | Bearer |
| customer | POST | `/api/v1/customer/shipments/{id}/cancellations` | 200, CancellationResponse | Bearer + Idempotency-Key |

Không có API sửa/xóa vận đơn. Lịch sử refund chỉ đọc; worker tạo/đối soát hoàn tiền
vẫn chưa triển khai. API báo phí dùng cước nội bộ mặc định; khi tạo đơn server tính
lại phí và kiểm tra `confirmedFee`, không lấy tiền do client tự quyết định.

## Xác nhận CASH và lịch sử thanh toán

API CASH dành cho service đã xác thực có quyền CASH_PAYMENT_CONFIRM; Customer JWT
không thay thế API key. Body ví dụ: `{"receiptReference":"R-123","amount":25000}`.
Số tiền là VND nguyên, không âm, tối đa 9999999999999 và phải bằng phí backend.
Giá trị `25000.00` tương đương `25000`; phần lẻ khác 0 bị từ chối.

Biên nhận phân biệt hoa/thường, dài 1–60 ký tự ASCII, bắt đầu bằng chữ/số; phần
còn lại cho phép chữ/số và `._/-`. Namespace lấy từ service principal, không từ
body: lưu trong transaction_ref có sẵn theo `CASH:<serviceName>:<receiptReference>`.
Toàn chuỗi tối đa 100 ký tự, không thêm bảng hoặc cột. Đây là giới hạn API do
Customer sở hữu, cần nhóm xác nhận mapping biên nhận trước tích hợp thật.

Khóa vận đơn và unique reference bảo vệ thu trùng. Gửi lại cùng service/receipt,
vận đơn và số tiền trả paymentId/paidAt gốc. Biên nhận đã thuộc vận đơn khác trả
409 CASH_RECEIPT_CONFLICT; biên nhận khác khi đã PAID trả CASH_ALREADY_CONFIRMED.
Sai phương thức/số tiền trả CASH_METHOD_MISMATCH/CASH_AMOUNT_MISMATCH (409).
PENDING/UNKNOWN còn tồn tại yêu cầu đối soát trước khi ghi giao dịch mới.
HTTP 400 INVALID_CASH_CONFIRMATION cho dữ liệu sai miền hoặc reference vượt 100.

Phản hồi gồm paymentId, shipmentId, amount, paymentStatus, receiptReference,
requiresCoordination và paidAt (giờ server). Thu tiền thực tế được báo sau hủy
vẫn ghi PAID; requiresCoordination=true khi đang REQUESTED/UNKNOWN/CONFIRMED hoặc
đã có cancelledAt. CASH không đổi sync state, không gửi lệnh hoàn VNPay. Chỉ báo
nhu cầu phối hợp, không bổ sung quy trình thu/hoàn tiền mặt thuộc service khác.

GET payments chỉ lấy giao dịch qua shipment.customer_id của principal trước khi
phân trang/count. Filter tùy chọn: shipmentId, paymentMethod, paymentStatus. page
mặc định 0 (0–1000000), size mặc định 20 (1–100); sort cố định createdAt DESC rồi
paymentId DESC, không nhận sort tùy chỉnh. Envelope: items/page/size/totalElements/
totalPages. Không nhận userId để thay đổi quyền sở hữu.

Mỗi item và detail gồm paymentId, shipmentId, trackingCode, amount (VND),
paymentMethod, paymentStatus, transactionRef, createdAt, updatedAt, paidAt, expiresAt.
Các lần thử FAILED/UNKNOWN/PENDING vẫn được giữ trong lịch sử. Không lộ thông tin
người gửi/nhận, merchant, metadata provider hoặc lịch scheduler. Detail thiếu,
thuộc khách khác hoặc đơn guest cùng trả 404 PAYMENT_NOT_FOUND.
GET không cập nhật trạng thái; sau Return frontend phải đọc kết quả đã lưu qua
API này. Shipping lỗi không đổi PAID; trạng thái xử lý vận đơn hiển thị riêng.

## Hủy vận đơn

POST cancellations yêu cầu Bearer và `Idempotency-Key` (1–128 ký tự ASCII không
khoảng trắng). Body: `{"reason":"Không còn nhu cầu gửi"}`, reason không rỗng,
tối đa 500 ký tự. Không nhận actor/customer ID từ body. Đơn thiếu, thuộc người
khác hoặc guest cùng trả 404 SHIPMENT_NOT_FOUND. ID người thực hiện phải nằm
trong miền INT tạm thời của schema, không cắt số khi chuyển từ user ID BIGINT.

Phản hồi HTTP 200 gồm shipmentId, cancellationStatus, cancellationSource,
syncStatus, reason và cancelledAt. HTTP 200 nghĩa là yêu cầu đã được xử lý tại
Customer; chỉ cancellationStatus=CONFIRMED mới được hiển thị đã hủy.

- Chỉ WAITING_PAYMENT/PENDING chưa từng claim (attempt_count=0 và started_at=null)
  mới được hủy LOCAL. Khóa shipment, ghi CONFIRMED và sync CANCELLED nguyên tử.
- Đã SYNCED: lưu REQUESTED; trước HTTP lưu UNKNOWN và lease trong transaction
  riêng. Chỉ response xác nhận mới CONFIRMED/EXTERNAL. Từ chối trả REJECTED và
  giữ thực tế đồng bộ; không giả trạng thái vận chuyển hoặc tạo refund.
- Đã từng claim hoặc đang PROCESSING/UNKNOWN: giữ REQUESTED, chặn gửi mới và
  tra cứu submission. FOUND mới mở lần gửi cancel đầu tiên. NOT_FOUND/UNSUPPORTED
  không chứng minh một request đang bay chưa tới nơi, nên không hủy LOCAL.
- Timeout, response không hợp lệ hoặc restart sau claim giữ UNKNOWN và đối soát
  kết quả hủy; không tự gửi lại lệnh cancel. Kết quả worker cũ không ghi đè lease mới.

Một vận đơn lưu một yêu cầu hủy trong các trường hiện có. Cùng key/reason trả
trạng thái mới nhất của yêu cầu, không gửi lệnh trùng; key hoặc reason khác trả
409 CANCELLATION_CONFLICT. Không ghi đè lý do/key cũ sau từ chối hoặc hoàn tất.
Các trường request/reason được giữ nguyên, không trim ngầm để thay đổi identity.

Scheduler đọc REQUESTED/UNKNOWN đến hạn trong shipments; không có bảng tác vụ mới.
`CANCELLATION_RECONCILIATION_ENABLED` bật/tắt độc lập với đồng bộ đơn; batch mặc
định 10 (1–100), interval/initial delay mặc định 60 giây. Lease dùng
SHIPMENT_SYNC_PROCESSING_TIMEOUT (hiện 2 phút, lớn hơn tổng timeout HTTP); kết quả
chưa rõ hẹn lại theo SHIPMENT_SYNC_RECONCILIATION_DELAY (hiện 1 phút).

HTTP adapter tra cứu kết quả hủy qua
`GET /api/v1/internal/shipments/submissions/{code}/cancellations/{key}` của Warehouse,
gửi `X-API-Key` và kiểm tra đúng code/key trong phản hồi. Interface vẫn có fallback
UNSUPPORTED cho implementation không hỗ trợ; UNKNOWN tiếp tục đối soát, không gửi
lại lệnh hủy mù. NOT_FOUND submission không được dùng thay kết quả hủy. Khóa phía
ngoài ổn định theo tracking code và request key; xem hợp đồng runtime ở đầu tài liệu.

Callback PAID và hủy cùng khóa shipment; PAID được giữ, đơn đã hủy không được mở
đồng bộ lại. REJECTED cho phép tiếp tục đồng bộ khi đủ điều kiện, vẫn kiểm tra PAID
với VNPAY. Việc tạo/đối soát refund thuộc Task 24, chưa thực hiện tại checkpoint này.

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
riêng; VNPAY chỉ được claim gửi khi có payment VNPAY PAID đã xác minh và đơn chưa hủy.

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

Task 21 nối IPN và query đã xác minh vào cập nhật PAID và WAITING_PAYMENT → PENDING
cùng transaction, trừ đơn đã hủy hoặc có yêu cầu hủy đang xử lý. Claim scheduler
kiểm tra PAID local thêm lần nữa. Shipping lỗi giữ PAID, theo dõi sync riêng.
Chưa chạy giao dịch Sandbox thật.

## IPN, Return và đối soát (Task 21)

IPN là GET server-to-server, không cần JWT/cookie-CSRF; xác thực chữ ký trước khi
đọc dữ liệu nghiệp vụ. Đối chiếu merchant snapshot/current config, reference và
amount. PAID cần cả ResponseCode/TransactionStatus=00, TransactionNo hợp lệ và
PayDate hợp lệ GMT+7. Không bắt CurrCode vì callback PAY không cung cấp trường này.

Response HTTP 200 application/json `{ "RspCode": "00", "Message": "Confirm Success" }`
chỉ trả sau commit. Mã 00 ghi nhận; 02 kết quả tương ứng đã xử lý; 01 thiếu giao dịch;
04 sai tiền; 97 sai chữ ký/tham số vnp_ trùng; 99 sai dữ liệu/lỗi ghi nhận/mâu thuẫn.
Đây là acknowledgement VNPay, không dùng Problem Details. Failure cũ không ghi đè
PAID; success thực tế đến sau failure vẫn được ghi nhận. PAID đến sau hủy không gửi
đơn; việc tạo/xử lý refund sẽ nối tại Task 24, hiện chưa có worker hoàn tiền.

Return bỏ qua tham số kết quả/redirect từ trình duyệt, chỉ HTTP 302 tới cấu hình
VNPAY_RESULT_URL với path `/dashboard/payments/result`, origin thuộc CORS allowlist,
HTTPS hoặc HTTP loopback cho development. Không xác nhận PAID từ Return. Trang
Frontend kết quả/lịch sử và API đọc payment sẽ triển khai ở các task sau.

Scheduler mặc định mỗi 60 giây quét tối đa 10 attempt VNPAY PENDING/UNKNOWN đến hạn.
Khóa shipment → payment, ghi lease vào next_check_at và commit trước HTTP querydr.
Lease bằng tổng connect/read timeout cộng 120 giây; restart chỉ query lại khi đến hạn.
Query dùng CreateDate gốc của pay, checksum PIPE riêng và xác minh response/ref/
merchant/amount/type trước khi áp dụng qua cùng PaymentNotificationService.
Type=01/status=00/ResponseCode=00 mới là thanh toán thành công. Status=02 đã xác
minh là thất bại; status chờ/đảo/nghi ngờ, lỗi 91/94, sai chữ ký/amount hoặc timeout
vẫn UNKNOWN, hẹn query lại sau 5 phút. Không tự EXPIRED từ đồng hồ local.
Kết quả chỉ áp dụng nếu lease hiện tại còn khớp; IPN mới hoặc worker mới không bị
query cũ ghi đè. Query không tạo lần thanh toán hoặc gửi lại refund.

VNPAY_RECONCILIATION_ENABLED=false tắt scheduler độc lập với SHIPMENT_SYNC_ENABLED.
Batch/interval/initial delay có cấu hình trong .env.example. VNPAY_QUERY_IP là IP
query do server cấu hình, không lấy từ Frontend. Cần merchant/IPN HTTPS trước smoke
Sandbox thật; local HTTP fixture không chứng minh tích hợp thực tế thành công.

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
đã PAID thành FAILED vì Shipping lỗi; API hoàn tiền sẽ bổ sung tại Task 24.

## OpenAPI và Swagger

- Swagger UI: `/swagger-ui/index.html`.
- Đặc tả tổng: `/v3/api-docs`; nhóm: `/v3/api-docs/auth`, `/customer`, `/internal`, `/public`, `/payments`.
- Nhóm và security scheme mô tả Bearer, API key, cookie/CSRF; không có giá trị key/token thật.
- OPENAPI_ENABLED=false tắt công bố spec/UI khi cần cấu hình triển khai.

Kiểm thử ErrorResponseIT gọi spec thật, xác minh 18 path hiện có, nhóm, security,
response 201, schema items/fieldErrors và không lộ principal/credential. Toàn bộ test,
mock và fixture ở test/, không thêm endpoint kiểm thử vào ứng dụng.
