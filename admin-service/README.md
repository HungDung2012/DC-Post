::: {align="center"}
# HỆ THỐNG QUẢN LÝ VẬN ĐƠN

**Đồ án xây dựng hệ thống quản lý vận đơn với phân hệ quản trị và phân
hệ nhân viên vận chuyển.**

[![Go](https://img.shields.io/badge/Backend-Go-00ADD8?logo=go&logoColor=white)](https://go.dev/)
[![React](https://img.shields.io/badge/Frontend-React-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![License](https://img.shields.io/badge/Project-Student%20Project-lightgrey)](#)
:::

------------------------------------------------------------------------

## Mục lục

-   [1. Giới thiệu](#1-giới-thiệu)
-   [2. Công nghệ sử dụng](#2-công-nghệ-sử-dụng)
-   [3. Yêu cầu cài đặt](#3-yêu-cầu-cài-đặt)
-   [4. Cài đặt và chạy chương trình](#4-cài-đặt-và-chạy-chương-trình)
-   [5. Chức năng quản trị viên](#5-chức-năng-quản-trị-viên)
-   [6. Chức năng nhân viên vận
    chuyển](#6-chức-năng-nhân-viên-vận-chuyển)
-   [7. Quy trình nghiệp vụ](#7-quy-trình-nghiệp-vụ)
-   [8. Kiểm thử chương trình](#8-kiểm-thử-chương-trình)
-   [9. Cấu trúc thư mục](#9-cấu-trúc-thư-mục)
-   [10. Các API chính](#10-các-api-chính)
-   [11. Cơ sở dữ liệu](#11-cơ-sở-dữ-liệu)
-   [12. Giới hạn của hệ thống](#12-giới-hạn-của-hệ-thống)

------------------------------------------------------------------------

## 1. Giới thiệu

Hệ thống quản lý vận đơn được xây dựng nhằm hỗ trợ việc tiếp nhận, quản
lý, điều phối và theo dõi quá trình giao nhận hàng hóa. Chương trình gồm
hai phân hệ chính:

-   **Phân hệ quản trị:** dành cho quản trị viên, hỗ trợ quản lý tài
    khoản, phân quyền, Shop, nhân viên vận chuyển, kho hàng, vận đơn và
    thống kê.
-   **Phân hệ nhân viên vận chuyển:** dành cho nhân viên giao hàng, hỗ
    trợ xem các đơn được phân công và cập nhật tiến trình giao nhận.

Hệ thống hoạt động theo mô hình Client - Server. Frontend đảm nhiệm hiển
thị và tương tác với người dùng; Backend xử lý nghiệp vụ, xác thực, phân
quyền và trao đổi dữ liệu với PostgreSQL.

### Mục tiêu

-   Quản lý tập trung thông tin tài khoản và vận đơn.
-   Hỗ trợ điều phối vận đơn cho nhân viên vận chuyển và kho.
-   Theo dõi trạng thái giao hàng trong quá trình thực hiện.
-   Lưu lịch sử thao tác để phục vụ tra cứu, kiểm tra.
-   Kiểm soát quyền truy cập theo vai trò người dùng.

### Mô hình hoạt động

``` mermaid
flowchart TD
    A[Người dùng] --> B[Frontend - React và TypeScript]
    B --> C[REST API]
    C --> D[Backend - Go và Gin]
    D --> E[Xác thực JWT và phân quyền]
    D --> F[GORM]
    F --> G[(PostgreSQL)]
```

## 2. Công nghệ sử dụng

  Thành phần           Công nghệ    Vai trò
  -------------------- ------------ -------------------------------------
  Frontend             React        Xây dựng giao diện người dùng
  Ngôn ngữ Frontend    TypeScript   Phát triển mã nguồn có kiểu dữ liệu
  Công cụ xây dựng     Vite         Chạy và đóng gói ứng dụng
  Thư viện giao diện   Ant Design   Xây dựng các thành phần giao diện
  Backend              Go           Xử lý nghiệp vụ phía máy chủ
  Web Framework        Gin          Xây dựng REST API
  ORM                  GORM         Làm việc với cơ sở dữ liệu
  Database             PostgreSQL   Lưu trữ dữ liệu
  Xác thực             JWT          Xác thực phiên đăng nhập
  Mã hóa mật khẩu      bcrypt       Băm mật khẩu người dùng

## 3. Yêu cầu cài đặt

Cài đặt các phần mềm sau trước khi chạy chương trình:

  Phần mềm             Phiên bản yêu cầu
  -------------------- --------------------------------------
  Go                   1.22 trở lên
  Node.js              20 trở lên
  npm                  Đi kèm Node.js
  PostgreSQL           16
  pgAdmin              Phiên bản tương thích với PostgreSQL
  Visual Studio Code   Phiên bản hiện hành

## 4. Cài đặt và chạy chương trình

> Thực hiện các lệnh tại thư mục gốc `admin-service`, trừ khi có ghi chú
> khác.

### Bước 1. Mở mã nguồn

Giải nén dự án và mở thư mục `admin-service` bằng Visual Studio Code.
Trong VS Code, chọn **Terminal → New Terminal** để mở cửa sổ dòng lệnh.

### Bước 2. Tạo cơ sở dữ liệu

Mở pgAdmin, kết nối đến máy chủ PostgreSQL và tạo database với thông
tin:

  Thuộc tính   Giá trị
  ------------ ------------------
  Database     `shipment_admin`
  Owner        `postgres`

Đảm bảo PostgreSQL đang hoạt động và ghi nhớ thông tin kết nối để sử
dụng ở bước cấu hình.

### Bước 3. Tạo cấu hình môi trường

Tại Terminal ở thư mục gốc `admin-service`, chạy:

``` powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Nhập mật khẩu PostgreSQL và thiết lập mật khẩu cho tài khoản quản trị
theo yêu cầu của script. Script tạo file `backend/.env` và sinh khóa JWT
phục vụ xác thực.

**Lưu ý bảo mật:**

-   Không chia sẻ file `backend/.env`.
-   Không đưa mật khẩu, khóa JWT hoặc thông tin kết nối thật lên GitHub.
-   Nếu không sử dụng script, có thể sao chép `backend/.env.example`
    thành `backend/.env`, sau đó điền các giá trị cấu hình cần thiết.
-   `JWT_SECRET` cần có ít nhất 32 ký tự.

### Bước 4. Khởi chạy Backend

Mở Terminal thứ nhất tại thư mục gốc dự án và chạy lần lượt:

``` powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Khi máy chủ khởi động thành công, mở trình duyệt và truy cập:

-   Kiểm tra trạng thái: `http://localhost:8080/health`
-   Địa chỉ Backend: `http://localhost:8080`

Giữ Terminal này hoạt động trong suốt quá trình sử dụng chương trình.

### Bước 5. Khởi chạy Frontend

Mở Terminal thứ hai tại thư mục gốc dự án và chạy:

``` powershell
cd frontend
npm install
npm run build
npm run dev
```

Khi Vite khởi động thành công, truy cập:

**http://localhost:5173**

Giữ Terminal Frontend hoạt động trong khi sử dụng website.

### Bước 6. Đăng nhập quản trị

  Thông tin        Giá trị
  ---------------- --------------------------------
  Email mặc định   `admin@shipment.local`
  Mật khẩu         Mật khẩu đã thiết lập ở Bước 3

Mật khẩu quản trị do người cài đặt thiết lập trong quá trình chạy
script, không phải mật khẩu cố định được công khai trong mã nguồn.

### Cấu hình thủ công (nếu không dùng script)

1.  Sao chép `backend/.env.example` thành `backend/.env`.
2.  Điền các giá trị cấu hình, trong đó có `DB_PASSWORD`,
    `ADMIN_PASSWORD` và `JWT_SECRET`.
3.  Đảm bảo `JWT_SECRET` có ít nhất 32 ký tự.
4.  Kiểm tra tên database, máy chủ, cổng và tài khoản PostgreSQL trước
    khi chạy Backend.

## 5. Chức năng quản trị viên

Quản trị viên có quyền quản lý và theo dõi các hoạt động chính của hệ
thống.

  -----------------------------------------------------------------------
  Chức năng                           Nội dung
  ----------------------------------- -----------------------------------
  Tổng quan                           Theo dõi số lượng vận đơn, tài
                                      khoản, Shop, nhân viên vận chuyển
                                      và kho

  Quản lý tài khoản                   Tạo, chỉnh sửa, khóa và mở khóa tài
                                      khoản

  Phân quyền                          Quản lý vai trò và quyền truy cập

  Quản lý Shop                        Lưu thông tin Shop và tài khoản
                                      đăng nhập

  Quản lý nhân viên vận chuyển        Tạo tài khoản, quản lý khu vực,
                                      phương tiện và trạng thái

  Quản lý kho                         Thêm, sửa và cập nhật trạng thái
                                      kho

  Quản lý vận đơn                     Tiếp nhận, xem chi tiết và cập nhật
                                      vận đơn

  Điều phối giao hàng                 Phân công nhân viên vận chuyển và
                                      kho

  Lịch sử xử lý                       Theo dõi quá trình thay đổi trạng
                                      thái

  Thống kê                            Tổng hợp vận đơn theo thời gian,
                                      trạng thái, nhân viên, kho, Shop và
                                      khu vực
  -----------------------------------------------------------------------

### Các vai trò trong hệ thống

  Vai trò           Tên hiển thị           Chức năng
  ----------------- ---------------------- --------------------------------
  Admin             Quản trị viên          Quản lý hệ thống
  Shop              Cửa hàng               Vai trò dành cho Shop
  Warehouse Staff   Nhân viên kho          Vai trò dành cho nhân viên kho
  Shipper           Nhân viên vận chuyển   Thực hiện giao nhận hàng
  Customer          Khách hàng             Vai trò khách hàng

Hồ sơ nhân viên vận chuyển được tạo thông qua chức năng quản lý nhân
viên vận chuyển. Vai trò `Shipper` được hiển thị trên giao diện bằng tên
"Nhân viên vận chuyển".

## 6. Chức năng nhân viên vận chuyển

Nhân viên vận chuyển đăng nhập bằng email và mật khẩu do quản trị viên
cấp. Sau khi đăng nhập, hệ thống chuyển đến giao diện quản lý các đơn
hàng được phân công.

### Các chức năng chính

  -----------------------------------------------------------------------
  Chức năng                           Mô tả
  ----------------------------------- -----------------------------------
  Xem danh sách đơn                   Hiển thị các vận đơn được phân công
                                      cho tài khoản

  Xem chi tiết                        Xem mã đơn, người gửi, người nhận,
                                      địa chỉ và hàng hóa

  Xác nhận lấy hàng                   Cập nhật khi đã nhận hàng

  Bắt đầu giao hàng                   Cập nhật trạng thái đang giao

  Giao thành công                     Xác nhận hoàn tất quá trình giao
                                      hàng

  Giao thất bại                       Xác nhận giao không thành công và
                                      nhập lý do

  Lọc vận đơn                         Lọc danh sách theo trạng thái

  Thống kê đơn                        Theo dõi số lượng đơn được phân
                                      công theo trạng thái
  -----------------------------------------------------------------------

### Quy trình cập nhật trạng thái

``` mermaid
flowchart TD
    A[Chờ lấy hàng] --> B[Đã lấy hàng]
    B --> C[Đang giao hàng]
    C --> D[Giao thành công]
    C --> E[Giao thất bại]
    E --> F[Nhập lý do giao thất bại]
```

Nhân viên vận chuyển chỉ được xem và xử lý những vận đơn được phân công
cho tài khoản của mình. Backend kiểm tra danh tính, vai trò và thông tin
phân công trước khi trả dữ liệu hoặc thực hiện cập nhật trạng thái.

Nhân viên vận chuyển không được tự phân công vận đơn hoặc truy cập các
chức năng quản trị.

## 7. Quy trình nghiệp vụ

Quy trình xử lý vận đơn cơ bản được thực hiện theo trình tự:

1.  Quản trị viên đăng nhập hệ thống.
2.  Tạo hoặc quản lý tài khoản Shop, nhân viên vận chuyển và thông tin
    kho.
3.  Tiếp nhận và tạo vận đơn.
4.  Xem chi tiết vận đơn, thực hiện phân công nhân viên vận chuyển và
    kho.
5.  Nhân viên vận chuyển đăng nhập và xem danh sách đơn được giao.
6.  Nhân viên xác nhận lấy hàng và cập nhật quá trình giao hàng.
7.  Cập nhật kết quả giao hàng thành công hoặc thất bại.
8.  Hệ thống ghi nhận trạng thái và lịch sử thao tác.
9.  Quản trị viên kiểm tra kết quả xử lý trên giao diện quản trị.

## 8. Kiểm thử chương trình

Có thể kiểm tra các chức năng chính theo bảng sau:

  ------------------------------------------------------------------------
                           STT Nội dung kiểm thử     Kết quả mong đợi
  ---------------------------- --------------------- ---------------------
                             1 Đăng nhập tài khoản   Đăng nhập thành công
                               Admin                 

                             2 Tạo tài khoản Shop    Lưu được tài khoản

                             3 Tạo nhân viên vận     Tạo được tài khoản và
                               chuyển                hồ sơ

                             4 Tạo kho               Lưu được thông tin
                                                     kho

                             5 Tạo vận đơn           Vận đơn được lưu

                             6 Phân công nhân viên   Vận đơn được gắn với
                                                     nhân viên được chọn

                             7 Đăng nhập nhân viên   Hiển thị các đơn được
                                                     phân công

                             8 Xác nhận lấy hàng     Trạng thái được cập
                                                     nhật

                             9 Bắt đầu giao hàng     Trạng thái chuyển
                                                     sang đang giao

                            10 Giao thành công       Ghi nhận kết quả giao
                                                     hàng

                            11 Giao thất bại         Yêu cầu nhập lý do

                            12 Kiểm tra lịch sử      Lưu thời gian và
                                                     người thao tác

                            13 Truy cập API quản trị Backend từ chối truy
                               bằng tài khoản        cập
                               Shipper               
  ------------------------------------------------------------------------

Các kết quả trong bảng là tiêu chí mong đợi khi kiểm thử; cần chạy
chương trình thực tế để xác nhận từng chức năng.

## 9. Cấu trúc thư mục

``` text
admin-service/
├── backend/
│   ├── cmd/
│   │   └── server/                 # Điểm khởi động máy chủ
│   ├── internal/
│   │   ├── database/               # Kết nối cơ sở dữ liệu
│   │   ├── handlers/               # Xử lý API và nghiệp vụ
│   │   ├── middleware/             # Xác thực và phân quyền
│   │   └── models/                 # Các mô hình dữ liệu
│   ├── go.mod
│   └── .env.example
├── database/                       # Tài liệu ánh xạ ERD
├── frontend/
│   ├── public/                     # Tài nguyên tĩnh
│   ├── src/
│   │   ├── api/                    # Gọi API
│   │   ├── auth/                   # Quản lý đăng nhập
│   │   ├── components/             # Thành phần giao diện
│   │   └── pages/                  # Các trang chức năng
│   ├── package.json
│   └── vite.config.ts
├── setup-local.ps1                 # Thiết lập môi trường cục bộ
├── docker-compose.yml
└── README.md
```

## 10. Các API chính

Các API nghiệp vụ sử dụng tiền tố `/api/v1`.

### 10.1. Xác thực

  Phương thức   Endpoint        Chức năng
  ------------- --------------- ----------------------------------
  POST          `/auth/login`   Đăng nhập
  GET           `/auth/me`      Lấy thông tin tài khoản hiện tại

### 10.2. Quản trị và thống kê

  Phương thức   Endpoint                     Chức năng
  ------------- ---------------------------- --------------------
  GET           `/admin/dashboard/summary`   Thống kê tổng quan
  GET           `/admin/statistics`          Thống kê hệ thống
  GET           `/admin/options`             Dữ liệu lựa chọn

### 10.3. Quản lý tài khoản

  Phương thức   Endpoint                    Chức năng
  ------------- --------------------------- ---------------------
  GET           `/admin/users`              Danh sách tài khoản
  POST          `/admin/users`              Tạo tài khoản
  PUT           `/admin/users/:id`          Cập nhật tài khoản
  PATCH         `/admin/users/:id/status`   Cập nhật trạng thái
  GET           `/admin/roles`              Danh sách vai trò

### 10.4. Quản lý Shop

  Phương thức   Endpoint                    Chức năng
  ------------- --------------------------- ---------------------
  GET           `/admin/shops`              Danh sách Shop
  POST          `/admin/shops`              Tạo Shop
  PUT           `/admin/shops/:id`          Cập nhật Shop
  PATCH         `/admin/shops/:id/status`   Cập nhật trạng thái

### 10.5. Quản lý nhân viên vận chuyển

  Phương thức   Endpoint                       Chức năng
  ------------- ------------------------------ ---------------------
  GET           `/admin/shippers`              Danh sách nhân viên
  POST          `/admin/shippers`              Tạo nhân viên
  PUT           `/admin/shippers/:id`          Cập nhật thông tin
  PATCH         `/admin/shippers/:id/status`   Cập nhật trạng thái

### 10.6. Quản lý kho

  Phương thức   Endpoint                         Chức năng
  ------------- -------------------------------- ---------------------
  GET           `/admin/warehouses`              Danh sách kho
  POST          `/admin/warehouses`              Tạo kho
  PUT           `/admin/warehouses/:id`          Cập nhật kho
  PATCH         `/admin/warehouses/:id/status`   Cập nhật trạng thái

### 10.7. Quản lý vận đơn

  Phương thức   Endpoint                       Chức năng
  ------------- ------------------------------ ---------------------
  GET           `/admin/orders`                Danh sách vận đơn
  POST          `/admin/orders`                Tạo vận đơn
  GET           `/admin/orders/:id`            Chi tiết vận đơn
  PATCH         `/admin/orders/:id/dispatch`   Phân công giao hàng
  PATCH         `/admin/orders/:id/status`     Cập nhật trạng thái

### 10.8. Nhân viên vận chuyển

  Phương thức   Endpoint                       Chức năng
  ------------- ------------------------------ -------------------------------
  GET           `/shipper/orders`              Danh sách đơn được phân công
  PATCH         `/shipper/orders/:id/status`   Cập nhật trạng thái giao hàng

## 11. Cơ sở dữ liệu

Hệ thống sử dụng PostgreSQL để lưu trữ dữ liệu. Các bảng được tổ chức
theo nhóm nghiệp vụ:

  -----------------------------------------------------------------------
  Nhóm nghiệp vụ                      Các bảng
  ----------------------------------- -----------------------------------
  Tài khoản và phân quyền             `users`, `roles`, `user_roles`

  Hồ sơ nghiệp vụ                     `shops`, `shippers`

  Kho hàng                            `warehouses`, `warehouse_staff`

  Vận đơn                             `orders`, `order_statuses`,
                                      `order_items`,
                                      `order_status_history`

  Giao nhận                           `shipments`, `shipment_statuses`,
                                      `shipment_items`,
                                      `shipment_tracking_events`

  Sản phẩm và tồn kho                 `products`, `inventory`,
                                      `inventory_transactions`

  Thanh toán                          `payments`, `refunds`
  -----------------------------------------------------------------------

### Một số quan hệ cần lưu ý

-   `shops.user_id` tham chiếu tài khoản trong `users`.
-   `shippers.user_id` tham chiếu tài khoản trong `users`.
-   `shipments.shipper_id` tham chiếu `users.user_id`, không tham chiếu
    `shippers.shipper_id`.
-   Trong phạm vi chương trình, mỗi vận đơn có tối đa một bản ghi trong
    `shipments`.
-   Các thao tác cập nhật trạng thái được thực hiện trong transaction để
    dữ liệu vận đơn và lịch sử được lưu đồng bộ.

Tài liệu chi tiết về cấu trúc và mối quan hệ giữa các bảng được trình
bày trong thư mục `database/`.

## 12. Giới hạn của hệ thống

Trong phạm vi đồ án, chương trình tập trung vào quản lý vận đơn và quá
trình giao nhận thông qua hai phân hệ quản trị và nhân viên vận chuyển.

Các chức năng chưa nằm trong phạm vi triển khai:

-   Định vị GPS trực tiếp nhân viên vận chuyển.
-   Kết nối với các đơn vị vận chuyển bên ngoài.
-   Thanh toán trực tuyến.
-   Tự động tạo dữ liệu mẫu cho vận đơn, Shop, nhân viên vận chuyển và
    kho.

Để kiểm tra các chức năng nghiệp vụ, quản trị viên cần tạo dữ liệu thông
qua giao diện quản trị trước khi thực hiện các bước tiếp theo.

------------------------------------------------------------------------

::: {align="center"}
**ĐỒ ÁN: HỆ THỐNG QUẢN LÝ VẬN ĐƠN**

Frontend: React · TypeScript · Vite · Ant Design

Backend: Go · Gin · GORM

Database: PostgreSQL
:::
