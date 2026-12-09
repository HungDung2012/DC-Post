# Customer GPS bridge

The authenticated shipment detail uses `GET /api/v1/customer/shipments/{id}/gps`.
The existing customer JWT is required. The local shipment owner is resolved before
any Admin call; another customer's shipment returns the existing 404 response.
Responses include `Cache-Control: no-store` and only:

```json
{
  "availability": "AVAILABLE",
  "sourceStatus": "IN_TRANSIT",
  "location": {
    "latitude": 10.776,
    "longitude": 106.7,
    "accuracyM": null,
    "recordedAt": "2026-12-06T12:00:00Z",
    "receivedAt": "2026-12-06T12:00:01Z"
  }
}
```

`location` is null for `NOT_SYNCED`, `NOT_ASSIGNED`, `NOT_IN_TRANSIT`,
`NO_LOCATION`, `COMPLETED`, and `UNAVAILABLE`. `STALE` retains the actual last
location when its recorded time is older than 120 seconds. Zero latitude or
longitude is valid. Local confirmed cancellations and cancelled sync state stop
GPS access. Admin checks the current Warehouse status and customer ownership
before returning an assigned active shipper's existing latest point. No tables,
GPS history, route prediction, or synthetic points are created.

Set `ADMIN_GPS_BASE_URL=http://localhost:8080` for a local Customer process. Docker
Compose defaults to `http://host.docker.internal:8080`; override any host-process
localhost URL when using Docker. Set `ADMIN_GPS_API_KEY` to the same private value
as Admin's `CUSTOMER_GPS_API_KEY`. Keep the key out of all `VITE_*` configuration.
A blank key disables GPS only: the application still starts and returns
`UNAVAILABLE`. Admin must also have its Warehouse bridge configured, a valid
shipment assignment, and an active assigned shipper with an existing GPS point.

Customer calls Admin's internal endpoint with the persisted customer ID and the
service key. It validates the echoed shipment code, customer ID, canonical status,
availability/location consistency, finite coordinate bounds, nonnegative nullable
accuracy, and timestamps (no more than 60 seconds ahead; recorded <= received).
Malformed responses, upstream errors, timeouts, and missing configuration produce
`UNAVAILABLE` with no coordinates. Requests use separate Admin configuration,
3-second connect/10-second request timeouts, no redirects, and a 64-KiB response
limit. The public tracking API never calls Admin GPS and has no GPS fields.

From `Customer-service`, verify Java 21 unit tests in order:

```powershell
mvn -f server/pom.xml clean install
mvn -f test/backend/pom.xml test
```

The unit suite uses mocked repositories and an ephemeral loopback HTTP server;
it does not query a live database or a running Admin/Warehouse deployment.

## Cấu hình và chạy thử GPS Customer

Luồng dữ liệu: Shipper gửi GPS → Kafka → Admin lưu vị trí mới nhất trong DB →
Customer backend kiểm tra chủ đơn → Admin kiểm tra phân công/trạng thái từ
Warehouse → Customer hiển thị bản đồ. Bản đồ là vị trí của **Shipper đang được
gán cho đơn**, không phải cảm biến GPS riêng gắn lên kiện hàng. Customer đọc API
mỗi 15 giây khi đang vận chuyển; không mở socket theo dõi toàn bộ đội giao hàng.

Thêm các biến dưới đây vào cấu hình backend đang dùng, rồi khởi động lại backend.
Các giá trị `<...>` là chỗ điền khóa riêng của nhóm, không phải khóa chạy thử.
Nếu chạy Java bằng terminal, phải nạp biến môi trường như hướng dẫn chạy Customer
hiện có; Spring không tự đọc file `.env` chỉ vì file đã tồn tại.

| Service | Biến | Giá trị khi chạy backend trực tiếp trên Windows |
| --- | --- | --- |
| Warehouse | `INTERNAL_API_KEY` | Giữ khóa nội bộ hiện có |
| Admin | `WAREHOUSE_BASE_URL` | `http://localhost:8082` |
| Admin | `WAREHOUSE_API_KEY` | Cùng khóa `INTERNAL_API_KEY` của Warehouse |
| Admin | `CUSTOMER_GPS_API_KEY` | `<khóa GPS riêng, khác khóa Warehouse>` |
| Customer | `ADMIN_GPS_BASE_URL` | `http://localhost:8080` |
| Customer | `ADMIN_GPS_API_KEY` | Cùng khóa `CUSTOMER_GPS_API_KEY` của Admin |

Customer backend tiếp tục dùng port `18080` để không trùng Admin `8080`.
Customer chạy Docker gọi Admin trên máy Windows thì đặt
`ADMIN_GPS_BASE_URL=http://host.docker.internal:8080`; `.env` đã đặt localhost
sẽ ghi đè giá trị mặc định Docker nên cần sửa biến này khi đổi cách chạy.
Các khóa trên không được đặt trong `VITE_*` hoặc frontend.

1. Chạy Warehouse, Kafka, Admin và Customer theo cấu hình hiện tại. Sau lần đầu
   cập nhật code frontend Customer, chạy `npm install` trong `Customer-service/client`
   để cài Leaflet, rồi `npm run dev` như trước.
2. Tạo đơn từ tài khoản Customer, đợi đồng bộ thành công sang Warehouse và lấy mã
   vận đơn. Chỉ đơn thuộc tài khoản này mới xem được GPS.
3. Đăng nhập Admin, mở trang tracking. Tại **Phân công kiện hàng Customer**, nhập
   mã vận đơn, chọn Shipper đang hoạt động rồi nhấn **Phân công**. Có thể đổi người
   giao khi đơn chưa kết thúc; thao tác không tự thay trạng thái vận chuyển.
4. Phía Warehouse thực hiện scan hợp lệ để đơn chuyển sang `IN_TRANSIT` hoặc
   `OUT_FOR_DELIVERY`. Phía Shipper bật chia sẻ GPS và cấp quyền vị trí trên
   trình duyệt. Đợi Kafka xử lý để có điểm GPS trong DB Admin.
5. Đăng nhập đúng Customer → danh sách vận đơn → chi tiết đơn. Thẻ **Vị trí vận đơn**
   hiển thị bản đồ, tọa độ và thời điểm GPS. Nếu nền bản đồ không tải được vẫn có
   tọa độ và liên kết OpenStreetMap; không tạo vị trí mặc định thay thế.
6. Sau `DELIVERED`, `RETURNED` hoặc `CANCELLED`, bản đồ bị ẩn và tự cập nhật dừng.
   GPS quá 120 giây hiện cảnh báo vị trí cũ. Lỗi kết nối ẩn điểm đã cache và kiểm
   tra lại sau 30 giây; không poll ở tab nền. HTTP 400/401/403/404/429 dừng poll tự
   động. Nút làm mới vẫn cho phép người dùng chủ động kiểm tra lại.

Tra cứu công khai bằng mã vận đơn vẫn chỉ có trạng thái/lịch sử, không có GPS.
Không cần migration, thêm bảng hay thêm cột. `shipments.shipper_id` phía Warehouse
được dùng lại **chỉ với `CUSTOMER_PARCEL`** để chứa Admin `users.user_id`; đơn
`ORDER` giữ nguyên cách hiểu ID hiện có. Không tự lấy ID ngẫu nhiên hay sao chép
đơn sang DB Admin. Các phân công CUSTOMER_PARCEL trước đây chưa có nguồn Admin
xác nhận cần được gán lại qua form này.

Chi tiết phía Admin: [Customer GPS bridge](../../admin-service/docs/customer-gps-bridge.md).
Cơ chế Kafka/retry/DLQ/socket/restart:
[GPS recovery](../../admin-service/docs/gps-recovery.md).
