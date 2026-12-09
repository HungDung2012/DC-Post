> Ownership update (2026-12-07): Admin owns only staff identity, Shipper profiles,
> and latest GPS. Canonical Customer parcels and Warehouse operations are read or
> changed through authenticated HTTP APIs. See [the current ownership and upgrade
> guide](backend/DATABASE_OWNERSHIP.md) before starting this version against an
> existing database. Legacy descriptions of local shipment/customer tables below
> are superseded by that guide. No Customer schema migration is required.

# HỆ THỐNG QUẢN LÝ VẬN ĐƠN
### SHIPMENT MANAGEMENT & REAL-TIME DELIVERY TRACKING

GPS persistence, reconnect recovery, retry behavior and per-instance Kafka setup:
[GPS delivery and recovery](docs/gps-recovery.md).

Hệ thống quản lý vận đơn và theo dõi quá trình giao hàng theo thời gian thực, được xây dựng nhằm hỗ trợ quản trị tài khoản, quản lý nhân viên vận chuyển, theo dõi trạng thái giao hàng và giám sát vị trí Shipper thông qua công nghệ GPS và Apache Kafka.

Hệ thống được thiết kế theo mô hình Client – Server, gồm hai phân hệ chính: **Admin** và **Shipper**. Dữ liệu GPS được truyền qua Kafka, xử lý bởi Backend Go, lưu trữ trong PostgreSQL và cập nhật trực tiếp lên bản đồ quản trị thông qua WebSocket.

---

## MỤC LỤC

1. [Tổng quan dự án](#1-tổng-quan-dự-án)
2. [Phạm vi chức năng](#2-phạm-vi-chức-năng)
3. [Kiến trúc hệ thống](#3-kiến-trúc-hệ-thống)
4. [Công nghệ sử dụng](#4-công-nghệ-sử-dụng)
5. [Mô hình triển khai và phân bổ cổng](#5-mô-hình-triển-khai-và-phân-bổ-cổng)
6. [Yêu cầu môi trường](#6-yêu-cầu-môi-trường)
7. [Cài đặt và cấu hình](#7-cài-đặt-và-cấu-hình)
8. [Khởi động Apache Kafka](#8-khởi-động-apache-kafka)
9. [Khởi chạy hệ thống](#9-khởi-chạy-hệ-thống)
10. [Kết nối mạng LAN giữa hai máy tính](#10-kết-nối-mạng-lan-giữa-hai-máy-tính)
11. [Quy trình theo dõi GPS thời gian thực](#11-quy-trình-theo-dõi-gps-thời-gian-thực)
12. [Thiết kế API](#12-thiết-kế-api)
13. [Thiết kế cơ sở dữ liệu GPS](#13-thiết-kế-cơ-sở-dữ-liệu-gps)
14. [Bảo mật và kiểm soát truy cập](#14-bảo-mật-và-kiểm-soát-truy-cập)
15. [Kiểm thử và xử lý sự cố](#15-kiểm-thử-và-xử-lý-sự-cố)
16. [Phạm vi và định hướng phát triển](#16-phạm-vi-và-định-hướng-phát-triển)

---

## 1. TỔNG QUAN DỰ ÁN

### 1.1. Giới thiệu

Hệ thống Quản lý Vận đơn được phát triển để hỗ trợ quản lý nhân viên vận chuyển và theo dõi quá trình giao hàng trong một nền tảng thống nhất.

Bên cạnh các nghiệp vụ quản lý tài khoản và vận đơn, hệ thống tích hợp chức năng định vị GPS nhằm cập nhật vị trí của nhân viên vận chuyển trong quá trình thực hiện nhiệm vụ.

Thông qua Apache Kafka, dữ liệu vị trí được truyền và xử lý theo cơ chế bất đồng bộ, giúp Backend tiếp nhận thông tin GPS, lưu trữ vị trí mới nhất và phân phối dữ liệu đến giao diện bản đồ quản trị.

### 1.2. Mục tiêu

- Xây dựng hệ thống quản lý tài khoản và nhân viên vận chuyển tập trung.
- Phân quyền rõ ràng giữa Quản trị viên và Nhân viên vận chuyển.
- Hỗ trợ Shipper theo dõi và cập nhật trạng thái các đơn hàng được phân công.
- Thu thập tọa độ GPS từ thiết bị của Shipper.
- Sử dụng Apache Kafka để truyền tải dữ liệu vị trí.
- Hiển thị vị trí Shipper trên bản đồ Admin theo thời gian thực.
- Đảm bảo dữ liệu được lưu trữ tập trung trong PostgreSQL.

### 1.3. Mô hình hoạt động

Hệ thống gồm hai nhóm người dùng:

| Vai trò | Chức năng chính |
|---|---|
| Admin | Quản lý tài khoản, hồ sơ nhân viên, phân quyền và theo dõi vị trí GPS |
| Shipper | Quản lý hồ sơ cá nhân, xem đơn được phân công, cập nhật trạng thái giao hàng và chia sẻ GPS |

---

## 2. PHẠM VI CHỨC NĂNG

### 2.1. Phân hệ Admin

**Quản lý tổng quan**
- Đăng nhập và xác thực tài khoản.
- Xem thống kê tài khoản và nhân viên vận chuyển.
- Theo dõi tình trạng hoạt động của các tài khoản.

**Quản lý tài khoản**
- Thêm tài khoản mới.
- Cập nhật thông tin người dùng.
- Khóa hoặc kích hoạt tài khoản.
- Quản lý vai trò Admin và Shipper.

**Quản lý nhân viên vận chuyển**
- Tạo tài khoản và hồ sơ Shipper.
- Quản lý họ tên, email, số điện thoại, địa chỉ.
- Quản lý khu vực phụ trách và phương tiện vận chuyển.
- Lưu thông tin CCCD/CMND không bắt buộc và ghi chú.
- Cập nhật trạng thái hoạt động của nhân viên.

**Theo dõi vận chuyển**
- Hiển thị bản đồ vị trí Shipper.
- Tiếp nhận dữ liệu GPS mới nhất.
- Cập nhật vị trí trực tiếp qua WebSocket.
- Hiển thị thông tin nhân viên và phương tiện tương ứng.

### 2.2. Phân hệ Shipper

**Quản lý hồ sơ cá nhân**
- Xem thông tin cá nhân.
- Cập nhật thông tin hồ sơ được phép chỉnh sửa.
- Không được tự thay đổi email đăng nhập, vai trò hoặc trạng thái tài khoản.

**Quản lý giao hàng**
- Xem danh sách vận đơn được phân công cho tài khoản đang đăng nhập.
- Xác nhận đã lấy hàng.
- Cập nhật trạng thái đang giao hàng.
- Xác nhận giao hàng thành công.
- Xác nhận giao hàng thất bại và bắt buộc nhập lý do.

**Chia sẻ vị trí GPS**
- Chủ động bắt đầu chia sẻ vị trí.
- Chủ động dừng chia sẻ vị trí.
- Lấy tọa độ thông qua Geolocation API của trình duyệt.
- Gửi dữ liệu vị trí về Backend theo chu kỳ.
- Theo dõi trạng thái chia sẻ vị trí.

### 2.3. Giới hạn phạm vi

Phiên bản này tập trung vào quản lý nhân viên vận chuyển và theo dõi giao hàng.

Không mở rộng chức năng quản lý Shop, quản lý kho, tiếp nhận và điều phối vận đơn hoặc báo cáo vận hành trong phân hệ Admin.

Các bảng nghiệp vụ hiện có vẫn được giữ lại nhằm bảo toàn dữ liệu, khóa ngoại và các quan hệ phục vụ quá trình giao hàng.

---

## 3. KIẾN TRÚC HỆ THỐNG

### 3.1. Kiến trúc tổng thể

Hệ thống sử dụng kiến trúc phân lớp, trong đó Frontend đảm nhiệm giao diện tương tác, Backend xử lý nghiệp vụ, PostgreSQL lưu trữ dữ liệu và Kafka đảm nhiệm truyền tải dữ liệu GPS.

```text
                 HỆ THỐNG QUẢN LÝ VẬN ĐƠN
                              |
              +---------------+---------------+
              |                               |
          ADMIN PORTAL                   SHIPPER PORTAL
              |                               |
       React + TypeScript              React + TypeScript
              |                               |
       Theo dõi bản đồ                 Chia sẻ GPS
              |                               |
              +---------------+---------------+
                              |
                         BACKEND GO
                         Gin Framework
                              |
              +---------------+---------------+
              |               |               |
          REST API        WebSocket       JWT Auth
              |
       +------+----------------------+
       |                             |
   PostgreSQL                   Kafka Producer
       |                             |
   Lưu dữ liệu                  Apache Kafka
   nghiệp vụ                         |
                              Kafka Consumer
                                     |
                              PostgreSQL
                                     |
                               WebSocket
                                     |
                              ADMIN MAP
```

### 3.2. Luồng truyền dữ liệu GPS

```text
Laptop Windows của Shipper
          |
          v
Browser Geolocation API
          |
          | Lấy tọa độ GPS
          v
POST /api/v1/shipper/location
          |
          v
Backend Go + Gin
          |
          | Kafka Producer
          v
Apache Kafka
Topic: shipper-gps
          |
          | Kafka Consumer
          v
Backend Go
          |
          +----------------------+
          |                      |
          v                      v
     PostgreSQL              WebSocket
   shipper_locations              |
                                  v
                          Admin Tracking Map
                           React + Leaflet
```

### 3.3. Nguyên tắc xử lý GPS

- Trình duyệt không kết nối trực tiếp với Kafka.
- Backend xác thực JWT trước khi tiếp nhận dữ liệu GPS.
- `user_id` được xác định từ JWT, không tin `shipper_user_id` do trình duyệt gửi lên.
- Kafka sử dụng `user_id` làm message key.
- Kafka Consumer tiếp nhận dữ liệu và cập nhật vị trí mới nhất vào PostgreSQL.
- WebSocket phân phối vị trí mới đến giao diện Admin.
- REST API cung cấp dữ liệu vị trí ban đầu khi Admin mở bản đồ.

Mỗi Shipper chỉ có một bản ghi vị trí mới nhất trong bảng `shipper_locations`. Hệ thống không ghi một bản ghi PostgreSQL cho mỗi lần cập nhật GPS nhằm hạn chế tăng dung lượng dữ liệu không cần thiết.

---

## 4. CÔNG NGHỆ SỬ DỤNG

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| Frontend | React | Xây dựng giao diện |
| Ngôn ngữ Frontend | TypeScript | Kiểm soát kiểu dữ liệu |
| Build Tool | Vite | Phát triển và đóng gói ứng dụng |
| UI Framework | Ant Design | Thiết kế giao diện |
| Map | Leaflet | Hiển thị bản đồ |
| Map Data | OpenStreetMap | Cung cấp dữ liệu bản đồ nền |
| Backend | Go | Xử lý nghiệp vụ |
| Web Framework | Gin | Xây dựng REST API |
| ORM | GORM | Tương tác cơ sở dữ liệu |
| Authentication | JWT | Xác thực người dùng |
| Password Security | bcrypt | Mã hóa mật khẩu |
| Message Broker | Apache Kafka | Truyền tải dữ liệu GPS |
| Kafka Client | kafka-go | Kết nối Kafka với Go |
| Real-time | WebSocket | Cập nhật vị trí trực tiếp |
| Database | PostgreSQL 16 | Lưu trữ dữ liệu |
| Database Management | pgAdmin 4 | Quản trị cơ sở dữ liệu |
| Container | Docker Compose | Khởi chạy Kafka |

---

## 5. MÔ HÌNH TRIỂN KHAI VÀ PHÂN BỔ CỔNG

Hệ thống được triển khai theo mô hình Local Network. Laptop Chiến chạy PostgreSQL, Kafka, Backend và Frontend. Máy Dũng kết nối cùng mạng Wi-Fi để truy cập giao diện Admin và theo dõi bản đồ.

| Thành phần | Thiết bị | Địa chỉ |
|---|---|---|
| PostgreSQL 16 | Laptop Chiến | localhost:5432 |
| pgAdmin 4 | Laptop Chiến | localhost:5432 |
| Apache Kafka | Docker trên laptop Chiến | localhost:9092 |
| Backend Go | Laptop Chiến | 0.0.0.0:8080 |
| Frontend Vite | Laptop Chiến | 0.0.0.0:5173 |
| Shipper GPS | Laptop Chiến | localhost:5173/delivery/location |
| Admin Tracking | Máy Dũng | 192.168.2.47:5173/tracking |

**Lưu ý quan trọng:**

- PostgreSQL 16 tiếp tục chạy trực tiếp trên Windows tại cổng 5432.
- Docker Compose chỉ khởi chạy Kafka, không khởi chạy thêm PostgreSQL.
- Backend kết nối Kafka qua `localhost:9092`.
- Máy Dũng truy cập Frontend và Backend thông qua IP LAN của laptop Chiến.
- Không cần mở cổng Kafka 9092 hoặc PostgreSQL 5432 cho máy Dũng.

---

## 6. YÊU CẦU MÔI TRƯỜNG

Trước khi chạy dự án, cần chuẩn bị:

| Phần mềm | Phiên bản |
|---|---|
| Go | 1.22 trở lên |
| Node.js | 20 trở lên |
| npm | Đi kèm Node.js |
| PostgreSQL | 16 |
| pgAdmin | 4 |
| Docker Desktop | Phiên bản hỗ trợ Docker Compose |
| Visual Studio Code | Khuyến nghị |
| Trình duyệt | Google Chrome hoặc Microsoft Edge |

Hệ điều hành triển khai: Windows 10/11.

Máy tính dùng để chạy GPS cần bật dịch vụ định vị và cho phép trình duyệt truy cập vị trí.

---

## 7. CÀI ĐẶT VÀ CẤU HÌNH

### 7.1. Giải nén dự án

Giải nén file `admin-service.zip`.

Mở thư mục `admin-service` bằng Visual Studio Code.

Cấu trúc chính:

```text
admin-service/
│
├── backend/
│   ├── cmd/
│   │   └── server/
│   ├── internal/
│   │   ├── database/
│   │   ├── handlers/
│   │   ├── middleware/
│   │   └── models/
│   ├── .env.example
│   └── go.mod
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   └── pages/
│   ├── .env.example
│   └── package.json
│
├── database/
│   └── ERD_MAPPING.md
│
├── docker-compose.yml
├── setup-local.ps1
└── README.md
```

### 7.2. Kiểm tra PostgreSQL

Khởi động dịch vụ PostgreSQL 16 trên Windows.

Mở pgAdmin 4 và kết nối:

| Thuộc tính | Giá trị |
|---|---|
| Host | localhost |
| Port | 5432 |
| Username | postgres |
| Maintenance Database | postgres |
| Password | Mật khẩu PostgreSQL đã thiết lập |

Database sử dụng:

```text
shipment_admin
```

Nếu database đã tồn tại và đang chứa dữ liệu, giữ nguyên database hiện tại, không xóa hoặc tạo lại.

Nếu chưa tồn tại, tạo database `shipment_admin` với Owner là `postgres`.

### 7.3. Tạo file cấu hình Backend

Mở PowerShell tại thư mục gốc dự án:

```powershell
Copy-Item backend/.env.example backend/.env
```

Nếu `backend/.env` đã tồn tại, không chạy lệnh sao chép để tránh ghi đè cấu hình cũ.

Mở file:

```powershell
notepad backend/.env
```

Cấu hình:

```env
APP_PORT=8080
APP_HOST=0.0.0.0
GIN_MODE=debug

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=MAT_KHAU_POSTGRESQL
DB_NAME=shipment_admin
DB_SSLMODE=disable

JWT_SECRET=KHOA_BAO_MAT_NGAU_NHIEN_TOI_THIEU_32_KY_TU
JWT_EXPIRE_HOURS=4

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.2.47:5173

ADMIN_NAME=Đinh Viết Chiến
ADMIN_EMAIL=ten@gmail.com
ADMIN_PASSWORD=MAT_KHAU_ADMIN

KAFKA_BROKERS=localhost:9092
KAFKA_TOPIC=shipper-gps
KAFKA_GROUP_ID=shipment-gps-tracking
```

Thay các giá trị mẫu bằng thông tin thực tế.

**Giải thích các biến quan trọng:**

| Biến | Ý nghĩa |
|---|---|
| DB_PASSWORD | Mật khẩu tài khoản PostgreSQL |
| JWT_SECRET | Khóa bảo mật dùng để ký JWT |
| ADMIN_EMAIL | Email đăng nhập quản trị viên |
| ADMIN_PASSWORD | Mật khẩu khởi tạo Admin |
| KAFKA_BROKERS | Địa chỉ Kafka Broker |
| KAFKA_TOPIC | Tên topic nhận GPS |
| KAFKA_GROUP_ID | Nhóm Consumer Kafka |

Yêu cầu:

- `JWT_SECRET` phải là chuỗi ngẫu nhiên tối thiểu 32 ký tự.
- `ADMIN_PASSWORD` phải có độ dài tối thiểu 10 ký tự khi khởi tạo Admin lần đầu.
- Không sử dụng các giá trị mẫu làm mật khẩu thực tế.
- Không chia sẻ file `.env` chứa thông tin bí mật.

Nếu tài khoản Admin đã tồn tại trong database, thay đổi `ADMIN_PASSWORD` không tự động đặt lại mật khẩu của tài khoản đó.

### 7.4. Cấu hình Frontend

Nếu cần tạo file cấu hình lần đầu:

```powershell
Copy-Item frontend/.env.example frontend/.env
```

Trong `frontend/.env`, kiểm tra biến:

```env
VITE_API_URL=
```

Nếu đang có địa chỉ API cố định như `127.0.0.1`, hãy xóa giá trị đó hoặc để trống để Frontend sử dụng hostname hiện tại khi truy cập.

Điều này giúp máy Dũng gọi API qua IP LAN của laptop Chiến thay vì gọi nhầm localhost của chính máy Dũng.

---

## 8. KHỞI ĐỘNG APACHE KAFKA

Kafka được triển khai bằng Docker Compose với chế độ KRaft, sử dụng một Broker.

### 8.1. Khởi động Docker Desktop

Mở Docker Desktop và chờ trạng thái hoạt động bình thường.

### 8.2. Khởi động Kafka

Mở Terminal tại thư mục gốc `admin-service`:

```powershell
docker compose up -d kafka
```

Kiểm tra container:

```powershell
docker compose ps
```

Container Kafka cần ở trạng thái Running hoặc Up.

### 8.3. Tạo Kafka Topic

Chạy:

```powershell
docker exec shipment-kafka /opt/kafka/bin/kafka-topics.sh --create --if-not-exists --topic shipper-gps --bootstrap-server localhost:9092 --partitions 1 --replication-factor 1
```

### 8.4. Kiểm tra Topic

```powershell
docker exec shipment-kafka /opt/kafka/bin/kafka-topics.sh --list --bootstrap-server localhost:9092
```

Kết quả cần xuất hiện:

```text
shipper-gps
```

### 8.5. Dừng Kafka

Khi không sử dụng:

```powershell
docker compose stop kafka
```

Kafka chỉ đảm nhiệm truyền tải dữ liệu. Các vị trí GPS mới nhất đã được lưu trong PostgreSQL nên việc dừng container Kafka không xóa dữ liệu vị trí đã lưu.

---

## 9. KHỞI CHẠY HỆ THỐNG

Hệ thống cần chạy đồng thời ba thành phần: PostgreSQL, Kafka, Backend và Frontend.

### 9.1. Khởi chạy Backend

Mở Terminal thứ nhất tại thư mục gốc:

```powershell
cd backend
```

Cài đặt và đồng bộ thư viện:

```powershell
go mod tidy
```

Kiểm tra mã nguồn:

```powershell
go test ./...
```

Khởi chạy:

```powershell
go run ./cmd/server
```

Backend hoạt động tại:

```text
http://localhost:8080
```

Kiểm tra API:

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

Backend thực hiện:
- Kết nối PostgreSQL.
- Tự động cập nhật cấu trúc bảng thông qua GORM AutoMigrate.
- Khởi tạo các dữ liệu ban đầu cần thiết.
- Khởi động Kafka Consumer nền.
- Tiếp nhận yêu cầu từ Frontend.
- Phân phối dữ liệu GPS qua WebSocket.

### 9.2. Khởi chạy Frontend

Mở Terminal thứ hai tại thư mục gốc:

```powershell
cd frontend
```

Cài đặt thư viện:

```powershell
npm install
```

Kiểm tra và đóng gói:

```powershell
npm run build
```

Khởi chạy Vite:

```powershell
npm run dev -- --host 0.0.0.0
```

Frontend hoạt động tại:

```text
http://localhost:5173
```

### 9.3. Các đường dẫn giao diện

| Giao diện | Đường dẫn |
|---|---|
| Đăng nhập | `/login` |
| Tổng quan Admin | `/` |
| Quản lý nhân viên | `/shippers` |
| Quản lý tài khoản | `/users` |
| Phân quyền | `/roles` |
| Theo dõi GPS | `/tracking` |
| Đơn hàng Shipper | `/delivery` |
| Hồ sơ Shipper | `/delivery/profile` |
| Chia sẻ vị trí GPS | `/delivery/location` |

---

## 10. KẾT NỐI MẠNG LAN GIỮA HAI MÁY TÍNH

### 10.1. Mô hình kết nối

Laptop Chiến là máy chủ chạy ứng dụng và thiết bị chia sẻ GPS.

Máy Dũng kết nối cùng mạng Wi-Fi để truy cập giao diện Admin và theo dõi vị trí Shipper.

Thông tin mạng hiện tại:

```text
IP LAN laptop Chiến: 192.168.2.47
Frontend:             5173
Backend:              8080
```

### 10.2. Cấu hình Backend

Trong `backend/.env`:

```env
APP_HOST=0.0.0.0
APP_PORT=8080
```

CORS:

```env
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://192.168.2.47:5173
```

Nếu địa chỉ IP Wi-Fi thay đổi, cần cập nhật lại cấu hình tương ứng.

### 10.3. Mở Windows Firewall

Trên laptop Chiến, mở PowerShell bằng quyền Administrator.

Chạy:

```powershell
New-NetFirewallRule -DisplayName "Shipment Frontend LAN 5173" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 5173 -Profile Private
```

```powershell
New-NetFirewallRule -DisplayName "Shipment Backend LAN 8080" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8080 -Profile Private
```

Đặt mạng Wi-Fi Windows ở chế độ Private.

Không mở cổng PostgreSQL 5432 và Kafka 9092 cho máy Dũng.

### 10.4. Truy cập hệ thống từ hai máy

**Laptop Chiến:**

Truy cập:

```text
http://localhost:5173/delivery/location
```

Đăng nhập tài khoản Shipper và bật chia sẻ GPS.

Sử dụng `localhost` để trình duyệt cho phép Geolocation trên môi trường HTTP.

**Máy Dũng:**

Truy cập:

```text
http://192.168.2.47:5173/tracking
```

Đăng nhập tài khoản Admin và mở bản đồ theo dõi.

Frontend sẽ sử dụng hostname hiện tại để gọi Backend qua IP LAN.

**Lưu ý:** Hai máy phải cùng mạng Wi-Fi. Nếu không truy cập được, kiểm tra IP, Firewall và tính năng AP/Client Isolation của bộ định tuyến.

---

## 11. QUY TRÌNH THEO DÕI GPS THỜI GIAN THỰC

### 11.1. Thu thập vị trí

Hệ thống sử dụng Geolocation API của trình duyệt:

```javascript
navigator.geolocation.watchPosition(
  (position) => {
    const latitude = position.coords.latitude;
    const longitude = position.coords.longitude;
    const accuracy = position.coords.accuracy;
    const speed = position.coords.speed;
    const heading = position.coords.heading;

    // Gửi dữ liệu GPS về Backend
  },
  (error) => {
    console.error(error.message);
  },
  {
    enableHighAccuracy: true,
    maximumAge: 3000,
    timeout: 10000
  }
);
```

Tọa độ được gửi về Backend theo chu kỳ khoảng 5 giây hoặc theo cơ chế giới hạn cập nhật được triển khai ở Frontend.

### 11.2. Truyền tải qua Kafka

Backend tiếp nhận tọa độ, xác thực người dùng và gửi message đến topic:

```text
shipper-gps
```

Kafka Producer sử dụng `user_id` làm key để các message của cùng một Shipper được phân phối theo cùng partition.

Kafka Consumer đọc dữ liệu, cập nhật PostgreSQL và phát sự kiện đến các Admin đang theo dõi.

### 11.3. Hiển thị trên bản đồ

Giao diện Admin sử dụng Leaflet và OpenStreetMap để:

- Hiển thị marker vị trí Shipper.
- Hiển thị tên nhân viên và phương tiện.
- Hiển thị tọa độ mới nhất.
- Hiển thị thời điểm cập nhật.
- Tự động cập nhật vị trí khi nhận dữ liệu WebSocket.

Dữ liệu bản đồ nền OpenStreetMap được tải qua Internet.

### 11.4. Cấu trúc message Kafka

Ví dụ message:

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

Các giá trị trên chỉ nhằm minh họa cấu trúc dữ liệu.

---

## 12. THIẾT KẾ API

Các API sử dụng tiền tố:

```text
/api/v1
```

### 12.1. API xác thực

| Method | Endpoint | Chức năng |
|---|---|---|
| POST | `/auth/login` | Đăng nhập |
| GET | `/auth/me` | Lấy thông tin người dùng hiện tại |

### 12.2. API Admin

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/dashboard/summary` | Thống kê tổng quan |
| GET | `/admin/users` | Danh sách tài khoản |
| POST | `/admin/users` | Tạo tài khoản |
| PUT | `/admin/users/:id` | Cập nhật tài khoản |
| PATCH | `/admin/users/:id/status` | Khóa/kích hoạt tài khoản |
| GET | `/admin/roles` | Danh sách vai trò |
| GET | `/admin/shippers` | Danh sách Shipper |
| POST | `/admin/shippers` | Tạo Shipper |
| PUT | `/admin/shippers/:id` | Cập nhật Shipper |
| PATCH | `/admin/shippers/:id/status` | Cập nhật trạng thái Shipper |
| GET | `/admin/tracking/locations` | Lấy vị trí mới nhất |
| POST | `/admin/tracking/ws-ticket` | Cấp vé WebSocket |
| GET | `/admin/tracking/ws?ticket=...` | Kết nối WebSocket |

### 12.3. API Shipper

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/shipper/profile` | Xem hồ sơ cá nhân |
| PUT | `/shipper/profile` | Cập nhật hồ sơ |
| GET | `/shipper/orders` | Xem đơn được phân công |
| PATCH | `/shipper/orders/:id/status` | Cập nhật trạng thái giao hàng |
| POST | `/shipper/location` | Gửi dữ liệu GPS |

Các API được bảo vệ bằng JWT và kiểm tra quyền tương ứng.

---

## 13. THIẾT KẾ CƠ SỞ DỮ LIỆU GPS

### 13.1. Bảng lưu vị trí Shipper

Bảng bổ sung:

```text
shipper_locations
```

Bảng lưu các thông tin:

| Trường | Ý nghĩa |
|---|---|
| user_id | ID tài khoản Shipper |
| latitude | Vĩ độ |
| longitude | Kinh độ |
| accuracy | Độ chính xác GPS |
| speed | Tốc độ di chuyển |
| heading | Hướng di chuyển |
| recorded_at | Thời gian thiết bị ghi nhận |
| received_at | Thời gian Backend tiếp nhận |

Mỗi tài khoản Shipper có tối đa một bản ghi vị trí mới nhất.

### 13.2. Quan hệ dữ liệu

Bảng `shipper_locations` liên kết với tài khoản người dùng thông qua `user_id`.

Lưu ý quan trọng trong mô hình dữ liệu hiện tại:

```text
shipments.shipper_id
        |
        v
staff_accounts.user_id
```

`shipments.shipper_id` tham chiếu `staff_accounts.user_id`, không tham chiếu `shippers.shipper_id`.

Điều này giúp xác định chính xác tài khoản Shipper được phân công vận đơn.

### 13.3. Nguyên tắc bảo toàn dữ liệu

- Không thay thế các bảng nghiệp vụ hiện có.
- Không xóa dữ liệu vận đơn và lịch sử giao nhận.
- Bổ sung bảng GPS bằng GORM AutoMigrate.
- Lưu vị trí mới nhất thay vì tạo bản ghi mới liên tục.
- Duy trì các khóa ngoại và quan hệ dữ liệu hiện tại.

---

## 14. BẢO MẬT VÀ KIỂM SOÁT TRUY CẬP

Hệ thống áp dụng các cơ chế bảo mật:

**Xác thực**
- Sử dụng JWT để xác thực người dùng.
- Mật khẩu được mã hóa bằng bcrypt.
- Giới hạn thời gian hiệu lực của JWT.

**Phân quyền**
- Admin quản lý tài khoản và nhân viên.
- Shipper chỉ truy cập hồ sơ và vận đơn được phân công.
- API GPS chỉ tiếp nhận từ tài khoản Shipper hợp lệ.
- API theo dõi và WebSocket chỉ dành cho Admin.

**Bảo vệ dữ liệu GPS**
- Backend lấy danh tính Shipper từ JWT.
- Không sử dụng ID người dùng do Frontend tự khai báo để xác định chủ sở hữu vị trí.
- WebSocket sử dụng vé truy cập ngắn hạn, dùng một lần.
- Không cho trình duyệt kết nối Kafka trực tiếp.

**Bảo vệ cấu hình**
- Không đưa `.env` lên GitHub.
- Không công khai mật khẩu PostgreSQL.
- Không công khai JWT_SECRET.
- Không chia sẻ mật khẩu tài khoản Admin.

---

## 15. KIỂM THỬ VÀ XỬ LÝ SỰ CỐ

### 15.1. Danh sách kiểm tra trước khi demo

| STT | Nội dung | Kết quả mong đợi |
|---|---|---|
| 1 | PostgreSQL 16 | Hoạt động tại cổng 5432 |
| 2 | Database shipment_admin | Kết nối thành công |
| 3 | Docker Desktop | Đang hoạt động |
| 4 | Kafka Broker | Hoạt động tại cổng 9092 |
| 5 | Kafka Topic | Có topic shipper-gps |
| 6 | Backend Go | Hoạt động tại cổng 8080 |
| 7 | Frontend Vite | Hoạt động tại cổng 5173 |
| 8 | Đăng nhập Admin | Thành công |
| 9 | Đăng nhập Shipper | Thành công |
| 10 | Chia sẻ GPS | Nhận được tọa độ |
| 11 | Kafka Consumer | Tiếp nhận message |
| 12 | PostgreSQL GPS | Cập nhật vị trí mới nhất |
| 13 | WebSocket | Nhận dữ liệu trực tiếp |
| 14 | Admin Map | Hiển thị marker vị trí |

### 15.2. Một số lỗi thường gặp

| Lỗi | Nguyên nhân và cách xử lý |
|---|---|
| `JWT_SECRET` không hợp lệ | Kiểm tra biến JWT_SECRET trong backend/.env, yêu cầu tối thiểu 32 ký tự |
| PostgreSQL không kết nối | Kiểm tra dịch vụ PostgreSQL 16, cổng 5432, mật khẩu và tên database |
| Kafka không kết nối | Kiểm tra Docker Desktop, container và cổng 9092 |
| Không tìm thấy topic | Tạo topic `shipper-gps` theo hướng dẫn |
| GPS không hoạt động | Kiểm tra Location Services và quyền định vị trình duyệt |
| GPS trả về lỗi 503 | Kiểm tra Kafka Broker, topic và cấu hình KAFKA_BROKERS |
| Máy Dũng không mở được website | Kiểm tra IP LAN, Firewall, Wi-Fi và Vite bind `0.0.0.0` |
| Lỗi CORS | Kiểm tra CORS_ORIGINS và khởi động lại Backend |
| Bản đồ không có marker | Kiểm tra Shipper đã bật chia sẻ GPS và Kafka Consumer đã nhận message |
| Bản đồ không hiển thị nền | Kiểm tra kết nối Internet và tile OpenStreetMap |

### 15.3. Lưu ý về định vị trên laptop Windows

Laptop Windows thông thường không có GPS chuyên dụng. Trình duyệt có thể xác định vị trí thông qua Wi-Fi và Windows Location Services, do đó độ chính xác phụ thuộc thiết bị và môi trường.

Để sử dụng:

1. Mở Windows Settings.
2. Chọn Privacy & security.
3. Chọn Location.
4. Bật Location services.
5. Cho phép trình duyệt truy cập vị trí.
6. Mở trang Shipper bằng `http://localhost:5173/delivery/location`.
7. Nhấn Bắt đầu chia sẻ GPS và chọn Allow.

Để demo các tọa độ khác nhau, có thể sử dụng Chrome DevTools → More tools → Sensors.

---

## 16. PHẠM VI VÀ ĐỊNH HƯỚNG PHÁT TRIỂN

### 16.1. Phạm vi phiên bản hiện tại

Phiên bản hiện tại tập trung vào:

- Quản lý tài khoản và phân quyền.
- Quản lý hồ sơ nhân viên vận chuyển.
- Theo dõi và cập nhật trạng thái giao hàng.
- Thu thập tọa độ GPS.
- Truyền tải dữ liệu bằng Apache Kafka.
- Lưu trữ vị trí mới nhất trong PostgreSQL.
- Cập nhật vị trí Shipper trên bản đồ Admin qua WebSocket.

### 16.2. Định hướng phát triển

Các hướng có thể mở rộng trong tương lai:

- Lưu trữ lịch sử hành trình GPS.
- Hiển thị đường đi thực tế của Shipper.
- Tính toán khoảng cách và thời gian dự kiến giao hàng.
- Tích hợp thông báo khi Shipper hoàn thành đơn.
- Xây dựng thống kê hiệu suất giao hàng.
- Mở rộng Kafka theo mô hình nhiều Broker khi cần thiết.

---

## THÔNG TIN CÔNG NGHỆ DỰ ÁN

| Hạng mục | Thông tin |
|---|---|
| Tên dự án | Hệ thống Quản lý Vận đơn |
| Frontend | React, TypeScript, Vite, Ant Design |
| Map | Leaflet, OpenStreetMap |
| Backend | Go, Gin, GORM |
| Authentication | JWT, bcrypt |
| Streaming | Apache Kafka, kafka-go |
| Real-time | WebSocket |
| Database | PostgreSQL 16 |
| Deployment | Local Network, Docker Compose |

**HỆ THỐNG QUẢN LÝ VẬN ĐƠN**

*Shipment Management & Real-time Delivery Tracking*

**Công nghệ – Tính chính xác – Khả năng mở rộng.**
