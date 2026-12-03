# HỆ THỐNG QUẢN LÝ VẬN ĐƠN

**Đồ án xây dựng hệ thống quản lý vận đơn với giao diện quản trị và giao diện dành cho nhân viên vận chuyển.**

Hệ thống hỗ trợ quản lý tài khoản, phân quyền người dùng, Shop, nhân viên vận chuyển, kho hàng, vận đơn và quá trình giao nhận. Quản trị viên có thể tiếp nhận, điều phối và theo dõi vận đơn; nhân viên vận chuyển có thể đăng nhập để xem và cập nhật trạng thái những đơn hàng được phân công.

---

## MỤC LỤC

1. [Giới thiệu hệ thống](#1-giới-thiệu-hệ-thống)
2. [Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
3. [Yêu cầu cài đặt](#3-yêu-cầu-cài-đặt)
4. [Cài đặt và chạy chương trình](#4-cài-đặt-và-chạy-chương-trình)
5. [Chức năng quản trị viên](#5-chức-năng-quản-trị-viên)
6. [Chức năng nhân viên vận chuyển](#6-chức-năng-nhân-viên-vận-chuyển)
7. [Quy trình nghiệp vụ](#7-quy-trình-nghiệp-vụ)
8. [Quy trình kiểm thử](#8-quy-trình-kiểm-thử)
9. [Cấu trúc thư mục](#9-cấu-trúc-thư-mục)
10. [Các API chính](#10-các-api-chính)
11. [Cơ sở dữ liệu](#11-cơ-sở-dữ-liệu)
12. [Giới hạn của hệ thống](#12-giới-hạn-của-hệ-thống)

---

## 1. Giới thiệu hệ thống

Hệ thống quản lý vận đơn được xây dựng nhằm hỗ trợ quá trình tiếp nhận, quản lý và theo dõi việc giao nhận hàng hóa.

Chương trình gồm hai phân hệ chính:

- **Phân hệ quản trị:** Dành cho quản trị viên, hỗ trợ quản lý tài khoản, Shop, nhân viên vận chuyển, kho hàng, vận đơn và thống kê.
- **Phân hệ nhân viên vận chuyển:** Dành cho nhân viên giao hàng, hỗ trợ xem danh sách đơn được phân công và cập nhật tiến trình giao nhận.

Hệ thống sử dụng mô hình Client - Server. Frontend đảm nhiệm việc hiển thị và tương tác với người dùng; Backend xử lý nghiệp vụ, xác thực, phân quyền và trao đổi dữ liệu với PostgreSQL.

### Mục tiêu xây dựng

- Quản lý tập trung thông tin vận đơn và người dùng.
- Hỗ trợ phân công nhân viên vận chuyển.
- Theo dõi trạng thái giao hàng trong quá trình thực hiện.
- Lưu lịch sử thao tác để phục vụ kiểm tra.
- Kiểm soát quyền truy cập theo vai trò người dùng.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ | Vai trò |
|---|---|---|
| Frontend | React | Xây dựng giao diện |
| Ngôn ngữ Frontend | TypeScript | Phát triển mã nguồn có kiểu dữ liệu |
| Công cụ xây dựng | Vite | Chạy và đóng gói ứng dụng |
| Thư viện giao diện | Ant Design | Xây dựng các thành phần giao diện |
| Backend | Go | Xử lý nghiệp vụ phía máy chủ |
| Web Framework | Gin | Xây dựng REST API |
| ORM | GORM | Làm việc với cơ sở dữ liệu |
| Database | PostgreSQL | Lưu trữ dữ liệu |
| Xác thực | JWT | Xác thực phiên đăng nhập |
| Mã hóa mật khẩu | bcrypt | Bảo vệ mật khẩu người dùng |

### Mô hình hoạt động

```text
       NGƯỜI DÙNG
            |
            v
     REACT + TYPESCRIPT
            |
            v
        REST API
            |
            v
        GO + GIN
            |
       JWT + RBAC
            |
            v
       GORM ORM
            |
            v
       POSTGRESQL
```

## 3. Yêu cầu cài đặt

Trước khi chạy chương trình, cần chuẩn bị:

| Phần mềm | Yêu cầu |
|---|---|
| Go | Phiên bản 1.22 trở lên |
| Node.js | Phiên bản 20 trở lên |
| npm | Đi kèm Node.js |
| PostgreSQL | Phiên bản 16 |
| pgAdmin | Công cụ quản lý PostgreSQL |
| Visual Studio Code | Môi trường lập trình |

## 4. Cài đặt và chạy chương trình

### Chạy từ thư mục gốc DC-Post

Frontend và Backend nằm tại `admin-service/frontend` và `admin-service/backend`.
Khi mở toàn bộ repository `DC-Post` trong VS Code, có thể chạy các lệnh sau
ngay tại thư mục gốc (cần cài Go và Node.js theo mục 3):

```powershell
# Cài thư viện Frontend nếu chưa có
npm run admin:install

# Terminal thứ nhất: chạy Backend
npm run admin:backend
```

```powershell
# Terminal thứ hai: chạy Frontend
npm run admin:frontend
```

Kiểm tra bản build Frontend bằng `npm run admin:build` và kiểm thử Backend
bằng `npm run admin:test`. Các lệnh Backend tự chuyển vào `admin-service/backend`
để Go tìm đúng `go.mod` và đọc đúng file `.env` trong thư mục này.

Nếu chưa có `admin-service/backend/.env`, chạy
`powershell -ExecutionPolicy Bypass -File .\admin-service\setup-local.ps1`
từ thư mục gốc. PostgreSQL và database `shipment_admin` cần hoạt động trước khi
khởi chạy Backend. Nếu dùng Docker Compose, chạy
`docker compose -f admin-service/docker-compose.yml up -d db` và đặt
`DB_PORT=15432` trong `admin-service/backend/.env`.

Các bước chi tiết bên dưới được chạy từ thư mục `admin-service`.

### Bước 1. Mở mã nguồn

Mở thư mục `admin-service` bằng Visual Studio Code. Nếu Terminal đang ở thư mục
gốc `DC-Post`, chuyển vào thư mục dịch vụ trước:

```powershell
cd .\admin-service
```

### Bước 2. Tạo cơ sở dữ liệu

Mở pgAdmin và tạo database với thông tin:

| Thuộc tính | Giá trị |
|---|---|
| Database | `shipment_admin` |
| Owner | `postgres` |

Đảm bảo PostgreSQL đang hoạt động và thông tin kết nối chính xác.

### Bước 3. Tạo cấu hình môi trường

Mở Terminal tại thư mục gốc `admin-service`, chạy:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Nhập mật khẩu PostgreSQL và thiết lập mật khẩu mới cho tài khoản quản trị.

Script sẽ tạo file `backend/.env` và sinh khóa JWT phục vụ xác thực.

**Lưu ý:** Không đưa file `.env` lên GitHub hoặc chia sẻ thông tin kết nối cơ sở dữ liệu và khóa bí mật.

### Bước 4. Khởi chạy Backend

Mở Terminal thứ nhất tại thư mục `admin-service`:

```powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Khi Backend khởi động thành công, truy cập:

`http://localhost:8080/health`

Địa chỉ API:

`http://localhost:8080`

Giữ Terminal Backend hoạt động trong quá trình sử dụng.

### Bước 5. Khởi chạy Frontend

Mở Terminal thứ hai tại thư mục `admin-service`:

```powershell
cd frontend
npm install
npm run build
npm run dev
```

Khi Frontend khởi động thành công, truy cập:

**http://localhost:5173**

### Bước 6. Đăng nhập quản trị

| Thông tin | Giá trị |
|---|---|
| Email mặc định | `admin@shipment.local` |
| Mật khẩu | Mật khẩu đã thiết lập ở bước 3 |

Mật khẩu sử dụng là mật khẩu do người cài đặt tạo trong quá trình thiết lập, không phải mật khẩu cố định của chương trình.

### Cấu hình thủ công

Nếu không sử dụng script `setup-local.ps1`, thực hiện:

1. Sao chép `backend/.env.example` thành `backend/.env`.
2. Điền các thông tin `DB_PASSWORD`, `ADMIN_PASSWORD` và `JWT_SECRET`.
3. Đảm bảo `JWT_SECRET` có ít nhất 32 ký tự.
4. Kiểm tra tên database và thông tin kết nối trước khi chạy Backend.

## 5. Chức năng quản trị viên

Quản trị viên có quyền quản lý và theo dõi các hoạt động chính của hệ thống.

| Chức năng | Nội dung |
|---|---|
| Tổng quan | Theo dõi số lượng vận đơn, tài khoản, Shop, nhân viên vận chuyển và kho |
| Quản lý tài khoản | Tạo, chỉnh sửa, khóa và mở khóa tài khoản |
| Phân quyền | Quản lý vai trò và quyền truy cập |
| Quản lý Shop | Lưu thông tin Shop và tài khoản đăng nhập |
| Quản lý nhân viên vận chuyển | Tạo tài khoản, quản lý khu vực, phương tiện và trạng thái |
| Quản lý kho | Thêm, sửa và cập nhật trạng thái kho |
| Quản lý vận đơn | Tiếp nhận, xem chi tiết và cập nhật vận đơn |
| Điều phối giao hàng | Phân công nhân viên vận chuyển và kho |
| Lịch sử xử lý | Theo dõi quá trình thay đổi trạng thái |
| Thống kê | Tổng hợp vận đơn theo thời gian, trạng thái, nhân viên, kho, Shop và khu vực |

### Các vai trò trong hệ thống

| Vai trò | Tên hiển thị | Chức năng |
|---|---|---|
| Admin | Quản trị viên | Quản lý toàn bộ hệ thống |
| Shop | Cửa hàng | Vai trò dành cho Shop |
| Warehouse Staff | Nhân viên kho | Vai trò dành cho nhân viên kho |
| Shipper | Nhân viên vận chuyển | Thực hiện giao nhận hàng |
| Customer | Khách hàng | Vai trò khách hàng |

Hồ sơ nhân viên vận chuyển được tạo thông qua chức năng quản lý nhân viên vận chuyển. Vai trò Shipper được hiển thị trên giao diện bằng tên “Nhân viên vận chuyển”.

## 6. Chức năng nhân viên vận chuyển

Nhân viên vận chuyển đăng nhập bằng email và mật khẩu do quản trị viên cấp.

Sau khi đăng nhập, hệ thống chuyển đến giao diện **Đơn hàng được phân công**.

### Các chức năng chính

| Chức năng | Mô tả |
|---|---|
| Xem danh sách đơn | Hiển thị các vận đơn được phân công cho tài khoản |
| Xem chi tiết | Xem mã đơn, người gửi, người nhận, địa chỉ và hàng hóa |
| Xác nhận lấy hàng | Cập nhật khi đã nhận hàng |
| Bắt đầu giao hàng | Chuyển đơn sang trạng thái đang giao |
| Giao thành công | Xác nhận hoàn tất quá trình giao hàng |
| Giao thất bại | Xác nhận giao không thành công và nhập lý do |
| Lọc vận đơn | Lọc danh sách theo trạng thái |
| Thống kê đơn | Theo dõi số lượng đơn được phân công theo trạng thái |

### Quy trình cập nhật trạng thái

```text
       CHỜ LẤY HÀNG
              |
              v
       ĐÃ LẤY HÀNG
              |
              v
       ĐANG GIAO HÀNG
          /       \
         v         v
   GIAO THÀNH    GIAO
     CÔNG       THẤT BẠI
                   |
                   v
              NHẬP LÝ DO
```

Nhân viên vận chuyển chỉ được xem và xử lý những vận đơn được phân công cho tài khoản của mình.

Backend kiểm tra danh tính, vai trò và thông tin phân công trước khi trả dữ liệu hoặc thực hiện cập nhật trạng thái.

Nhân viên vận chuyển không được tự phân công vận đơn hoặc truy cập các chức năng quản trị.

## 7. Quy trình nghiệp vụ

Quy trình xử lý vận đơn cơ bản được thực hiện theo các bước:

1. Quản trị viên đăng nhập hệ thống.
2. Tạo hoặc quản lý tài khoản Shop, nhân viên vận chuyển và kho.
3. Tiếp nhận và tạo vận đơn.
4. Xem chi tiết vận đơn và thực hiện phân công nhân viên vận chuyển.
5. Nhân viên vận chuyển đăng nhập và xem danh sách đơn được giao.
6. Nhân viên xác nhận lấy hàng và bắt đầu giao hàng.
7. Cập nhật kết quả giao hàng thành công hoặc thất bại.
8. Hệ thống ghi nhận trạng thái và lịch sử thao tác.
9. Quản trị viên kiểm tra kết quả xử lý trên giao diện quản trị.

## 8. Quy trình kiểm thử

Để kiểm tra các chức năng chính, thực hiện theo trình tự:

| STT | Nội dung kiểm thử | Kết quả mong đợi |
|---:|---|---|
| 1 | Đăng nhập tài khoản Admin | Đăng nhập thành công |
| 2 | Tạo tài khoản Shop | Lưu được tài khoản |
| 3 | Tạo nhân viên vận chuyển | Tạo được hồ sơ và tài khoản |
| 4 | Tạo kho | Lưu được thông tin kho |
| 5 | Tạo vận đơn | Vận đơn được lưu |
| 6 | Phân công nhân viên | Đơn được gắn với nhân viên được chọn |
| 7 | Đăng nhập nhân viên | Hiển thị đơn được phân công |
| 8 | Xác nhận lấy hàng | Trạng thái được cập nhật |
| 9 | Bắt đầu giao hàng | Trạng thái chuyển sang đang giao |
| 10 | Giao thành công | Ghi nhận kết quả giao hàng |
| 11 | Giao thất bại | Bắt buộc nhập lý do |
| 12 | Kiểm tra lịch sử | Lưu thời gian và người thao tác |
| 13 | Truy cập API quản trị bằng tài khoản Shipper | Backend từ chối truy cập |

## 9. Cấu trúc thư mục

```text
admin-service/
│
├── backend/
│   ├── cmd/
│   │   └── server/                  # Điểm khởi động máy chủ
│   │
│   ├── internal/
│   │   ├── database/                # Kết nối cơ sở dữ liệu
│   │   ├── handlers/                # Xử lý API và nghiệp vụ
│   │   ├── middleware/              # Xác thực và phân quyền
│   │   └── models/                  # Các mô hình dữ liệu
│   │
│   ├── go.mod
│   └── .env.example
│
├── database/                        # Tài liệu ánh xạ ERD
│
├── frontend/
│   ├── src/
│   │   ├── api/                     # Gọi API
│   │   ├── auth/                    # Quản lý đăng nhập
│   │   ├── components/              # Thành phần giao diện
│   │   └── pages/                   # Các trang chức năng
│   │
│   ├── package.json
│   └── vite.config.ts
│
├── setup-local.ps1                  # Thiết lập môi trường
├── docker-compose.yml
└── README.md
```

## 10. Các API chính

Tất cả API nghiệp vụ sử dụng tiền tố `/api/v1`.

### 10.1. Xác thực

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| POST | `/auth/login` | Đăng nhập |
| GET | `/auth/me` | Lấy thông tin tài khoản hiện tại |

### 10.2. Quản trị và thống kê

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/dashboard/summary` | Thống kê tổng quan |
| GET | `/admin/statistics` | Thống kê hệ thống |
| GET | `/admin/options` | Dữ liệu lựa chọn |

### 10.3. Quản lý tài khoản

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/users` | Danh sách tài khoản |
| POST | `/admin/users` | Tạo tài khoản |
| PUT | `/admin/users/:id` | Cập nhật tài khoản |
| PATCH | `/admin/users/:id/status` | Cập nhật trạng thái |
| GET | `/admin/roles` | Danh sách vai trò |

### 10.4. Quản lý Shop

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/shops` | Danh sách Shop |
| POST | `/admin/shops` | Tạo Shop |
| PUT | `/admin/shops/:id` | Cập nhật Shop |
| PATCH | `/admin/shops/:id/status` | Cập nhật trạng thái |

### 10.5. Quản lý nhân viên vận chuyển

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/shippers` | Danh sách nhân viên |
| POST | `/admin/shippers` | Tạo nhân viên |
| PUT | `/admin/shippers/:id` | Cập nhật thông tin |
| PATCH | `/admin/shippers/:id/status` | Cập nhật trạng thái |

### 10.6. Quản lý kho

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/warehouses` | Danh sách kho |
| POST | `/admin/warehouses` | Tạo kho |
| PUT | `/admin/warehouses/:id` | Cập nhật kho |
| PATCH | `/admin/warehouses/:id/status` | Cập nhật trạng thái |

### 10.7. Quản lý vận đơn

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/admin/orders` | Danh sách vận đơn |
| POST | `/admin/orders` | Tạo vận đơn |
| GET | `/admin/orders/:id` | Chi tiết vận đơn |
| PATCH | `/admin/orders/:id/dispatch` | Phân công giao hàng |
| PATCH | `/admin/orders/:id/status` | Cập nhật trạng thái |

### 10.8. Nhân viên vận chuyển

| Phương thức | Endpoint | Chức năng |
|---|---|---|
| GET | `/shipper/orders` | Danh sách đơn được phân công |
| PATCH | `/shipper/orders/:id/status` | Cập nhật trạng thái giao hàng |

## 11. Cơ sở dữ liệu

Hệ thống sử dụng PostgreSQL để lưu trữ dữ liệu.

Các bảng được tổ chức theo những nhóm nghiệp vụ:

- **Tài khoản và phân quyền:** `users`, `roles`, `user_roles`.
- **Hồ sơ nghiệp vụ:** `shops`, `shippers`.
- **Kho hàng:** `warehouses`, `warehouse_staff`.
- **Vận đơn:** `orders`, `order_statuses`, `order_items`, `order_status_history`.
- **Giao nhận:** `shipments`, `shipment_statuses`, `shipment_items`, `shipment_tracking_events`.
- **Sản phẩm và tồn kho:** `products`, `inventory`, `inventory_transactions`.
- **Thanh toán:** `payments`, `refunds`.

Các bảng liên kết thông qua khóa chính và khóa ngoại. Trong phạm vi chương trình, mỗi vận đơn có tối đa một bản ghi trong `shipments`.

Đặc biệt, `shipments.shipper_id` tham chiếu đến `users.user_id`, không tham chiếu đến `shippers.shipper_id`.

Các thao tác cập nhật trạng thái được thực hiện trong transaction để đảm bảo dữ liệu nghiệp vụ và lịch sử được lưu đồng bộ.

Tài liệu chi tiết về cấu trúc và mối quan hệ giữa các bảng được trình bày trong thư mục `database/`.

## 12. Giới hạn của hệ thống

Trong phạm vi đồ án, chương trình tập trung vào quản lý vận đơn và quá trình giao nhận thông qua hai phân hệ quản trị và nhân viên vận chuyển.

Một số chức năng chưa nằm trong phạm vi triển khai:

- Định vị GPS trực tiếp nhân viên vận chuyển.
- Kết nối với các đơn vị vận chuyển bên ngoài.
- Thanh toán trực tuyến.
- Tự động tạo dữ liệu mẫu cho vận đơn, Shop, nhân viên vận chuyển và kho.

Để kiểm tra các chức năng nghiệp vụ, người quản trị cần tạo dữ liệu thông qua giao diện quản trị trước khi thực hiện các bước tiếp theo.

---

**Dự án: Hệ thống quản lý vận đơn**

Frontend: React, TypeScript, Vite, Ant Design.

Backend: Go, Gin, GORM.

Database: PostgreSQL.
