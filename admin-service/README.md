# HỆ THỐNG QUẢN LÝ NHÂN VIÊN VÀ VẬN CHUYỂN

**Employee & Shipment Management System**

Hệ thống quản lý nhân viên và vận chuyển được xây dựng nhằm hỗ trợ quản trị tài khoản, quản lý hồ sơ nhân viên vận chuyển và phân quyền người dùng. Ứng dụng gồm hai phân hệ chính: **Admin** và **Shipper**, với giao diện riêng biệt và quyền truy cập được kiểm soát thông qua JWT.

---

## MỤC LỤC

1. [Giới thiệu dự án](#1-giới-thiệu-dự-án)
2. [Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
3. [Phạm vi chức năng](#3-phạm-vi-chức-năng)
4. [Kiến trúc hệ thống](#4-kiến-trúc-hệ-thống)
5. [Cấu trúc thư mục](#5-cấu-trúc-thư-mục)
6. [Yêu cầu môi trường](#6-yêu-cầu-môi-trường)
7. [Cài đặt và cấu hình](#7-cài-đặt-và-cấu-hình)
8. [Khởi chạy hệ thống](#8-khởi-chạy-hệ-thống)
9. [Tài khoản đăng nhập](#9-tài-khoản-đăng-nhập)
10. [Danh sách API](#10-danh-sách-api)
11. [Cơ sở dữ liệu](#11-cơ-sở-dữ-liệu)
12. [Bảo mật và phân quyền](#12-bảo-mật-và-phân-quyền)
13. [Lưu ý khi sử dụng](#13-lưu-ý-khi-sử-dụng)

---

## 1. Giới thiệu dự án

Hệ thống được phát triển để quản lý tập trung tài khoản người dùng, hồ sơ nhân viên vận chuyển và hoạt động giao nhận đơn hàng.

Ứng dụng bao gồm hai phân hệ:

- **Admin:** Quản lý tài khoản, hồ sơ nhân viên vận chuyển và quyền truy cập Shipper.
- **Shipper:** Quản lý hồ sơ cá nhân, theo dõi đơn hàng được phân công và cập nhật trạng thái giao hàng.

Mỗi phân hệ có giao diện và quyền truy cập riêng, đảm bảo người dùng chỉ thực hiện được các chức năng được cấp phép.

### Mục tiêu xây dựng

- Tập trung hóa công tác quản lý tài khoản và nhân sự.
- Đơn giản hóa việc quản lý hồ sơ nhân viên vận chuyển.
- Kiểm soát quyền truy cập theo vai trò.
- Hỗ trợ nhân viên vận chuyển theo dõi và cập nhật tiến trình giao hàng.
- Đảm bảo tính nhất quán và an toàn của dữ liệu.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | React, TypeScript, Vite |
| UI Framework | Ant Design |
| Backend | Go, Gin |
| ORM | GORM |
| Authentication | JWT |
| Mã hóa mật khẩu | bcrypt |
| Database | PostgreSQL 16 |
| Công cụ quản lý Database | pgAdmin 4 |

## 3. Phạm vi chức năng

### 3.1. Phân hệ Admin

Admin có quyền quản trị hệ thống và thực hiện các chức năng:

**Quản lý tài khoản**
- Đăng nhập và đăng xuất.
- Xem tổng quan tài khoản và nhân viên.
- Tạo tài khoản Admin và Shipper.
- Cập nhật thông tin tài khoản.
- Khóa hoặc mở khóa tài khoản.

**Quản lý nhân viên vận chuyển**
- Tạo hồ sơ nhân viên vận chuyển.
- Xem danh sách và thông tin chi tiết.
- Cập nhật thông tin hồ sơ.
- Khóa hoặc mở khóa tài khoản nhân viên.

Thông tin hồ sơ bao gồm:
- Họ và tên.
- Email.
- Số điện thoại.
- Địa chỉ.
- Khu vực phụ trách.
- Phương tiện vận chuyển.
- Số CCCD/CMND (không bắt buộc).
- Ghi chú.

Khi tạo hồ sơ nhân viên vận chuyển, hệ thống tự động cấp vai trò Shipper cho tài khoản tương ứng.

**Quản lý phân quyền**
- Quản lý hai vai trò Admin và Shipper.
- Xem mô tả và chức năng của từng vai trò.
- Kiểm soát quyền truy cập theo vai trò được cấp.

### 3.2. Phân hệ Shipper

Nhân viên vận chuyển sử dụng tài khoản do Admin cấp để đăng nhập và thực hiện các chức năng:

**Quản lý hồ sơ cá nhân**
- Xem thông tin cá nhân.
- Cập nhật họ tên, số điện thoại, địa chỉ.
- Cập nhật khu vực phụ trách, phương tiện và ghi chú.

Shipper không được tự thay đổi email, trạng thái tài khoản hoặc vai trò.

**Quản lý đơn hàng được phân công**
- Xem danh sách đơn hàng được giao cho tài khoản của mình.
- Theo dõi thông tin và trạng thái đơn hàng.
- Xác nhận lấy hàng.
- Bắt đầu quá trình giao hàng.
- Xác nhận giao hàng thành công.
- Xác nhận giao hàng thất bại.

Khi xác nhận giao hàng thất bại, Shipper bắt buộc phải nhập lý do.

### 3.3. Các chức năng ngoài phạm vi Admin

Các chức năng sau không thuộc phạm vi quản trị của hệ thống:

- Quản lý Shop.
- Quản lý kho hàng.
- Tiếp nhận và điều phối vận đơn.
- Báo cáo thống kê hoạt động vận hành.

Các bảng dữ liệu liên quan vẫn được duy trì trong PostgreSQL nhằm bảo toàn cấu trúc, quan hệ khóa ngoại và phục vụ nghiệp vụ giao hàng của Shipper.

## 4. Kiến trúc hệ thống

Hệ thống được xây dựng theo mô hình Client – Server, gồm ba thành phần chính:

| Thành phần | Vai trò |
|---|---|
| React Frontend | Cung cấp giao diện và tương tác với người dùng |
| Go Backend | Xử lý nghiệp vụ, xác thực, phân quyền và cung cấp API |
| PostgreSQL | Lưu trữ tài khoản, hồ sơ nhân viên và dữ liệu nghiệp vụ |

Luồng hoạt động:

1. Người dùng đăng nhập trên giao diện Frontend.
2. Frontend gửi thông tin đăng nhập đến Backend.
3. Backend xác thực tài khoản và kiểm tra trạng thái.
4. Backend cấp JWT sau khi đăng nhập thành công.
5. Frontend sử dụng JWT khi gửi các yêu cầu API.
6. Backend kiểm tra JWT và quyền truy cập trước khi xử lý nghiệp vụ.
7. Dữ liệu được truy vấn hoặc cập nhật trong PostgreSQL.

## 5. Cấu trúc thư mục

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
│   ├── go.mod
│   └── go.sum
│
├── frontend/
│   ├── public/
│   │   └── ptit-logo-watermark.png
│   ├── src/
│   │   ├── api/
│   │   ├── auth/
│   │   ├── components/
│   │   └── pages/
│   ├── .env.example
│   ├── package.json
│   └── vite.config.ts
│
├── database/
│   └── ERD_MAPPING.md
│
├── docker-compose.yml
├── setup-local.ps1
├── .gitignore
└── README.md
```

## 6. Yêu cầu môi trường

Trước khi cài đặt, cần chuẩn bị:

| Công cụ | Phiên bản yêu cầu |
|---|---|
| Go | 1.22 trở lên |
| Node.js | 20 trở lên |
| npm | Đi kèm Node.js |
| PostgreSQL | 16 |
| pgAdmin 4 | Phiên bản tương thích |
| Visual Studio Code | Khuyến nghị |

## 7. Cài đặt và cấu hình

### 7.1. Tải mã nguồn

Giải nén dự án và mở thư mục `admin-service` bằng Visual Studio Code.

### 7.2. Tạo cơ sở dữ liệu

Mở pgAdmin 4, kết nối PostgreSQL và tạo database:

```sql
CREATE DATABASE shipment_admin
    WITH OWNER = postgres
    ENCODING = 'UTF8';
```

Nếu database đã tồn tại thì không cần tạo lại.

### 7.3. Cấu hình Backend

Trong thư mục `backend`, sao chép file:

```text
.env.example
```

Thành:

```text
.env
```

Cập nhật các thông số:

```env
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_postgres_password
DB_NAME=shipment_admin
DB_SSLMODE=disable

JWT_SECRET=your_random_secret_at_least_32_characters
ADMIN_PASSWORD=your_admin_password

CORS_ORIGINS=http://127.0.0.1:5173,http://localhost:5173
```

**Lưu ý:**
- `DB_PASSWORD`: Mật khẩu tài khoản PostgreSQL.
- `DB_PORT`: Cổng PostgreSQL đang sử dụng.
- `DB_NAME`: Tên database của dự án.
- `JWT_SECRET`: Khóa bí mật ngẫu nhiên tối thiểu 32 ký tự.
- `ADMIN_PASSWORD`: Mật khẩu Admin khi khởi tạo tài khoản lần đầu, tối thiểu 10 ký tự.

Nếu PostgreSQL sử dụng cổng `15432`, thay `DB_PORT=5432` bằng `DB_PORT=15432`.

Không chia sẻ hoặc đưa file `.env` lên GitHub.

### 7.4. Cấu hình Frontend

Trong thư mục `frontend`, sao chép:

```text
.env.example
```

Thành:

```text
.env
```

Cấu hình địa chỉ Backend:

```env
VITE_API_URL=http://127.0.0.1:8080/api/v1
```

Nếu sử dụng địa chỉ mặc định thì có thể giữ nguyên cấu hình trong `.env.example`.

## 8. Khởi chạy hệ thống

Cần mở hai cửa sổ Terminal riêng biệt để chạy Backend và Frontend.

### Chạy từ thư mục gốc `DC-Post`

Sau khi cài dependencies và cấu hình database, có thể chạy từ thư mục gốc:

```powershell
npm run admin:install
```

Mở hai Terminal tại thư mục gốc:

```powershell
npm run admin:backend
```

```powershell
npm run admin:frontend
```

Kiểm tra bằng `npm run admin:build` và `npm run admin:test`.

### 8.1. Khởi chạy Backend

Mở Terminal thứ nhất tại thư mục gốc dự án:

```powershell
cd backend
```

Cài đặt và đồng bộ các thư viện:

```powershell
go mod tidy
```

Chạy kiểm thử:

```powershell
go test ./...
```

Khởi động máy chủ:

```powershell
go run ./cmd/server
```

Backend mặc định hoạt động tại:

```text
http://127.0.0.1:8080
```

Kiểm tra tình trạng hoạt động:

```text
http://127.0.0.1:8080/health
```

### 8.2. Khởi chạy Frontend

Mở Terminal thứ hai tại thư mục gốc dự án:

```powershell
cd frontend
```

Cài đặt thư viện:

```powershell
npm install
```

Kiểm tra và biên dịch:

```powershell
npm run build
```

Khởi động giao diện:

```powershell
npm run dev
```

Sau khi khởi động thành công, truy cập địa chỉ Vite hiển thị trên Terminal, mặc định:

```text
http://127.0.0.1:5173
```

## 9. Tài khoản đăng nhập

Tài khoản Admin mặc định:

| Thông tin | Giá trị |
|---|---|
| Email | `admin@shipment.local` |
| Mật khẩu | Giá trị `ADMIN_PASSWORD` trong Backend `.env` |

Tài khoản Shipper được tạo và cấp quyền bởi Admin thông qua chức năng quản lý nhân viên vận chuyển.

Không sử dụng chung tài khoản giữa các nhân viên để đảm bảo khả năng xác định người thực hiện nghiệp vụ.

## 10. Danh sách API

Các API được triển khai với tiền tố:

```text
/api/v1
```

### 10.1. Xác thực

| Method | Endpoint | Chức năng |
|---|---|---|
| POST | `/auth/login` | Đăng nhập |
| GET | `/auth/me` | Lấy thông tin tài khoản hiện tại |

### 10.2. Quản lý Admin

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/dashboard/summary` | Thống kê tổng quan |
| GET | `/admin/users` | Danh sách tài khoản |
| POST | `/admin/users` | Tạo tài khoản |
| PUT | `/admin/users/:id` | Cập nhật tài khoản |
| PATCH | `/admin/users/:id/status` | Thay đổi trạng thái tài khoản |
| GET | `/admin/roles` | Danh sách vai trò |

### 10.3. Quản lý Shipper

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/shippers` | Danh sách nhân viên vận chuyển |
| POST | `/admin/shippers` | Tạo hồ sơ Shipper |
| PUT | `/admin/shippers/:id` | Cập nhật hồ sơ Shipper |
| PATCH | `/admin/shippers/:id/status` | Thay đổi trạng thái Shipper |

### 10.4. Nghiệp vụ Shipper

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/shipper/profile` | Xem hồ sơ cá nhân |
| PUT | `/shipper/profile` | Cập nhật hồ sơ cá nhân |
| GET | `/shipper/orders` | Xem đơn được phân công |
| PATCH | `/shipper/orders/:id/status` | Cập nhật trạng thái giao hàng |

Các API yêu cầu xác thực sử dụng JWT theo cơ chế Bearer Token.

## 11. Cơ sở dữ liệu

Hệ thống sử dụng PostgreSQL để lưu trữ dữ liệu.

Cơ sở dữ liệu được tổ chức theo các nhóm nghiệp vụ:

- Tài khoản và phân quyền.
- Hồ sơ Shop và nhân viên vận chuyển.
- Quản lý kho và tồn kho.
- Vận đơn và chi tiết vận đơn.
- Giao nhận và theo dõi trạng thái.
- Thanh toán và hoàn tiền.

Các bảng được liên kết thông qua khóa chính và khóa ngoại nhằm đảm bảo tính nhất quán dữ liệu.

Tài liệu ánh xạ mô hình ERD và cơ sở dữ liệu được trình bày trong:

```text
database/ERD_MAPPING.md
```

**Lưu ý:** Việc thu gọn phạm vi chức năng Admin không đồng nghĩa với việc xóa các bảng dữ liệu nghiệp vụ khỏi PostgreSQL. Những bảng không thuộc giao diện Admin vẫn được giữ để bảo toàn cấu trúc dữ liệu và hỗ trợ các quan hệ đang được sử dụng.

## 12. Bảo mật và phân quyền

Hệ thống áp dụng các nguyên tắc bảo mật:

- Xác thực người dùng bằng JWT.
- Mã hóa mật khẩu bằng bcrypt.
- Kiểm tra vai trò trước khi cho phép truy cập API.
- Phân tách quyền Admin và Shipper.
- Shipper chỉ được xem và xử lý đơn hàng được phân công cho tài khoản của mình.
- Shipper không được tự thay đổi vai trò, email hoặc trạng thái tài khoản.
- API hồ sơ Shipper xác định người dùng từ JWT, không tin `user_id` mục tiêu do Frontend gửi lên.
- Không đưa thông tin đăng nhập, khóa bí mật và file `.env` lên GitHub.

## 13. Lưu ý khi sử dụng

1. Khởi động PostgreSQL trước khi chạy Backend.
2. Kiểm tra cấu hình `.env` nếu Backend không kết nối được database.
3. Backend phải hoạt động trước khi sử dụng các chức năng trên Frontend.
4. Giữ cả hai Terminal Backend và Frontend hoạt động trong quá trình sử dụng.
5. Không xóa các bảng dữ liệu hiện có nếu chưa kiểm tra quan hệ khóa ngoại và các chức năng phụ thuộc.
6. Sao lưu database trước khi thực hiện thay đổi cấu trúc hoặc dữ liệu quan trọng.

---

**HỆ THỐNG QUẢN LÝ NHÂN VIÊN VÀ VẬN CHUYỂN**

*Employee & Shipment Management System*
