# HỆ THỐNG QUẢN LÝ VẬN ĐƠN

Ứng dụng web hỗ trợ quản lý tài khoản, hồ sơ nhân viên vận chuyển và theo dõi quá trình giao hàng. Hệ thống gồm hai phân hệ chính **Admin** và **Shipper**. Phiên bản này bổ sung chức năng theo dõi vị trí GPS: thiết bị của Shipper gửi tọa độ đến Backend, Backend chuyển tiếp qua **Apache Kafka**, lưu vị trí mới nhất vào **PostgreSQL** và cập nhật bản đồ Admin thông qua **WebSocket**.

> **Phạm vi đồ án:** Tập trung vào quản lý nhân viên vận chuyển, quản lý tài khoản/vai trò và theo dõi vị trí giao hàng. Các nghiệp vụ Shop, kho, tiếp nhận/điều phối vận đơn và báo cáo vận hành không được mở rộng trong phân hệ Admin của phiên bản này.

---

## 1. Chức năng hệ thống

### 1.1. Phân hệ Admin

- Đăng nhập và xem trang tổng quan.
- Quản lý tài khoản người dùng: tạo, cập nhật thông tin, khóa và mở khóa tài khoản.
- Quản lý hồ sơ nhân viên vận chuyển: thông tin cá nhân, khu vực phụ trách, phương tiện và ghi chú.
- Quản lý và kiểm tra hai vai trò **Admin** và **Shipper**.
- Xem vị trí GPS mới nhất của nhân viên vận chuyển trên bản đồ.
- Nhận cập nhật vị trí trực tiếp qua WebSocket.

### 1.2. Phân hệ Shipper

- Đăng nhập bằng tài khoản do Admin cấp.
- Xem và cập nhật thông tin hồ sơ cá nhân theo quyền được cấp.
- Chỉ xem các vận đơn được phân công cho tài khoản đang đăng nhập.
- Cập nhật quá trình giao hàng: xác nhận lấy hàng, bắt đầu giao, xác nhận giao thành công hoặc giao thất bại.
- Khi xác nhận giao thất bại, nhập lý do theo yêu cầu nghiệp vụ.
- Chủ động bật hoặc tắt chia sẻ vị trí tại trang **Chia sẻ vị trí GPS**.

### 1.3. Phạm vi chưa triển khai

Các chức năng quản lý Shop, quản lý kho, tiếp nhận/điều phối vận đơn và báo cáo vận hành không thuộc phạm vi mở rộng của phân hệ Admin trong phiên bản này. Các bảng nghiệp vụ liên quan vẫn được giữ trong cơ sở dữ liệu nhằm bảo toàn dữ liệu, khóa ngoại và khả năng liên kết với luồng giao hàng hiện có.

---

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | React, TypeScript, Vite, Ant Design |
| Bản đồ | Leaflet, React-Leaflet, OpenStreetMap |
| Backend | Go 1.22+, Gin, GORM |
| Xác thực và bảo mật | JWT, bcrypt |
| Truyền dữ liệu GPS | Apache Kafka (KRaft), kafka-go |
| Cập nhật vị trí trực tiếp | WebSocket |
| Cơ sở dữ liệu | PostgreSQL 16 |
| Công cụ quản trị CSDL | pgAdmin 4 |
| Môi trường chạy Kafka | Docker Desktop, Docker Compose |

---

## 3. Kiến trúc tổng thể và luồng GPS

```text
Laptop Windows của Shipper
  Trình duyệt lấy vị trí bằng Geolocation API
                  |
                  | POST /api/v1/shipper/location (JWT)
                  v
          Backend Go + Gin
             Kafka Producer
                  |
                  | Topic: shipper-gps
                  v
             Apache Kafka
                  |
                  | Kafka Consumer (Go)
                  v
          PostgreSQL - shipper_locations
                  |
          +-------+----------------+
          |                        |
          v                        v
     REST API lấy vị trí       WebSocket phát vị trí mới
          |                        |
          +-----------+------------+
                      |
                      v
              Bản đồ Admin
           React + Leaflet + OSM
                Máy cùng Wi-Fi
```

Nguyên tắc xử lý dữ liệu:

- Trình duyệt Shipper không kết nối trực tiếp với Kafka. Trình duyệt gửi tọa độ đến Backend qua API có xác thực JWT.
- Backend xác định người dùng từ JWT; không sử dụng `shipper_user_id` do trình duyệt tự khai báo làm căn cứ phân quyền.
- Backend gửi sự kiện vị trí vào Kafka với topic `shipper-gps`.
- Kafka Consumer đọc sự kiện, cập nhật vị trí mới nhất vào PostgreSQL và phát thông tin đến các kết nối WebSocket đang theo dõi.
- Mỗi Shipper chỉ lưu một bản ghi vị trí mới nhất trong bảng `shipper_locations`, tránh tạo một bản ghi mới trong cơ sở dữ liệu cho mỗi lần trình duyệt gửi GPS.
- Kafka message sử dụng `user_id` làm key để các sự kiện của cùng một Shipper được đưa vào cùng partition.
- Bản đồ nền sử dụng OpenStreetMap; cần kết nối Internet để tải bản đồ nền. Backend, Kafka và PostgreSQL vẫn có thể chạy nội bộ trên laptop trong mạng Wi-Fi.

---

## 4. Cấu trúc thư mục

```text
admin-service/
├── backend/
│   ├── cmd/
│   │   └── server/
│   ├── internal/
│   │   ├── database/
│   │   ├── handlers/
│   │   ├── middleware/
│   │   ├── models/
│   │   └── tracking/
│   ├── .env.example
│   ├── go.mod
│   └── go.sum
├── database/
│   └── ERD_MAPPING.md
├── frontend/
│   ├── public/
│   │   ├── ptit-campus-gate.webp
│   │   ├── ptit-logo-transparent.png
│   │   └── ptit-logo-watermark.png
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   └── vite.config.ts
├── docker-compose.yml
├── setup-local.ps1
├── .gitignore
└── README.md
```

> Cấu trúc trên mô tả các thành phần chính. Một số tệp có thể thay đổi theo phiên bản mã nguồn thực tế.

---

## 5. Yêu cầu môi trường

Cài đặt các công cụ sau trước khi chạy dự án:

- Go 1.22 trở lên.
- Node.js 20 trở lên và npm.
- PostgreSQL 16.
- pgAdmin 4.
- Docker Desktop.
- Visual Studio Code (khuyến nghị).

### 5.1. Các cổng sử dụng

| Thành phần | Máy chạy | Địa chỉ/cổng |
|---|---|---|
| PostgreSQL 16 | Laptop chạy Backend | `localhost:5432` |
| pgAdmin 4 | Laptop chạy Backend | Kết nối PostgreSQL `localhost:5432` |
| Kafka | Laptop chạy Backend (Docker) | `localhost:9092` |
| Backend Go | Laptop chạy Backend | `0.0.0.0:8080` |
| Frontend Vite | Laptop chạy Backend | `0.0.0.0:5173` |
| Trang chia sẻ GPS | Laptop Shipper | `http://localhost:5173/delivery/location` |
| Bản đồ theo dõi | Máy Admin cùng Wi-Fi | `http://<IP-LAN-LAPTOP>:5173/tracking` |

**Lưu ý về PostgreSQL:** `docker-compose.yml` chỉ dùng để chạy Kafka. PostgreSQL 16 được cài trực tiếp trên Windows và tiếp tục sử dụng cổng `5432`. Không cần khởi chạy thêm PostgreSQL container, tránh xung đột cổng và nhầm lẫn dữ liệu.

---

## 6. Cài đặt và cấu hình lần đầu

### 6.1. Giải nén dự án

Giải nén mã nguồn và mở thư mục gốc `admin-service` bằng Visual Studio Code.

Trong VS Code, chọn **Terminal → New Terminal**. Đảm bảo Terminal đang đứng tại thư mục gốc dự án trước khi chạy các lệnh ở phần tiếp theo.

### 6.2. Kiểm tra PostgreSQL và tạo database

Mở pgAdmin 4, kết nối đến PostgreSQL 16 với thông tin:

| Trường | Giá trị |
|---|---|
| Host | `localhost` |
| Port | `5432` |
| Maintenance database | `postgres` |
| Username | `postgres` |
| Password | Mật khẩu PostgreSQL đã đặt trên máy |

Database ứng dụng có tên `shipment_admin`.

- Nếu database `shipment_admin` đã tồn tại và đang chứa dữ liệu, **giữ nguyên database, không xóa và không tạo lại**.
- Nếu database chưa tồn tại, nhấn chuột phải **Databases → Create → Database**, nhập tên `shipment_admin`, Owner là `postgres`, sau đó nhấn Save.
- Backend sử dụng GORM AutoMigrate để tạo/cập nhật các bảng cần thiết khi khởi động.

### 6.3. Tạo file cấu hình Backend

Mở PowerShell tại thư mục gốc dự án và chạy:

```powershell
Copy-Item backend/.env.example backend/.env
notepad backend/.env
```

Nếu `backend/.env` đã tồn tại từ lần chạy trước, không sao chép đè. Hãy mở file hiện có và chỉ cập nhật các biến cần thiết.

Cấu hình tham khảo:

```env
APP_PORT=8080
APP_HOST=0.0.0.0
GIN_MODE=debug

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=MAT_KHAU_POSTGRESQL_CUA_BAN
DB_NAME=shipment_admin
DB_SSLMODE=disable

JWT_SECRET=KHOA_NGAU_NHIEN_IT_NHAT_32_KY_TU
JWT_EXPIRE_HOURS=4

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://IP_LAN_LAPTOP:5173

ADMIN_NAME=Đinh Viết Chiến
ADMIN_EMAIL=GMAIL_QUAN_TRI_CUA_BAN@gmail.com
ADMIN_PASSWORD=MAT_KHAU_ADMIN_CUA_BAN

KAFKA_BROKERS=localhost:9092
KAFKA_TOPIC=shipper-gps
KAFKA_GROUP_ID=shipment-gps-tracking
```

Thay các giá trị viết hoa bằng thông tin thực tế:

- `DB_PASSWORD`: mật khẩu của PostgreSQL 16.
- `JWT_SECRET`: chuỗi bí mật ngẫu nhiên, tối thiểu 32 ký tự. Giữ nguyên giá trị này giữa các lần chạy; không đưa lên GitHub.
- `ADMIN_EMAIL`: email quản trị viên chưa được sử dụng trong database.
- `ADMIN_PASSWORD`: mật khẩu khởi tạo tài khoản Admin theo yêu cầu kiểm tra của Backend.
- `IP_LAN_LAPTOP`: địa chỉ IPv4 của laptop chạy Backend, dùng khi máy khác truy cập qua Wi-Fi.

Sau khi sửa, lưu file bằng `Ctrl + S`.

**Nếu đã có file `.env`:** giữ lại các giá trị bí mật và thông tin database đang dùng. Không thay `DB_PASSWORD`, `JWT_SECRET` hoặc `ADMIN_PASSWORD` bằng giá trị mẫu nếu chưa có chủ đích thay đổi.

### 6.4. Cấu hình Frontend khi chạy qua mạng LAN

Kiểm tra `frontend/.env`. Nếu đang đặt:

```env
VITE_API_URL=http://127.0.0.1:8080/api/v1
```

hãy xóa dòng đó hoặc để trống khi cần máy khác truy cập Frontend qua IP LAN của laptop chạy Backend. Frontend sẽ sử dụng hostname hiện tại để gọi API.

### 6.5. Bảo vệ thông tin cấu hình

Không đưa các file sau lên GitHub:

- `backend/.env`
- `frontend/.env`
- Mật khẩu PostgreSQL.
- Mật khẩu Admin.
- JWT secret.

Các file `.env` cần được loại trừ trong `.gitignore`.

---

## 7. Khởi động hệ thống

Nên khởi động theo thứ tự: **PostgreSQL → Kafka → Backend → Frontend**.

### 7.1. Khởi động PostgreSQL

Mở Services trên Windows hoặc pgAdmin để xác nhận dịch vụ PostgreSQL 16 đang chạy. Kiểm tra database `shipment_admin` có thể kết nối được.

### 7.2. Khởi động Kafka

Mở Terminal tại thư mục gốc `admin-service`:

```powershell
docker compose up -d kafka
docker compose ps
```

Tạo topic GPS nếu chưa có:

```powershell
docker exec shipment-kafka /opt/kafka/bin/kafka-topics.sh --create --if-not-exists --topic shipper-gps --bootstrap-server localhost:9092 --partitions 1 --replication-factor 1
```

Kiểm tra topic:

```powershell
docker exec shipment-kafka /opt/kafka/bin/kafka-topics.sh --list --bootstrap-server localhost:9092
```

Kết quả cần có:

```text
shipper-gps
```

Kafka chạy trong Docker, còn Backend Go chạy trên Windows và kết nối đến broker qua `localhost:9092`.

Khi không cần demo, có thể dừng Kafka bằng:

```powershell
docker compose stop kafka
```

Việc dừng Kafka không xóa các vị trí mới nhất đã được lưu trong PostgreSQL.

### 7.3. Chạy Backend

Mở Terminal thứ nhất tại thư mục gốc dự án:

```powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Khi khởi động, Backend thực hiện:

- Đọc cấu hình từ `backend/.env`.
- Kết nối PostgreSQL.
- Tự động migrate các bảng cần thiết.
- Khởi tạo dữ liệu vai trò và tài khoản Admin ban đầu nếu chưa tồn tại.
- Khởi động API và tiến trình Kafka Consumer phục vụ GPS.

Kiểm tra API bằng trình duyệt:

```text
http://localhost:8080/health
```

Kết quả mong đợi:

```json
{
  "status": "ok",
  "service": "shipment-admin-api"
}
```

Giữ Terminal Backend hoạt động trong suốt quá trình sử dụng.

### 7.4. Chạy Frontend

Mở Terminal thứ hai tại thư mục gốc dự án:

```powershell
cd frontend
npm install
npm run build
npm run dev
```

Khi Vite khởi động thành công, truy cập:

```text
http://localhost:5173
```

Giữ Terminal Frontend hoạt động trong suốt quá trình demo.

---

## 8. Kết nối hai máy trong cùng mạng Wi-Fi

Mô hình demo sử dụng laptop chạy Backend làm máy chủ local; máy còn lại truy cập giao diện Admin để xem bản đồ.

### 8.1. Lấy địa chỉ IPv4 của laptop chạy Backend

Trên laptop chạy Backend, mở PowerShell:

```powershell
ipconfig
```

Tìm mục **IPv4 Address** trong adapter Wi-Fi đang sử dụng. Ví dụ:

```text
192.168.1.25
```

Đây chỉ là địa chỉ ví dụ; hãy sử dụng IP thực tế trên máy.

### 8.2. Cập nhật CORS

Trong `backend/.env`, thêm IP vừa tìm được vào `CORS_ORIGINS`.

Ví dụ:

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.1.25:5173
```

Thay `192.168.1.25` bằng IP thật. Sau khi sửa `.env`, khởi động lại Backend.

### 8.3. Mở cổng trên Windows Firewall

Mở PowerShell bằng quyền **Run as Administrator** trên laptop chạy Backend:

```powershell
New-NetFirewallRule -DisplayName "Shipment Frontend LAN 5173" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -Profile Private

New-NetFirewallRule -DisplayName "Shipment Backend LAN 8080" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 -Profile Private
```

Đặt mạng Wi-Fi Windows ở chế độ **Private** khi phù hợp với mạng demo. Không cần mở cổng Kafka `9092` cho máy Admin vì chỉ Backend kết nối đến Kafka.

### 8.4. Truy cập từ hai máy

- **Laptop Shipper:** mở `http://localhost:5173/delivery/location`, đăng nhập tài khoản Shipper và bật chia sẻ GPS.
- **Máy Admin:** mở `http://<IP-LAN-LAPTOP>:5173/tracking`, đăng nhập tài khoản Admin để xem bản đồ.

Hai máy phải cùng mạng Wi-Fi. Nếu không truy cập được, kiểm tra IP, Firewall và cấu hình cách ly thiết bị (AP/client isolation) trên mạng.

**Lưu ý về quyền GPS:** Trình duyệt thường chỉ cho phép Geolocation trên HTTPS hoặc địa chỉ localhost. Vì vậy, laptop lấy GPS cần mở trang bằng `http://localhost:5173`, không dùng IP LAN để mở trang chia sẻ GPS qua HTTP.

---

## 9. Quy trình demo GPS

1. Khởi động PostgreSQL 16 trên Windows và kiểm tra database `shipment_admin`.
2. Khởi động Kafka bằng Docker; xác nhận topic `shipper-gps` tồn tại.
3. Chạy Backend Go và Frontend Vite trên laptop Shipper.
4. Trên laptop Shipper, mở `http://localhost:5173/delivery/location` và đăng nhập tài khoản Shipper.
5. Nhấn **Bắt đầu chia sẻ GPS** và chọn **Allow/Cho phép** khi trình duyệt yêu cầu quyền định vị.
6. Trên máy Admin cùng Wi-Fi, mở `http://<IP-LAN-LAPTOP>:5173/tracking` và đăng nhập tài khoản Admin.
7. Bản đồ nhận vị trí mới thông qua Kafka Consumer và WebSocket.
8. Khi kết thúc demo, nhấn **Dừng chia sẻ GPS** trên trang Shipper.

### Lưu ý khi lấy GPS bằng laptop Windows

Laptop thông thường không có bộ thu GPS chuyên dụng. Trình duyệt có thể sử dụng vị trí ước lượng từ Wi-Fi hoặc Windows Location Services; độ chính xác phụ thuộc thiết bị và môi trường.

Để demo:

- Bật **Location services** tại Windows Settings → Privacy & security → Location.
- Cấp quyền vị trí cho trình duyệt.
- Giữ tab chia sẻ GPS mở trong lúc demo.
- Có thể dùng Chrome DevTools → More tools → Sensors để mô phỏng tọa độ khi cần trình diễn.

---

## 10. API theo dõi GPS

Các API GPS bổ sung sử dụng tiền tố `/api/v1`.

| Method | Endpoint | Quyền truy cập | Chức năng |
|---|---|---|---|
| `POST` | `/shipper/location` | Shipper | Gửi tọa độ đã xác thực vào Kafka |
| `GET` | `/admin/tracking/locations` | Admin | Lấy danh sách vị trí mới nhất |
| `POST` | `/admin/tracking/ws-ticket` | Admin | Cấp vé WebSocket ngắn hạn, dùng một lần |
| `GET` | `/admin/tracking/ws?ticket=...` | Vé Admin một lần | Nhận vị trí GPS mới qua WebSocket |

### 10.1. Ví dụ message Kafka

Topic: `shipper-gps`

```json
{
  "event": "shipper.location.updated",
  "shipper_user_id": 17,
  "shipper_name": "Nguyen Van A",
  "vehicle_plate": "51A-12345",
  "area": "Quan 1",
  "latitude": 21.0285,
  "longitude": 105.8542,
  "accuracy_m": 8.5,
  "speed_mps": 3.2,
  "heading_deg": 90,
  "recorded_at": "2026-12-05T21:30:00+07:00",
  "received_at": "2026-12-05T21:30:01+07:00"
}
```

Các giá trị trong ví dụ chỉ minh họa cấu trúc message, không phải dữ liệu GPS thực tế.

---

## 11. Cơ sở dữ liệu và lưu vị trí GPS

PostgreSQL 16 tiếp tục chạy trên Windows tại cổng `5432`, sử dụng database `shipment_admin`.

GORM AutoMigrate bổ sung bảng:

### `shipper_locations`

Lưu vị trí mới nhất của mỗi tài khoản Shipper, gồm các thông tin chính:

- `user_id`: tài khoản Shipper.
- `latitude`, `longitude`: tọa độ.
- `accuracy`: độ chính xác vị trí.
- `speed`: tốc độ di chuyển nếu trình duyệt cung cấp.
- `heading`: hướng di chuyển nếu trình duyệt cung cấp.
- Thời điểm thiết bị ghi nhận và thời điểm Backend nhận dữ liệu.

Bảng này lưu vị trí mới nhất theo `user_id`, không tạo bản ghi lịch sử cho từng lần gửi GPS.

Các bảng nghiệp vụ vận đơn, giao nhận và lịch sử trạng thái hiện có tiếp tục được giữ. Đặc biệt, `shipments.shipper_id` tham chiếu `users.user_id`, không phải `shippers.shipper_id`.

Chi tiết ánh xạ các bảng và quan hệ được trình bày trong [`database/ERD_MAPPING.md`](database/ERD_MAPPING.md).

---

## 12. Một số lỗi thường gặp

| Hiện tượng | Nguyên nhân cần kiểm tra |
|---|---|
| Backend không kết nối PostgreSQL | PostgreSQL 16 chưa chạy; sai `DB_PORT`, `DB_PASSWORD` hoặc database |
| Báo database `shipment_admin` không tồn tại | Tạo database trong pgAdmin, Owner `postgres`; không xóa database cũ |
| Backend báo thiếu `JWT_SECRET` | Kiểm tra `backend/.env`; secret phải có ít nhất 32 ký tự |
| Kafka không kết nối | Kiểm tra `docker compose ps`, `docker logs shipment-kafka` và cổng `9092` |
| GPS không được hỗ trợ | Mở trang GPS bằng `http://localhost:5173`, cấp quyền Location |
| GPS trả lỗi 503 | Kafka phải hoạt động, topic `shipper-gps` phải tồn tại và cấu hình broker chính xác |
| Máy Admin không mở được Frontend | Kiểm tra IP laptop, hai máy cùng Wi-Fi, Vite lắng nghe `0.0.0.0` và Firewall |
| API bị lỗi CORS | Bổ sung đúng origin `http://<IP-LAN>:5173` vào `CORS_ORIGINS`, sau đó khởi động lại Backend |
| Bản đồ chưa có marker | Kiểm tra Shipper đã bật GPS, Backend nhận được request và Kafka Consumer đọc được topic |
| Bản đồ nền trống | Kiểm tra Internet vì tile OpenStreetMap được tải trực tuyến |
| Frontend báo thiếu script `build` | Kiểm tra `frontend/package.json` có khai báo script `build` và các file cấu hình Vite/TypeScript |

---

## 13. Bảo toàn các chức năng hiện có

Phần GPS được bổ sung bằng API và trang chức năng riêng. Các chức năng hiện có tiếp tục được sử dụng:

- Đăng nhập và xác thực tài khoản.
- Quản lý tài khoản Admin/Shipper.
- Quản lý hồ sơ nhân viên vận chuyển.
- Quản lý vai trò.
- Xem hồ sơ cá nhân Shipper.
- Xem danh sách vận đơn được phân công.
- Cập nhật trạng thái giao hàng và lịch sử thao tác.

Việc bổ sung theo dõi GPS không làm thay đổi nguyên tắc phân quyền Shipper hoặc quy trình trạng thái vận đơn hiện có.

---

## 14. Thông tin đồ án

**Tên đồ án:** HỆ THỐNG QUẢN LÝ VẬN ĐƠN

- **Frontend:** React, TypeScript, Vite, Ant Design, Leaflet.
- **Backend:** Go, Gin, GORM, JWT.
- **Streaming:** Apache Kafka, WebSocket.
- **Database:** PostgreSQL 16.

**Mục tiêu:** Xây dựng hệ thống hỗ trợ quản lý tài khoản và nhân viên vận chuyển, đồng thời ứng dụng Kafka và WebSocket để truyền, xử lý và hiển thị vị trí GPS của Shipper theo thời gian thực trong môi trường chạy local.