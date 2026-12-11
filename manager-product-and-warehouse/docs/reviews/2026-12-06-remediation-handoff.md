# Kết quả sửa tích hợp Customer, Warehouse và Kafka

Phạm vi: thực hiện theo audit ngày 06/12/2026 và chỉ đạo bổ sung tính cước đơn giản,
không tạo thêm bảng. Báo cáo audit ban đầu là ảnh chụp trước sửa; tài liệu này mô tả
kết quả sau sửa. Không chạy migration hay thay dữ liệu thật trong lượt làm việc.

## API và luồng Customer

- Adapter dùng tám API Warehouse thật, `X-API-Key`, `Idempotency-Key`, payload snake_case
  và envelope `{success,message,data}`; kiểm tra code/key/owner thay vì tin dữ liệu trình duyệt.
- Customer cung cấp danh sách bưu cục và tracking công khai đã lọc thông tin riêng tư;
  frontend dùng ID bưu cục số, gửi DROP_OFF đúng payload, cập nhật trạng thái mỗi 15 giây
  khi đơn đang xử lý và dừng ở trạng thái kết thúc. Dashboard cập nhật mỗi phút,
  giới hạn đúng khách hàng/khoảng ngày, thể hiện unavailable khi Warehouse lỗi.
- ONLINE cần owner đã lưu; COUNTER có thể không có customer_id và gửi rõ creation_channel.
  Không gán khách giả; hash ONLINE mặc định giữ tương thích với dữ liệu idempotency cũ.
- Cước mặc định: `20000 + ceil(max(weightKg - 1, 0)) * 5000` VND.
  Ví dụ 0,5–1 kg: 20.000; 1,001–2 kg: 25.000; 2,001–3 kg: 30.000 VND.
  Server tính bằng BigDecimal, tính lại khi tạo và kiểm tra confirmedFee.
  Dùng lại cột MySQL Customer `shipments.shipping_fee DECIMAL(15,2)`; không thêm cột/bảng.
  Không tính khoảng cách hoặc phụ phí khác trong công thức này.

Hợp đồng/config đầy đủ: [Warehouse bridge và local pricing](../../../Customer-service/docs/warehouse-bridge-and-local-pricing.md).

## Nghiệp vụ và database

- Scan ORDER lưu warehouse hiệu lực; giới hạn page size tối đa 100.
- Gỡ vai trò Shipper không xóa tài khoản còn vai trò Admin; chặn tự vô hiệu hóa.
- Admin dùng `shipment_admin` với `DB_SCHEMA_MODE=standalone`. Connect kiểm tra schema
  trước khi công bố pool; Migrate/Seed kiểm tra lại. Không hỗ trợ đưa GORM Admin lên
  schema Warehouse `dc_post`, kể cả khi đổi tên database để bỏ kiểm tra tên.
- Migration Warehouse `000005_lookup_indexes` chỉ thêm index truy vấn và bỏ index
  trùng unique key; có rollback, không có bảng/FK/CHECK mới. Chưa áp dụng vào DB thật.
  Index thường có thể khóa ghi khi tạo; xem [migration notes](../../migrations/README.md).
  Chưa có EXPLAIN trên dữ liệu đại diện nên chưa khẳng định mức tăng throughput.

## Kafka/GPS

- GPS frontend gửi tối thiểu cách nhau 15 giây, không gửi chồng request.
- Producer đợi broker xác nhận; consumer persist DB trước commit, retry có backoff
  và context hủy. Dữ liệu trùng/cũ không ghi đè vị trí mới.
- Poison event được đưa DLQ trước commit; socket chậm có queue giới hạn và được ngắt
  riêng, không chặn các socket khác. Có kiểm tra lại quyền, thời hạn kết nối và shutdown.
- DLQ giữ raw bytes, metadata header giới hạn để tránh tăng kích thước do base64;
  cần chừa headroom cho header khi nhận bản tin từ bên ngoài API sát giới hạn broker.
  API GPS giới hạn body 16 KiB và các DB query phục vụ tracking có deadline/hủy theo request.
- WebSocket gửi `tracking.ready` sau khi đăng ký nhận event; frontend chỉ lấy snapshot
  sau tín hiệu này rồi ghép với sự kiện theo timestamp, đóng khoảng trống lúc reconnect.
- Kafka có named volume; consumer group ổn định, mỗi instance có ID riêng để fan-out
  tới socket của chính instance đó. Ticket WebSocket trong memory cần session affinity
  nếu chạy nhiều instance. Một broker và volume không phải cơ chế HA/backup.

Review độc lập đã đóng bốn lỗi: DLQ phình kích thước, DB query không có deadline,
snapshot trước lúc đăng ký WebSocket, và timestamp khác độ chính xác PostgreSQL.
Upsert không thay đổi bản ghi sẽ đọc lại vị trí đã lưu trước khi commit/fanout;
kể cả Hub mới sau restart cũng không phát tọa độ khác database ở cùng timestamp.
Chi tiết RED→GREEN và kiểm thử cuối có trong
[progress ledger](../superpowers/plans/2026-12-06-audit-remediation-progress.md).
Hướng dẫn vận hành/giới hạn: [GPS recovery](../../../admin-service/docs/gps-recovery.md).

## Chạy cấu hình mới

1. Cấu hình Customer `WAREHOUSE_BASE_URL` và `SHIPPING_BASE_URL` trỏ tới Warehouse.
   `WAREHOUSE_API_KEY` phải trùng `INTERNAL_API_KEY` của Warehouse; không đưa key vào VITE_*.
   Cước mặc định dùng `PRICING_MODE=LOCAL`, không cần `/dev/pricing/quote`.
2. Giữ Admin ở database riêng; không dùng chung schema với Warehouse.
3. Áp dụng migration 000005 theo quy trình migration Warehouse sau khi kiểm tra
   index/lock và backup của môi trường triển khai. Không sửa migration cũ đã áp dụng.
4. Giữ Kafka volume và instance ID khi khởi động lại; xem tài liệu GPS trước khi scale.

## Kiểm chứng và giới hạn

| Kiểm tra | Kết quả cuối |
| --- | --- |
| Customer server Maven install | PASS |
| Customer backend unit suite | 162 PASS, 0 lỗi, 0 skip |
| Warehouse `go test ./... -count=1` | PASS |
| Admin `go test ./... -count=1` sau canonical fix | PASS |
| Customer frontend tests | 7/7 PASS |
| Warehouse frontend tests | 49/49 PASS |
| Admin frontend tests | 4/4 PASS |
| Production build cả ba frontend | PASS |
| `docker compose config --quiet` cả ba stack | PASS |
| `git diff --check` | PASS |

Node/Go/Maven tests chạy trên source cuối; riêng Admin frontend không thay đổi sau
canonical backend fix nên giữ kết quả build/test đã PASS. Warehouse frontend test/build
và Admin build cần cho phép esbuild tạo tiến trình con ngoài sandbox Windows;
lỗi EPERM ban đầu không phải lỗi source. Go dùng bản portable 1.25.5 đã đối chiếu SHA256.

Docker Desktop engine hiện không chạy; không thể kiểm thử PostgreSQL/MySQL/Kafka sống,
restart/fault/load hoặc trình duyệt E2E trong lượt này. Unit tests dùng test doubles
không chứng minh mọi tình huống quá tải đều đã xử lý. Chưa có số liệu công suất/p95/p99.
Kafka lưu GPS mới nhất tại Admin; Customer đã có bản đồ chi tiết vận đơn qua
API kiểm tra chủ đơn, phân công và trạng thái Warehouse. Xem
[cấu hình và chạy thử GPS Customer](../../../Customer-service/docs/customer-gps-tracking.md).
Customer cập nhật trạng thái và GPS bằng polling; không đăng ký socket toàn đội xe.

Worker tự tạo/đối soát hoàn tiền VNPay vẫn là phần chưa triển khai của dự án;
API lịch sử refund không đồng nghĩa đã hoàn tiền tự động. Không mở rộng nghiệp vụ
thanh toán hoặc tạo thêm bảng để che phần phụ thuộc này.
