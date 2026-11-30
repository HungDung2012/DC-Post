# DC POST – HỆ THỐNG QUẢN LÝ VẬN ĐƠN

## PHÂN HỆ ADMIN

## 1. Giới thiệu

DC Post là hệ thống quản lý vận đơn được xây dựng nhằm hỗ trợ quản lý, điều phối và theo dõi quá trình vận chuyển hàng hóa.

Phân hệ Admin cho phép quản trị viên quản lý tài khoản, khách hàng, cửa hàng, nhân viên giao hàng, kho hàng và vận đơn. Bên cạnh đó, hệ thống hỗ trợ thống kê, báo cáo và phân quyền người dùng nhằm nâng cao hiệu quả quản lý hoạt động vận chuyển.

Hệ thống được xây dựng theo kiến trúc Client – Server, sử dụng RESTful API và cơ sở dữ liệu PostgreSQL.

## 2. Chức năng chính

| Chức năng | Mô tả |
|---|---|
| Đăng nhập | Xác thực tài khoản quản trị viên |
| Tổng quan | Hiển thị số liệu thống kê và tình hình vận đơn |
| Quản lý tài khoản | Thêm, sửa, khóa, mở khóa và phân quyền tài khoản |
| Quản lý Shop | Quản lý thông tin và trạng thái cửa hàng |
| Quản lý Shipper | Quản lý thông tin nhân viên giao hàng |
| Quản lý kho | Quản lý thông tin và trạng thái hoạt động của kho |
| Quản lý vận đơn | Tiếp nhận, tìm kiếm và theo dõi vận đơn |
| Điều phối vận đơn | Phân công Shipper và kho xử lý vận đơn |
| Báo cáo – thống kê | Thống kê vận đơn và hiệu suất vận chuyển |
| Phân quyền | Quản lý vai trò và quyền truy cập hệ thống |
| Hồ sơ cá nhân | Xem thông tin tài khoản đang đăng nhập |

## 3. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI Framework | Ant Design |
| Biểu đồ | Recharts |
| HTTP Client | Axios |
| Backend | Golang, Gin Framework |
| ORM | GORM |
| Database | PostgreSQL |
| API | RESTful API |
| Authentication | JWT, bcrypt |
| Authorization | RBAC |
| Version Control | Git, GitHub |

## 4. Kiến trúc hệ thống

```text
+--------------------------+
|     Admin / Browser      |
+------------+-------------+
             |
+------------v-------------+
|        Frontend          |
| React + TypeScript + UI  |
+------------+-------------+
             |
         REST API
             |
+------------v-------------+
|         Backend          |
|     Golang + Gin         |
|   JWT Authentication     |
|    Business Logic        |
+------------+-------------+
             |
           GORM
             |
+------------v-------------+
|       PostgreSQL         |
+--------------------------+
```

- Frontend: Xây dựng giao diện và tương tác với người dùng.
- Backend: Xử lý nghiệp vụ, xác thực, phân quyền và cung cấp API.
- Database: Lưu trữ thông tin tài khoản, vận đơn, kho hàng và lịch sử vận chuyển.

## 5. Cấu trúc thư mục

```text
DC-Post/
├── backend/
│   ├── cmd/
│   │   └── server/
│   │       └── main.go
│   ├── internal/
│   │   ├── database/
│   │   ├── handlers/
│   │   ├── middleware/
│   │   └── models/
│   ├── .env.example
│   └── go.mod
│
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── pages/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── styles.css
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
│
├── database/
│   └── ERD_MAPPING.md
├── docker-compose.yml
├── setup-local.ps1
├── .gitignore
└── README.md
```

## 6. Cài đặt và chạy dự án

### 6.1. Yêu cầu môi trường

- Go 1.22 trở lên
- Node.js và npm
- PostgreSQL 16
- pgAdmin (khuyến nghị)
- Git
- Visual Studio Code (khuyến nghị)

### 6.2. Clone repository

```bash
git clone -b feature/admin https://github.com/HungDung2012/DC-Post.git
cd DC-Post
```

### 6.3. Khởi tạo cơ sở dữ liệu

Tạo database trong PostgreSQL:

```sql
CREATE DATABASE shipment_admin;
```

Nếu database đã tồn tại thì có thể sử dụng lại.

Các bảng và dữ liệu khởi tạo cần thiết sẽ được tạo tự động khi Backend khởi động.

### 6.4. Cấu hình biến môi trường

Trên Windows, mở Terminal tại thư mục gốc của dự án và chạy:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Nhập mật khẩu PostgreSQL và thiết lập mật khẩu cho tài khoản Admin theo yêu cầu.

Mật khẩu Admin cần có từ 10 đến 72 ký tự ASCII in được. Script không hỗ trợ dấu nháy đơn trong mật khẩu.

Ngoài ra, có thể cấu hình thủ công bằng cách sao chép file `backend/.env.example` thành `backend/.env` và cập nhật các biến môi trường cần thiết:

```env
APP_HOST=127.0.0.1
APP_PORT=8080

DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=
DB_NAME=shipment_admin
DB_SSLMODE=disable

JWT_SECRET=
JWT_EXPIRE_HOURS=4

CORS_ORIGINS=http://localhost:5173

ADMIN_EMAIL=admin@shipment.local
ADMIN_PASSWORD=
```

Cần thiết lập mật khẩu PostgreSQL, mật khẩu Admin và JWT_SECRET ngẫu nhiên có ít nhất 32 ký tự trước khi khởi chạy Backend.

### 6.5. Khởi chạy Backend

Mở Terminal thứ nhất:

```bash
cd backend
go mod tidy
go run ./cmd/server
```

Backend hoạt động tại:

```text
http://localhost:8080
```

Kiểm tra trạng thái Backend:

```text
http://localhost:8080/health
```

### 6.6. Khởi chạy Frontend

Mở Terminal thứ hai tại thư mục gốc:

```bash
cd frontend
npm install
npm run dev
```

Truy cập hệ thống tại:

```text
http://localhost:5173
```

### 6.7. Đăng nhập hệ thống

- Email mặc định: `admin@shipment.local`
- Mật khẩu: Được thiết lập trong quá trình cấu hình môi trường.

Nếu tài khoản Admin đã tồn tại trong cơ sở dữ liệu, hệ thống sẽ sử dụng thông tin đăng nhập hiện có.

## 7. Quy trình xử lý vận đơn

```mermaid
flowchart TD
    A[Chờ lấy hàng] --> B[Đã lấy hàng]
    B --> C[Đã nhập kho]
    C --> D[Đã xuất kho]
    D --> E[Chờ giao]
    E --> F[Đang giao hàng]
    F --> G[Giao thành công]
    F --> H[Giao thất bại]
    H --> E
    A --> I[Đã hủy]
```

Hệ thống kiểm soát quá trình chuyển đổi trạng thái vận đơn và lưu lịch sử cập nhật để phục vụ việc quản lý, theo dõi và tra cứu.

## 8. API

Base URL:

```text
http://localhost:8080/api/v1
```

| Method | Endpoint | Chức năng |
|---|---|---|
| POST | /auth/login | Đăng nhập |
| GET | /auth/me | Thông tin tài khoản |
| GET | /admin/dashboard/summary | Tổng quan hệ thống |
| GET, POST | /admin/users | Quản lý tài khoản |
| PUT | /admin/users/:id | Cập nhật tài khoản |
| PATCH | /admin/users/:id/status | Cập nhật trạng thái tài khoản |
| GET | /admin/roles | Danh sách vai trò |
| GET, POST | /admin/shops | Quản lý Shop |
| PUT | /admin/shops/:id | Cập nhật Shop |
| PATCH | /admin/shops/:id/status | Cập nhật trạng thái Shop |
| GET, POST | /admin/shippers | Quản lý Shipper |
| PUT | /admin/shippers/:id | Cập nhật Shipper |
| PATCH | /admin/shippers/:id/status | Cập nhật trạng thái Shipper |
| GET, POST | /admin/warehouses | Quản lý kho |
| PUT | /admin/warehouses/:id | Cập nhật kho |
| PATCH | /admin/warehouses/:id/status | Cập nhật trạng thái kho |
| GET, POST | /admin/orders | Quản lý vận đơn |
| GET | /admin/orders/:id | Chi tiết vận đơn |
| PATCH | /admin/orders/:id/dispatch | Điều phối vận đơn |
| PATCH | /admin/orders/:id/status | Cập nhật trạng thái vận đơn |
| GET | /admin/statistics | Báo cáo và thống kê |
| GET | /admin/options | Danh mục dữ liệu lựa chọn |

## 9. Xác thực và bảo mật

- Xác thực người dùng bằng JSON Web Token (JWT).
- Mật khẩu được băm bằng bcrypt.
- Phân quyền truy cập dựa trên vai trò (RBAC).
- Kiểm tra trạng thái tài khoản và quyền truy cập tại Backend.
- Bảo vệ các API dành riêng cho quản trị viên.
- Quản lý thông tin kết nối cơ sở dữ liệu thông qua biến môi trường.

Không đưa file `.env` hoặc thông tin xác thực lên repository.

## 10. Kiểm thử

Kiểm thử Backend:

```bash
cd backend
go test ./...
```

Kiểm tra quá trình build Frontend:

```bash
cd frontend
npm install
npm run build
```

Các chức năng cần kiểm thử:

- Đăng nhập và phân quyền.
- Quản lý tài khoản, Shop, Shipper và kho hàng.
- Tiếp nhận và điều phối vận đơn.
- Cập nhật trạng thái vận đơn.
- Báo cáo và thống kê.
- Kiểm soát quyền truy cập API.

## 11. Hướng phát triển

- Tích hợp các phân hệ khác trong hệ thống DC Post.
- Theo dõi vị trí nhân viên giao hàng theo thời gian thực.
- Tự động tính phí vận chuyển.
- Tích hợp thanh toán trực tuyến.
- Thông báo khi trạng thái vận đơn thay đổi.
- Hoàn thiện bảo mật và tối ưu hiệu năng hệ thống.

---

**DC POST – Shipment Management System**

**Module:** Admin

**Branch:** feature/admin

Dự án phục vụ mục đích học tập và phát triển hệ thống quản lý vận đơn.
