# VNPay Sandbox — giao thức và điều kiện xác minh

Đối chiếu ngày 29/11/2026. Phạm vi: PAY, querydr và hoàn toàn phần của Customer.
Đây là kết quả đọc tài liệu công khai, **chưa chạy giao dịch Sandbox**.

## 1. Nguồn chính thức

| Nguồn | Nội dung đã đọc | Kết quả tải |
|---|---|---|
| [PAY](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html) | Tham số pay/IPN/Return, ví dụ PHP/Java/C#/Node, acknowledgement, bảng trạng thái | HTTP 200 |
| [Querydr và refund](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr&refund.html) | Request/response, chuỗi checksum, mã lỗi và trạng thái | HTTP 200 |
| [Chuyển đổi thuật toán](https://sandbox.vnpayment.vn/apis/docs/chuyen-doi-thuat-toan/changeTypeHash.html) | Phiên bản 2.1.0, HMACSHA512, encoding | HTTP 200 |

URL thư mục `https://sandbox.vnpayment.vn/apis/docs/` trả HTTP 403; các trang trực
tiếp ở trên đọc được. Bản tải cục bộ nằm trong `.cache/`, không commit, không có
credential merchant. Không dùng trang lỗi 403/404 làm bằng chứng giao thức.

## 2. Phiên bản, tiền và thời gian

- Chọn API `2.1.0`, HMAC-SHA512, chữ ký hex; không gửi `vnp_SecureHashType` khi tạo
  URL 2.1.0. Nguồn chuyển đổi khuyến nghị bỏ thuật toán MD5/SHA256 cũ.
- URL pay: `https://sandbox.vnpayment.vn/paymentv2/vpcpay.html`.
- Query/refund: POST JSON tới
  `https://sandbox.vnpayment.vn/merchant_webapi/api/transaction`.
- `vnp_CurrCode=VND`; giá trị wire bằng số VND nhân 100, không dấu phân cách.
  Ví dụ chính thức: 10.000 VND → `1000000`. Numeric[1,12] trên wire giới hạn tối
  đa 12 chữ số; Task 20 phải kiểm tra cả giới hạn này và số nguyên VND trước khi ký.
  Database giữ DECIMAL(15,2); không dùng int 32 bit hay tự làm tròn.
- Các thời điểm gửi: `yyyyMMddHHmmss`, GMT+7. Dùng `Asia/Ho_Chi_Minh` khi format;
  database lưu UTC. Lưu nguyên `vnp_CreateDate` của lần pay để dùng lại chính xác.
- Query/refund `vnp_TransactionDate` là **CreateDate gốc của pay**, không phải
  `vnp_PayDate`, thời điểm callback hay thời điểm gửi refund.
- `vnp_CreateDate` trên request query/refund là thời điểm của request mới.

Nguồn PAY đánh dấu ExpireDate bắt buộc; luôn gửi trường này. Thời hạn local chỉ
phục vụ lịch query, không chứng minh giao dịch chưa thu tiền.

## 3. Chữ ký URL pay và callback

Theo PAY và tài liệu chuyển đổi 2.1.0:

1. Sắp tên tham số tăng dần; loại `vnp_SecureHash`, `vnp_SecureHashType` trước khi
   kiểm tra callback. Chỉ nhận tham số giao thức `vnp_`; từ chối tham số trùng tên
   để tránh các bộ parser chọn giá trị khác nhau (quy tắc bảo vệ của Customer).
2. Khi tạo pay, bỏ optional null/rỗng; không thêm dấu `&` cuối chuỗi canonical.
   Kiểm tra trường bắt buộc trước khi ký. Các ví dụ callback khác ngôn ngữ không
   thống nhất hoàn toàn cách xử lý trường rỗng; fixture Task 20 phải khóa cách xử
   lý theo nguồn đã chọn, không coi callback thiếu trường bắt buộc là hợp lệ.
3. Canonical là các cặp `encodedName=encodedValue`, nối bằng `&`. Form URL encoding
   dùng `+` cho khoảng trắng; không ký JSON, không ký URL gồm host/path và không
   double encode. Callback được decode một lần rồi canonicalize lại.
4. Tính HMAC-SHA512 trên bytes chuỗi canonical, thêm `vnp_SecureHash` vào URL sau
   khi ký. So sánh chữ ký bằng phép so sánh constant-time trong Task 20.

**Khác biệt ví dụ cần tránh:** Java mẫu encode giá trị bằng US_ASCII, nhưng Node
mẫu dùng encodeURIComponent và HMAC UTF-8; PAY quy định OrderInfo tiếng Việt
không dấu. Customer sinh OrderInfo ASCII từ định danh local, không lấy mô tả
PII tự do từ khách. Adapter dự kiến dùng form encoding UTF-8; đây là lựa chọn
triển khai theo ví dụ đa ngôn ngữ, không phải bằng chứng Sandbox đã chấp nhận
mọi ký tự Unicode. Test Unicode/empty phải ghi nguồn oracle riêng (ví dụ nguồn
PHP hoặc fixture tính độc lập), không dùng signer đang test tạo expected.

Java mẫu còn dùng `Etc/GMT+7` (dấu offset IANA ngược với GMT+7 trong mô tả) và
int cho tiền; không sao chép hai chi tiết này. PHP có mẫu kiểm tra status bằng
OR, trong khi C# yêu cầu cả hai bằng 00. Customer chỉ xác nhận pay khi **cả
ResponseCode và TransactionStatus bằng 00** cùng các kiểm tra dưới đây.

## 4. IPN và Return

IPN là server-to-server GET qua HTTPS có SSL, phải được cấu hình với VNPay và
truy cập được từ bên ngoài; `localhost` không đáp ứng. Return là trình duyệt quay
về, chỉ điều hướng tới trang kết quả. Return không cập nhật PAID hoặc gửi vận đơn.

Sau chữ ký, đối chiếu merchant đã lưu, TxnRef, amount chính xác và trạng thái.
Callback PAY không liệt kê CurrCode: đối chiếu currency VND của attempt đã tạo,
không yêu cầu một field callback không có trong giao thức. Chỉ acknowledge cập
nhật thành công sau commit; giữ PAID trước callback thất bại cũ. Khóa shipment
rồi payment nhất quán, không có HTTP trong transaction.

| IPN JSON `RspCode` | Ý nghĩa acknowledgement |
|---|---|
| `00` | Đã ghi nhận kết quả hợp lệ (kể cả kết quả thanh toán thất bại) |
| `02` | Kết quả tương ứng đã được xác nhận trước đó |
| `01` | Không tìm thấy giao dịch local |
| `04` | Sai số tiền |
| `97` | Chữ ký không hợp lệ |
| `99` | Lỗi xử lý/không thể ghi nhận dữ liệu |

Trả JSON có `RspCode` và `Message` (HTTP 200 theo demo). Sai merchant hoặc payload
không hợp lệ không được cập nhật; không có mã riêng cho merchant trong bảng,
Customer dùng 99 cho dữ liệu sai còn chữ ký sai dùng 97. Đây là mapping local.
Không dùng Problem Details thay JSON acknowledgement của provider.

Nguồn PAY: VNPay dừng khi nhận 00/02; 01/04/97/99 hoặc timeout sẽ retry, tối đa
10 lần, cách nhau 5 phút. Ack 02 chỉ dành cho kết quả đã xử lý tương ứng; PAID
đến sau failure vẫn phải được ghi nhận, không bị bỏ qua vì đã có callback trước.

## 5. Checksum query/refund: thứ tự cố định

Nguồn query/refund định nghĩa chuỗi nối bằng `|`, **không** dùng canonical URL
đã sort. Tên dưới đây bỏ tiền tố `vnp_` cho dễ đọc; giữ nguyên giá trị và thứ tự.
Optional thiếu dùng chuỗi rỗng ở đúng vị trí, không bỏ dấu phân cách. Đây là
cách triển khai công thức ghép trường; cần fixture độc lập trước khi viết adapter.

```text
query request:
RequestId|Version|Command|TmnCode|TxnRef|TransactionDate|CreateDate|IpAddr|OrderInfo

query response:
ResponseId|Command|ResponseCode|Message|TmnCode|TxnRef|Amount|BankCode|PayDate|TransactionNo|TransactionType|TransactionStatus|OrderInfo|PromotionCode|PromotionAmount

refund request:
RequestId|Version|Command|TmnCode|TransactionType|TxnRef|Amount|TransactionNo|TransactionDate|CreateBy|CreateDate|IpAddr|OrderInfo

refund response:
ResponseId|Command|ResponseCode|Message|TmnCode|TxnRef|Amount|BankCode|PayDate|TransactionNo|TransactionType|TransactionStatus|OrderInfo
```

Query request có TransactionNo optional trong JSON nhưng **không nằm trong chuỗi
checksum request** theo nguồn. Query response có PromotionCode/PromotionAmount
ở cuối, refund response không có. Không URL encode chuỗi pipe. Dùng HMAC-SHA512
theo cấu hình 2.1.0 đã chọn. Từ chối nội dung do Customer sinh có `|` để tránh
mơ hồ. Kiểm tra signature và correlation dữ liệu trước khi chuyển trạng thái.

Tài liệu có lỗi trình bày: dòng query response thiếu dấu `+` trước BankCode;
OrderInfo/ResponseCode có cột kiểu Numeric[2]/Numeric[14] không khớp mô tả; refund
liệt kê ResponseId hai lần. Thứ tự phía trên bám danh sách trường/công thức, không
coi các lỗi trình bày là API version khác. Sandbox vẫn phải xác minh tương thích.

## 6. Kết quả và đối soát an toàn

| Kết quả đã xác minh | Mapping Customer |
|---|---|
| IPN ResponseCode=00 và TransactionStatus=00 | PAID, cùng transaction bật sync nếu chưa hủy |
| Query ResponseCode=00, TransactionType=01, TransactionStatus=00, đúng ref/merchant/amount | PAID |
| Query ResponseCode=00 nhưng status=01 | Còn chờ, chưa mở attempt mới |
| Status=04 (đảo) hoặc 07 (nghi ngờ) | Chưa kết luận an toàn, giữ/đưa vào đối soát; không tự coi chưa thu |
| Pay thất bại có mã rõ như 09/10/11/12/13/24/51/65/75/79, không mâu thuẫn kết quả PAID | FAILED/EXPIRED theo mã và dữ liệu đã xác minh |
| Query giao dịch thanh toán status=02 | Thất bại đã xác minh nếu không mâu thuẫn PAID |
| Query ResponseCode=91 | Không tìm thấy tại lần query; chưa chứng minh chưa thu, không tự cho thanh toán lại |
| Query ResponseCode=94/97/99 hoặc response chưa xác thực/timeout | Chưa biết kết quả, lên lịch query, không đổi thành PAID/FAILED |
| Refund ResponseCode=00 | Yêu cầu xử lý thành công; phải xét TransactionType/TransactionStatus và dữ liệu tương ứng |
| Refund type=02, status=05/06 | PROCESSING, kể cả ResponseCode=00 |
| Refund ResponseCode=94 | Đã gửi và đang xử lý: PROCESSING, không gửi lại |
| Refund type=02, status=09 với kết quả xác minh đúng refund | FAILED (hoàn trả bị từ chối) |
| Refund ResponseCode=95 đã xác minh, không có lần gửi trước chưa rõ | FAILED (VNPay từ chối vì giao dịch gốc không thành công) |
| Refund 02/03/91/97/99, thiếu dữ liệu hoặc timeout | Không suy ra trạng thái toàn bộ refund khi còn lần gửi chưa rõ; giữ PROCESSING, xử lý nguyên nhân/đối soát |

Mã 00 của API query là **query thành công**, không phải tự động giao dịch thành
công. Chỉ xử lý payment từ type=01; không lấy amount/type=02 ghi đè payment gốc.
Mã lỗi chưa biết giữ nguyên trạng thái tài chính và ghi mã an toàn để đối soát.

**Giới hạn xác nhận hoàn tiền:** bảng chung mô tả status 00 là giao dịch thành
công, nhưng tài liệu chưa mô tả rõ cách query lựa chọn một lần refund cụ thể
bằng request ID hay trả payment gốc khi có nhiều giao dịch. Không có bằng chứng
merchant hiện tại có phương thức xác minh kết quả cuối cùng. Vì vậy trước mắt
Task 24 giữ PROCESSING cả khi refund response type=02/status=00, cho đến khi xác
minh được ý nghĩa kết quả cuối cùng và correlation trên Sandbox với VNPay. Không
coi query trả payment type=01/status=00 là bằng chứng hoàn tiền, không tự đổi
SUCCESS, không tự resend sau timeout/restart. Khi được xác nhận, mapping SUCCESS
phải có fixture và bằng chứng Sandbox đúng type/ref/amount/refund transaction ID;
không cần thêm bảng hoặc mở rộng nghiệp vụ.

## 7. Dữ liệu tối thiểu cho migration Task 19

Các trường gốc theo PROJECT_SPEC giữ nguyên, bao gồm hai provider_transaction_id
riêng trên payments/refunds (ID refund không ghi đè ID payment).

| Bảng/trường | Nguồn và mục đích |
|---|---|
| payments.transaction_ref VARCHAR(100), unique | TxnRef duy nhất của từng attempt, dùng lại khi query/refund |
| payments.provider_transaction_id VARCHAR(100), nullable | TransactionNo payment đã xác minh; lưu chuỗi, không ép ID provider thành INT |
| payments.amount, payment_method, response_code, paid_at | Số tiền VND local, kết quả verified, PayDate chuyển UTC |
| payments.merchant_code VARCHAR(8), nullable cho CASH | Snapshot TmnCode; không gắn lịch sử vào merchant hiện tại sau đổi cấu hình |
| payments.provider_created_date CHAR(14), nullable cho CASH | CreateDate pay nguyên gốc dùng làm TransactionDate query/refund |
| payments.provider_transaction_status VARCHAR(2), nullable | Giữ status riêng ResponseCode để phân biệt API thành công và giao dịch đang xử lý |
| payments.expires_at, next_check_at DATETIME, nullable | Expiry và lịch query; UTC; không lấy expiry làm kết quả tài chính |
| refunds.request_id VARCHAR(32), unique | RequestId lưu trước HTTP lần gửi refund đầu tiên |
| refunds.provider_transaction_id, response_code, refunded_at | TransactionNo refund, kết quả provider; refunded_at chỉ khi SUCCESS được xác minh |
| refunds.provider_transaction_status VARCHAR(2), nullable | Phân biệt 05/06/09 và kết quả chưa xác nhận |
| refunds.next_check_at DATETIME, nullable | Scheduler đối soát; UTC |
| refunds.request_metadata JSON, nullable | Metadata request đã lưu trước HTTP, xem quy tắc bên dưới |

Chỉ VND được hỗ trợ nên không cần thêm cột currency chỉ lưu hằng VND. BankTranNo,
CardType, payload nguyên gốc và billing PII không cần lưu để query/refund theo
nguồn đã đọc. Query description sinh từ ID local, không cần thêm cột OrderInfo.

RequestId query/refund: Alphanumeric[1,32], không trùng trong ngày. Customer có
thể dùng UUID bỏ dấu gạch (32 ký tự hex) để giảm collision và không phụ thuộc
reset theo ngày; đây là lựa chọn local, không phải quy tắc idempotency provider.
Không suy ra rằng gửi lại cùng ID là an toàn.

Refund metadata nhỏ chứa requestId, requestCreateDate (GMT+7 nguyên gốc), kết quả
responseId/responseCode/transactionStatus khi có; nếu cần giữ chính xác CreateBy,
ghi service identifier không phải tên/email khách. Ghi trước HTTP trong transaction
claim; không ghi secret, IP khách, chữ ký hoặc toàn bộ request/response. Khi có
lần gửi kỹ thuật mới đã được chứng minh an toàn, append metadata, không ghi đè
lần cũ; request_id giữ ID lần đầu. Không tạo request mới chỉ vì timeout. Query
là thao tác đọc, sinh RequestId mới mỗi lần, không cần bảng/history query riêng.

## 8. Sandbox smoke còn thiếu

Kiểm tra `.env` chỉ theo trạng thái có/không, không in giá trị: TmnCode, HashSecret,
IPN URL đều chưa được điền. Không kiểm tra hay thay đổi cấu hình ngoài `.env` của
IDE/process. Quyền merchant payment/query/refund, HTTPS IPN thực sự được gọi và
correlation/refund cuối cùng: **chưa xác minh**. Không gửi request giao dịch trong
Task 18. Xem [integration readiness](integration-readiness.md) cho điều kiện tiếp.

Có thể tiếp tục schema và unit/HTTP adapter test bằng fixture trong `test/` theo
plan. Không tuyên bố đã tích hợp Sandbox, không tạo fake success trong ứng dụng.

## Implementation Task 20

Signer dùng UTF-8/PHP urlencode: space thành +, * thành %2A, ~ thành %7E;
sắp xếp tên vnp_, bỏ SecureHash/SecureHashType. PAY bỏ giá trị rỗng; callback
giữ giá trị rỗng theo ví dụ PHP, từ chối vnp_ trùng, so sánh digest constant-time.
Xác minh business callback thuộc Task 21.

Fixture test/backend/src/test/resources/vnpay/signing-vectors.json được tạo bởi
test/tools/generate_vnpay_vectors.py (Python stdlib, đối chiếu Node crypto),
không dùng signer Java để tạo expected. Ví dụ PAY chính thức không công khai
signing secret; vector dùng key fixture công khai, không tái hiện merchant thật.
Có Unicode, punctuation và hai cách xử lý tham số rỗng.

PaymentService khóa shipment, dùng phí backend, expiry 15 phút, giữ metadata gốc
khi replay. Merchant đổi chặn ký attempt cũ; VND nguyên, wire tối đa 12 chữ số
sau nhân 100. Không tự cho thanh toán lại khi PENDING hết hạn/UNKNOWN.
Không migration. Smoke Sandbox thật vẫn CHƯA CHẠY; merchant/IPN/refund còn là gate.

## Implementation Task 21

IPN và querydr đã triển khai theo mapping ở trên. IPN trả acknowledgement sau
transaction commit; query dùng adapter riêng với checksum PIPE, fixture Python
độc lập. Response JSON strict (duplicate/trailing/type), tối đa 64 KiB, timeout
hữu hạn. Không trust response trước HMAC/correlation. Query không dùng signer URL.

PENDING/UNKNOWN đến hạn được claim bằng khóa shipment → payment, lưu lease vào
next_check_at rồi commit. HTTP ngoài transaction; sau đó apply chỉ khi lease còn
khớp. Query lỗi/91/94/type refund giữ UNKNOWN và lên lịch 5 phút; không EXPIRED
bằng expiry local. PAID và mở sync nguyên tử; claim sync kiểm tra local PAID nữa.
PAID sau hủy giữ thực tế để nối ensureRefund tại Task 24, không gửi đơn.
Return chỉ redirect fixed path tại origin cấu hình allowlist, không ghi tài chính.

Toàn suite 276 tests Java/MySQL đạt. Bằng chứng trong
[checkpoint Task 21](../verification/2026-11-29-vnpay-callback-checkpoint.md).
Đây là kiểm chứng local/fixture; Sandbox payment/query/IPN/refund thật CHƯA CHẠY.
