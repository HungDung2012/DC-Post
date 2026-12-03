# Hệ thống quản lý vận đơn

Đồ án xây dựng hệ thống quản lý vận đơn gồm giao diện quản trị và giao diện dành cho nhân viên vận chuyển. Frontend sử dụng React, TypeScript, Vite và Ant Design. Backend sử dụng Go, Gin, GORM và PostgreSQL. Hệ thống xác thực bằng JWT, mã hóa mật khẩu bằng bcrypt và kiểm tra quyền theo vai trò.

## 1. Yêu cầu cài đặt

- Go 1.22 trở lên
- Node.js 20 trở lên và npm
- PostgreSQL 16 và pgAdmin
- Visual Studio Code hoặc trình soạn thảo mã nguồn tương đương

## 2. Cài đặt và chạy chương trình

1. Giải nén thư mục `admin-service` và mở thư mục này bằng VS Code.
2. Mở pgAdmin, tạo database tên `shipment_admin`, người sở hữu là `postgres`.
3. Mở Terminal tại thư mục `admin-service`, chạy lệnh:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

4. Nhập mật khẩu PostgreSQL và tạo mật khẩu cho tài khoản quản trị. Chương trình sẽ tạo file `backend/.env` và sinh khóa JWT. Không chia sẻ file `.env` vì file có thông tin kết nối và khóa bí mật.
5. Mở Terminal thứ nhất để chạy backend:

```powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Khi terminal hiển thị địa chỉ `http://localhost:8080`, mở trình duyệt và kiểm tra `http://localhost:8080/health`.

6. Mở Terminal thứ hai để chạy frontend:

```powershell
cd frontend
npm install
npm run build
npm run dev
```

7. Truy cập `http://localhost:5173` để sử dụng hệ thống. Tài khoản quản trị mặc định là `admin@shipment.local`; mật khẩu là mật khẩu đã tạo ở bước 3.

Nếu không sử dụng script cài đặt, sao chép `backend/.env.example` thành `backend/.env`, sau đó điền `DB_PASSWORD`, `ADMIN_PASSWORD` và `JWT_SECRET`. Khóa `JWT_SECRET` cần có ít nhất 32 ký tự. Đảm bảo database `shipment_admin` đã được tạo trước khi chạy backend.

## 3. Chức năng của quản trị viên

- **Tổng quan:** xem số lượng vận đơn, tài khoản, Shop, nhân viên vận chuyển và kho.
- **Quản lý tài khoản:** tạo, chỉnh sửa, khóa hoặc mở khóa tài khoản; phân quyền người dùng.
- **Quản lý Shop:** lưu thông tin Shop và tài khoản đăng nhập.
- **Quản lý nhân viên vận chuyển:** tạo tài khoản, lưu số điện thoại, khu vực phụ trách, phương tiện và trạng thái hoạt động.
- **Quản lý kho:** thêm, sửa và cập nhật trạng thái kho.
- **Quản lý vận đơn:** tiếp nhận vận đơn, xem chi tiết, phân công nhân viên vận chuyển và kho, cập nhật trạng thái, xem lịch sử xử lý.
- **Báo cáo thống kê:** tổng hợp vận đơn theo thời gian, trạng thái, nhân viên vận chuyển, kho, Shop và khu vực.
- **Phân quyền:** quản lý các vai trò Admin, Shop, Warehouse Staff, Shipper và Customer. Vai trò Shipper được hiển thị là “Nhân viên vận chuyển”. Hồ sơ nhân viên vận chuyển cần được tạo tại chức năng quản lý nhân viên vận chuyển.

## 4. Chức năng của nhân viên vận chuyển

Nhân viên vận chuyển đăng nhập bằng email và mật khẩu được quản trị viên cấp. Sau khi đăng nhập, hệ thống chuyển đến trang “Đơn hàng được phân công”. Nhân viên chỉ xem được những vận đơn đang được phân công cho tài khoản của mình.

Các thao tác gồm:

- Xem mã vận đơn, mã theo dõi, thông tin người gửi, người nhận, địa chỉ và hàng hóa.
- Xác nhận đã lấy hàng khi đơn ở trạng thái “Chờ lấy hàng”.
- Bắt đầu giao hàng khi đơn ở trạng thái “Đã lấy hàng” hoặc “Chờ giao”.
- Xác nhận giao thành công khi đơn ở trạng thái “Đang giao hàng”.
- Xác nhận giao thất bại và nhập lý do. Lý do là thông tin bắt buộc.
- Xem số lượng đơn được phân công theo các trạng thái và lọc danh sách vận đơn.

Nhân viên vận chuyển không được xem đơn của người khác, tự phân công vận đơn hoặc truy cập các chức năng quản trị. Backend kiểm tra quyền và người được phân công trước khi trả dữ liệu hoặc cập nhật trạng thái.

## 5. Quy trình kiểm tra

1. Đăng nhập bằng tài khoản quản trị.
2. Tạo một tài khoản Shop, một nhân viên vận chuyển và một kho.
3. Tạo vận đơn, sau đó mở chi tiết và phân công nhân viên vận chuyển.
4. Đăng xuất, đăng nhập bằng email và mật khẩu của nhân viên vận chuyển vừa tạo. Kiểm tra danh sách chỉ hiển thị vận đơn được phân công.
5. Thử xác nhận lấy hàng, bắt đầu giao hàng và xác nhận giao thành công. Kiểm tra trạng thái vận đơn thay đổi ở giao diện quản trị.
6. Tạo một vận đơn khác để kiểm tra trường hợp giao thất bại. Khi chọn giao thất bại, hệ thống yêu cầu nhập lý do.
7. Thử truy cập API quản trị bằng tài khoản nhân viên vận chuyển. Backend phải từ chối quyền truy cập.
8. Kiểm tra lịch sử vận đơn để xác nhận thời gian và người thực hiện các thao tác đã được lưu.

## 6. Cấu trúc chương trình

```text
admin-service/
├── backend/
│   ├── cmd/server/                 Điểm khởi động máy chủ
│   └── internal/
│       ├── database/               Kết nối và khởi tạo cơ sở dữ liệu
│       ├── handlers/               Xử lý các yêu cầu API
│       ├── middleware/             Xác thực và kiểm tra quyền
│       └── models/                 Các mô hình dữ liệu
├── database/                       Tài liệu ánh xạ ERD
├── frontend/
│   └── src/
│       ├── api/                    Cấu hình gọi API
│       ├── auth/                   Quản lý phiên đăng nhập
│       ├── components/             Các thành phần giao diện
│       └── pages/                  Các trang chức năng
├── setup-local.ps1                 Script tạo cấu hình chạy cục bộ
└── README.md
```

## 7. Một số API chính

Các API sử dụng tiền tố `/api/v1`.

- `POST /auth/login`, `GET /auth/me`
- `GET /admin/dashboard/summary`, `GET /admin/statistics`, `GET /admin/options`
- `GET/POST /admin/users`, `PUT /admin/users/:id`, `PATCH /admin/users/:id/status`
- `GET/POST /admin/shops`, `PUT /admin/shops/:id`, `PATCH /admin/shops/:id/status`
- `GET/POST /admin/shippers`, `PUT /admin/shippers/:id`, `PATCH /admin/shippers/:id/status`
- `GET/POST /admin/warehouses`, `PUT /admin/warehouses/:id`, `PATCH /admin/warehouses/:id/status`
- `GET/POST /admin/orders`, `GET /admin/orders/:id`, `PATCH /admin/orders/:id/dispatch`, `PATCH /admin/orders/:id/status`
- `GET /shipper/orders`, `PATCH /shipper/orders/:id/status`

## 8. Lưu ý

Chương trình sử dụng dữ liệu PostgreSQL và không tự tạo vận đơn, Shop, nhân viên vận chuyển hoặc kho mẫu. Cần tạo dữ liệu qua giao diện quản trị trước khi kiểm tra các chức năng nghiệp vụ. Chức năng định vị GPS trực tiếp, kết nối đơn vị vận chuyển bên ngoài và thanh toán trực tuyến chưa nằm trong phạm vi chương trình.
