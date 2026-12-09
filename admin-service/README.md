# SHIPFLOW ADMIN SERVICE

> **Lưu ý kiến trúc trên nhánh develop (07/12/2026):** Admin Service chỉ sở hữu định danh tài khoản nhân sự, hồ sơ Shipper và vị trí GPS mới nhất. Dữ liệu vận đơn chuẩn thuộc Customer và nghiệp vụ kho thuộc Warehouse; việc đọc/cập nhật được thực hiện qua HTTP API có xác thực. Xem [hướng dẫn sở hữu dữ liệu và nâng cấp](backend/DATABASE_OWNERSHIP.md) trước khi chạy với cơ sở dữ liệu hiện có. Không cần migration schema Customer từ Admin Service. Các mô tả ERD cũ không thay thế hướng dẫn này.
>
> Cấu hình tích hợp cần đối chiếu đầy đủ với `backend/.env.example` trên nhánh develop và tài liệu sở hữu dữ liệu; ví dụ cấu hình bên dưới chỉ là cấu hình local cơ bản. Kiểm tra các biến tích hợp trước khi sử dụng tập lệnh khởi động. Xem thêm [cơ chế GPS, retry và phục hồi kết nối](docs/gps-recovery.md).


**Hệ thống quản trị nhân viên vận chuyển và cổng làm việc dành cho Shipper**

## 1. Giới thiệu dự án

ShipFlow Admin Service là phân hệ quản trị thuộc hệ thống quản lý vận chuyển ShipFlow, được xây dựng nhằm hỗ trợ quản trị viên quản lý tài khoản, nhân viên vận chuyển và theo dõi hoạt động giao nhận hàng hóa. Đồng thời, hệ thống cung cấp cổng làm việc riêng dành cho nhân viên vận chuyển (Shipper), giúp nhân viên quản lý thông tin cá nhân, theo dõi vận đơn được phân công, cập nhật trạng thái giao hàng và chia sẻ vị trí GPS.

Dự án được phát triển theo mô hình Frontend – Backend, sử dụng React và TypeScript để xây dựng giao diện người dùng, Golang để xử lý nghiệp vụ phía máy chủ và PostgreSQL để lưu trữ dữ liệu. Apache Kafka và WebSocket được sử dụng nhằm hỗ trợ tiếp nhận, xử lý và truyền tải dữ liệu vị trí GPS theo thời gian thực.

## 2. Phạm vi chức năng

Hệ thống bao gồm hai nhóm người dùng chính: Admin và Shipper.

### 2.1. Phân hệ Admin

Admin là người có quyền quản trị và giám sát các hoạt động thuộc phạm vi phân hệ.

Các chức năng chính:

- **Đăng nhập hệ thống:** Xác thực tài khoản Admin thông qua email và mật khẩu, sử dụng JWT để quản lý phiên đăng nhập.
- **Tổng quan hệ thống:** Hiển thị các thông tin thống kê về tài khoản, nhân viên vận chuyển và tình trạng hoạt động.
- **Quản lý nhân viên vận chuyển:** Thêm mới, xem danh sách, tìm kiếm, cập nhật thông tin, khóa, mở khóa và xóa hồ sơ Shipper theo các điều kiện nghiệp vụ.
- **Quản lý tài khoản:** Tạo tài khoản, xem thông tin, cập nhật thông tin cá nhân, trạng thái hoạt động và vai trò người dùng.
- **Quản lý vai trò:** Theo dõi và quản lý hai vai trò chính là Admin và Shipper.
- **Theo dõi GPS:** Hiển thị vị trí nhân viên vận chuyển trên bản đồ, tiếp nhận dữ liệu cập nhật thông qua WebSocket.
- **Quản lý hồ sơ cá nhân:** Xem và cập nhật thông tin tài khoản Admin đang đăng nhập.

### 2.2. Phân hệ Shipper

Shipper là nhân viên vận chuyển được cấp tài khoản để sử dụng hệ thống.

Các chức năng chính:

- Đăng nhập bằng tài khoản được cấp.
- Xem và cập nhật thông tin hồ sơ cá nhân.
- Xem danh sách vận đơn được phân công cho tài khoản đang đăng nhập.
- Theo dõi thông tin và trạng thái vận đơn.
- Cập nhật trạng thái lấy hàng và giao hàng theo quy tắc nghiệp vụ của Backend.
- Bật hoặc tắt chức năng chia sẻ vị trí GPS.

### 2.3. Phạm vi triển khai

Phân hệ tập trung vào quản trị nhân viên vận chuyển và cổng làm việc Shipper. Các giao diện quản lý khách hàng, Shop và kho hàng không thuộc phạm vi triển khai của phân hệ. Trang theo dõi GPS trên develop giữ chức năng phân công vận đơn đã tích hợp.

Các dữ liệu và API cần thiết để duy trì liên kết với nghiệp vụ vận đơn, lịch sử giao hàng và theo dõi vị trí vẫn được bảo toàn nhằm bảo đảm hoạt động của các chức năng hiện có.

## 3. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | React 18, TypeScript, Vite |
| UI Framework | Ant Design 5 |
| Điều hướng | React Router DOM |
| Giao tiếp API | Axios |
| Bản đồ | Leaflet, React-Leaflet |
| Bản đồ nền | OpenStreetMap |
| Backend | Golang 1.22+, Gin |
| ORM | GORM |
| Xác thực | JWT |
| Mã hóa mật khẩu | bcrypt |
| Cơ sở dữ liệu | PostgreSQL 16 |
| Truyền tải dữ liệu | Apache Kafka |
| Giao tiếp thời gian thực | WebSocket |
| Môi trường Kafka | Docker Compose |

### 3.1. Frontend

React kết hợp TypeScript được sử dụng để xây dựng giao diện theo mô hình Component-Based. Ant Design cung cấp các thành phần giao diện như bảng dữ liệu, biểu mẫu, hộp thoại, thông báo và phân trang.

Vite hỗ trợ quá trình phát triển và đóng gói ứng dụng. Leaflet và React-Leaflet được sử dụng để hiển thị bản đồ và vị trí GPS của nhân viên vận chuyển.

### 3.2. Backend

Golang kết hợp Gin được sử dụng để xây dựng RESTful API. GORM hỗ trợ thao tác với PostgreSQL thông qua các mô hình dữ liệu.

Backend đảm nhiệm xác thực người dùng, kiểm tra quyền truy cập, xử lý nghiệp vụ quản lý tài khoản, nhân viên vận chuyển, hồ sơ cá nhân, vận đơn và dữ liệu GPS.

### 3.3. Cơ sở dữ liệu và truyền tải dữ liệu

PostgreSQL của Admin Service lưu thông tin tài khoản nhân sự, vai trò, hồ sơ Shipper và vị trí GPS mới nhất. Dữ liệu vận đơn và nghiệp vụ kho được truy cập qua API của dịch vụ sở hữu tương ứng.

Apache Kafka tiếp nhận các sự kiện GPS do Backend phát ra. Kafka Consumer xử lý sự kiện và cập nhật dữ liệu vị trí vào PostgreSQL. WebSocket hỗ trợ truyền tải dữ liệu mới đến giao diện Admin.

## 4. Nhận diện giao diện ShipFlow

Giao diện sử dụng bộ nhận diện thống nhất nhằm tạo trải nghiệm trực quan và chuyên nghiệp.

| Thành phần | Giá trị |
|---|---|
| Màu Navy | `#0B1F3A` |
| Màu xanh chủ đạo | `#2563EB` |
| Màu xanh nhạt | `#EFF6FF` |
| Màu nền | `#F5F8FC` |
| Font chữ | Be Vietnam Pro |
| Phong cách | Hiện đại, tối giản, trực quan |

Các thành phần giao diện được thiết kế với góc bo từ 12–16px, hiệu ứng đổ bóng nhẹ, trạng thái hover và chuyển động phù hợp. Hệ thống hỗ trợ hiển thị trên laptop, tablet và điện thoại.

## 5. Cấu trúc thư mục dự án

```text
admin-service/
│
├── backend/
│   ├── cmd/
│   │   └── server/
│   │       └── main.go
│   │
│   ├── internal/
│   │   ├── database/
│   │   ├── handlers/
│   │   ├── middleware/
│   │   ├── models/
│   │   └── tracking/
│   │
│   ├── .env.example
│   ├── go.mod
│   └── go.sum
│
├── database/
│   └── ERD_MAPPING.md
│
├── frontend/
│   ├── public/
│   │   ├── images/
│   │   └── shipflow-mark.svg
│   │
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   │
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts
│
├── docker-compose.yml
├── setup-local.ps1
├── start-admin-service.bat
├── .gitignore
└── README.md
```

### 5.1. Cấu trúc Backend

- `cmd/server`: Điểm khởi chạy ứng dụng Backend.
- `internal/database`: Quản lý kết nối PostgreSQL, cập nhật cấu trúc bảng và khởi tạo dữ liệu ban đầu.
- `internal/handlers`: Xử lý các yêu cầu API và nghiệp vụ hệ thống.
- `internal/middleware`: Xác thực JWT, kiểm tra vai trò và quyền truy cập.
- `internal/models`: Khai báo các mô hình dữ liệu.
- `internal/tracking`: Xử lý dữ liệu GPS, Kafka Consumer và WebSocket.

### 5.2. Cấu trúc Frontend

- `src/api`: Cấu hình và giao tiếp với Backend API.
- `src/auth`: Quản lý trạng thái xác thực và thông tin tài khoản.
- `src/components`: Các thành phần giao diện dùng chung, AdminLayout, ShipperLayout và ProtectedRoute.
- `src/pages`: Các trang chức năng của hệ thống.
- `App.tsx`: Khai báo định tuyến và phân quyền giao diện.
- `main.tsx`: Khởi tạo ứng dụng React.
- `styles.css`: Quản lý kiểu dáng và nhận diện giao diện ShipFlow.

## 6. Yêu cầu môi trường

Để cài đặt và vận hành dự án trên Windows, cần chuẩn bị:

| Công cụ | Phiên bản |
|---|---|
| Hệ điều hành | Windows 10/11 |
| Golang | 1.22 trở lên |
| Node.js | 20 trở lên |
| npm | Đi kèm Node.js |
| PostgreSQL | 16 |
| Docker Desktop | Phiên bản hỗ trợ Docker Compose |
| Visual Studio Code | Khuyến nghị |

Các cổng mặc định:

| Thành phần | Địa chỉ |
|---|---|
| PostgreSQL | `localhost:5432` |
| Kafka | `localhost:9092` |
| Backend | `localhost:8080` |
| Frontend | `localhost:5173` |

**Lưu ý:** PostgreSQL được cài đặt và chạy trực tiếp trên Windows. Docker Compose của dự án được sử dụng để khởi động Kafka, không tạo thêm PostgreSQL Container.

## 7. Cài đặt và cấu hình

### 7.1. Tạo cơ sở dữ liệu

Mở pgAdmin 4, kết nối PostgreSQL tại `localhost:5432`.

Nếu database `shipment_admin` chưa tồn tại, thực hiện:

1. Nhấn chuột phải vào Databases.
2. Chọn Create → Database.
3. Nhập Database: `shipment_admin`.
4. Chọn Owner: `postgres`.
5. Nhấn Save.

Nếu database đã tồn tại và đang sử dụng, tiếp tục dùng database đó, không xóa dữ liệu.

Trước khi khởi động Backend với database có sẵn, đọc hướng dẫn nâng cấp ở trên. GORM và các bước migration/retirement được thực hiện theo kiến trúc sở hữu dữ liệu hiện hành.

### 7.2. Cấu hình Backend

Tại thư mục gốc `admin-service`, mở PowerShell và chạy:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Tập lệnh yêu cầu nhập:

- Mật khẩu PostgreSQL.
- Email Gmail của Admin.
- Tên hiển thị Admin.
- Mật khẩu Admin.

Sau đó, chương trình tạo file `backend/.env` và sinh JWT Secret ngẫu nhiên.

Có thể cấu hình thủ công bằng cách sao chép:

```powershell
if (!(Test-Path .\backend\.env)) { Copy-Item .\backend\.env.example .\backend\.env }
```

Các biến môi trường chính:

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

JWT_SECRET=CHUOI_BI_MAT_NGAU_NHIEN
JWT_EXPIRE_HOURS=4

CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174

ADMIN_NAME=TEN_QUAN_TRI_VIEN
ADMIN_EMAIL=EMAIL@gmail.com
ADMIN_PASSWORD=MAT_KHAU_ADMIN

KAFKA_BROKERS=localhost:9092
KAFKA_TOPIC=shipper-gps
KAFKA_GROUP_ID=shipment-gps-tracking
```

Thay thế các giá trị minh họa bằng thông tin thực tế.

**Lưu ý về tài khoản Admin:**

- Email khởi tạo phải có đuôi `@gmail.com`.
- Mật khẩu Admin ban đầu phải dài từ 10 đến 72 byte.
- Nếu email chưa tồn tại, Backend tạo tài khoản và gán vai trò Admin.
- Nếu email đã tồn tại, Backend không tự động thay đổi mật khẩu hiện có.
- Không chia sẻ file `.env`, mật khẩu hoặc JWT Secret.

### 7.3. Cấu hình Frontend

Sao chép file cấu hình mẫu:

```powershell
if (!(Test-Path .\frontend\.env)) { Copy-Item .\frontend\.env.example .\frontend\.env }
```

Nội dung mặc định:

```env
VITE_API_URL=
```

Để trống biến này, Frontend tự xác định địa chỉ Backend theo hostname của trình duyệt, sử dụng cổng `8080` và tiền tố `/api/v1`.

## 8. Khởi động hệ thống

### 8.1. Khởi động bằng tập lệnh

Tại thư mục gốc dự án, chạy file:

```text
start-admin-service.bat
```

Tập lệnh hỗ trợ kiểm tra cấu hình, khởi động Kafka và mở các cửa sổ Terminal riêng để chạy Backend và Frontend.

### 8.2. Khởi động thủ công

**Bước 1 – Khởi động Kafka**

Tại thư mục gốc:

```powershell
docker compose up -d kafka
docker compose ps
```

**Bước 2 – Khởi động Backend**

Mở Terminal mới:

```powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Backend chạy mặc định tại:

```text
http://localhost:8080
```

Kiểm tra:

```text
http://localhost:8080/health
```

**Bước 3 – Khởi động Frontend**

Mở Terminal thứ hai:

```powershell
cd frontend
npm install
npm run build
npm run dev
```

Frontend chạy tại:

```text
http://localhost:5173
```

Truy cập địa chỉ trên để sử dụng ShipFlow Admin.

## 9. Các trang chức năng

| Đường dẫn | Vai trò | Chức năng |
|---|---|---|
| `/login` | Admin, Shipper | Đăng nhập |
| `/` | Admin | Tổng quan hệ thống |
| `/shippers` | Admin | Quản lý nhân viên vận chuyển |
| `/users` | Admin | Quản lý tài khoản |
| `/roles` | Admin | Quản lý vai trò |
| `/tracking` | Admin | Theo dõi GPS |
| `/profile` | Admin | Hồ sơ cá nhân |
| `/delivery` | Shipper | Danh sách vận đơn |
| `/delivery/profile` | Shipper | Hồ sơ Shipper |
| `/delivery/location` | Shipper | Chia sẻ GPS |

Các tuyến được khai báo trong `frontend/src/App.tsx`. Frontend kiểm soát quyền truy cập giao diện, đồng thời Backend xác thực JWT và vai trò đối với các API tương ứng.

## 10. API Backend

Base URL mặc định:

```text
http://localhost:8080/api/v1
```

### 10.1. Xác thực

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| POST | `/auth/login` | Đăng nhập |
| GET | `/auth/me` | Lấy thông tin tài khoản |

### 10.2. Quản trị viên

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/dashboard/summary` | Thống kê tổng quan |
| GET | `/admin/users` | Danh sách tài khoản |
| POST | `/admin/users` | Tạo tài khoản |
| PUT | `/admin/users/:id` | Cập nhật tài khoản |
| PATCH | `/admin/users/:id/status` | Cập nhật trạng thái tài khoản |
| GET | `/admin/roles` | Danh sách vai trò |
| GET | `/admin/shippers` | Danh sách Shipper |
| POST | `/admin/shippers` | Tạo nhân viên vận chuyển |
| PUT | `/admin/shippers/:id` | Cập nhật nhân viên |
| PATCH | `/admin/shippers/:id/status` | Khóa/mở khóa nhân viên |
| DELETE | `/admin/shippers/:id` | Xóa nhân viên theo quy tắc Backend |
| GET | `/admin/tracking/locations` | Lấy vị trí GPS mới nhất |
| POST | `/admin/tracking/ws-ticket` | Cấp vé kết nối WebSocket |

### 10.3. Nhân viên vận chuyển

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| POST | `/shipper/location` | Gửi vị trí GPS |
| GET | `/shipper/profile` | Xem hồ sơ cá nhân |
| PUT | `/shipper/profile` | Cập nhật hồ sơ |
| GET | `/shipper/orders` | Xem vận đơn được phân công |
| PATCH | `/shipper/orders/:id/status` | Cập nhật trạng thái vận đơn |

## 11. Quy trình theo dõi GPS

Chức năng theo dõi GPS được xây dựng nhằm hỗ trợ quản trị viên giám sát vị trí nhân viên vận chuyển.

Quy trình xử lý:

1. Shipper đăng nhập và truy cập trang chia sẻ vị trí.
2. Trình duyệt yêu cầu quyền truy cập Geolocation.
3. Frontend lấy tọa độ địa lý và gửi đến Backend qua API có JWT.
4. Backend kiểm tra thông tin tài khoản và dữ liệu tọa độ.
5. Backend phát sự kiện GPS vào Kafka topic `shipper-gps`.
6. Kafka Consumer tiếp nhận sự kiện và cập nhật vị trí mới nhất vào PostgreSQL.
7. Backend cung cấp dữ liệu cập nhật cho giao diện Admin qua WebSocket.
8. Admin quan sát vị trí nhân viên trên bản đồ.

**Điều kiện hoạt động:**

- PostgreSQL và Kafka phải hoạt động.
- Trình duyệt Shipper phải được cấp quyền truy cập vị trí.
- Tài khoản gửi GPS phải có vai trò Shipper hợp lệ.
- WebSocket cần có ticket xác thực hợp lệ.
- OpenStreetMap cần Internet để tải bản đồ nền.
- Khi sử dụng trên thiết bị khác trong mạng LAN, trình duyệt thường yêu cầu HTTPS để cho phép Geolocation.

## 12. Phân quyền và các quy tắc nghiệp vụ

Hệ thống sử dụng hai vai trò chính:

| Vai trò | Quyền truy cập |
|---|---|
| `Admin` | Quản trị tài khoản, nhân viên vận chuyển, vai trò và theo dõi GPS |
| `Shipper` | Quản lý hồ sơ cá nhân, xem vận đơn được phân công, cập nhật trạng thái và chia sẻ GPS |

Một tài khoản có thể có đồng thời hai vai trò nếu đáp ứng các điều kiện nghiệp vụ.

**Luồng tạo tài khoản Shipper và cấp thêm quyền Admin:**

1. Tạo nhân viên tại trang Quản lý nhân viên vận chuyển.
2. Hệ thống tạo tài khoản và hồ sơ Shipper, đồng thời gán vai trò Shipper.
3. Mở trang Quản lý tài khoản.
4. Chỉnh sửa tài khoản vừa tạo và chọn thêm vai trò Admin, giữ nguyên vai trò Shipper.
5. Đăng xuất và đăng nhập lại để nhận phiên JWT mới.

Các điều kiện nghiệp vụ quan trọng:

- Tài khoản phải có hồ sơ Shipper trước khi được gán vai trò Shipper.
- Không thể thu hồi vai trò Shipper khi còn vận đơn chưa hoàn tất.
- Không thể khóa Shipper khi còn vận đơn chưa hoàn tất.
- Không thể tự khóa tài khoản hoặc tự thu hồi vai trò Admin của chính tài khoản đang đăng nhập.
- Không xóa dữ liệu lịch sử vận đơn khi xử lý hồ sơ Shipper.

## 13. Kiểm thử và xử lý lỗi

### 13.1. Kiểm thử Backend

```powershell
cd backend
go test ./...
```

### 13.2. Build Frontend

```powershell
cd frontend
npm run build
```

### 13.3. Một số lỗi thường gặp

| Lỗi | Nguyên nhân | Cách xử lý |
|---|---|---|
| Backend không kết nối PostgreSQL | Sai mật khẩu hoặc database chưa chạy | Kiểm tra PostgreSQL và file `.env` |
| Không tạo được Admin | Email hoặc mật khẩu không đáp ứng điều kiện | Kiểm tra biến `ADMIN_EMAIL`, `ADMIN_PASSWORD` |
| Cổng 8080 bị chiếm | Backend khác đang chạy | Kiểm tra tiến trình bằng `netstat -ano` |
| Cổng 5173 bị chiếm | Vite server khác đang hoạt động | Dừng tiến trình cũ hoặc đổi cổng đồng bộ |
| Kafka không khởi động | Docker chưa sẵn sàng hoặc cổng bị chiếm | Kiểm tra Docker Desktop và `docker compose ps` |
| GPS không cập nhật | Kafka chưa hoạt động hoặc chưa cấp quyền vị trí | Kiểm tra Kafka, trình duyệt và log Backend |
| Bản đồ không hiển thị | Không tải được tile bản đồ | Kiểm tra Internet |
| Đăng nhập không thành công | Sai thông tin hoặc tài khoản đã tồn tại với mật khẩu khác | Kiểm tra tài khoản và log Backend |

Không xóa database hoặc Docker volume để xử lý lỗi khi chưa xác định rõ nguyên nhân.

## 14. Kết luận

ShipFlow Admin Service cung cấp môi trường quản trị tập trung dành cho nhân viên vận chuyển và cổng làm việc chuyên biệt cho Shipper. Hệ thống hỗ trợ quản lý tài khoản, phân quyền, hồ sơ nhân viên, vận đơn được phân công và theo dõi vị trí GPS.

Việc kết hợp React, TypeScript, Golang, PostgreSQL, Apache Kafka và WebSocket tạo nền tảng cho quá trình xử lý nghiệp vụ và cập nhật dữ liệu vị trí theo thời gian thực. Cấu trúc Frontend – Backend được tổ chức rõ ràng, tạo điều kiện thuận lợi cho việc phát triển, kiểm thử, bảo trì và mở rộng hệ thống.

---

**Tên dự án:** ShipFlow Admin Service  
**Phạm vi:** Quản trị nhân viên vận chuyển và cổng làm việc Shipper  
**Frontend:** React, TypeScript, Vite, Ant Design  
**Backend:** Golang, Gin, GORM  
**Database:** PostgreSQL 16  
**GPS Realtime:** Apache Kafka, WebSocket