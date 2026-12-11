# ShipFlow Admin Service

Dự án độc lập dành cho phân hệ quản trị nhân viên vận chuyển và cổng làm việc của Shipper trong hệ thống ShipFlow.

## 1. Phạm vi chức năng

### Admin
- Đăng nhập bằng tài khoản có vai trò `Admin`.
- Xem tổng quan số lượng tài khoản, hồ sơ Shipper và trạng thái hoạt động.
- Quản lý hồ sơ nhân viên vận chuyển: tạo, cập nhật, khóa/mở khóa và xóa theo quy tắc backend.
- Quản lý tài khoản người dùng trong phạm vi hệ thống.
- Xem các vai trò `Admin` và `Shipper`.
- Theo dõi vị trí Shipper trên bản đồ; nhận cập nhật trực tiếp qua WebSocket.

### Shipper
- Đăng nhập bằng tài khoản do Admin cấp.
- Xem và cập nhật hồ sơ cá nhân theo quyền được cấp.
- Xem các vận đơn được phân công cho tài khoản đang đăng nhập.
- Cập nhật trạng thái lấy hàng/giao hàng theo các quy tắc backend hiện có.
- Bật hoặc tắt chia sẻ vị trí GPS.

> Phân hệ này không triển khai giao diện khách hàng, quản lý Shop, quản lý kho hoặc màn hình điều phối vận đơn của Admin. Các bảng và API cần thiết cho luồng Shipper hiện có vẫn được giữ nguyên để không làm đứt liên kết nghiệp vụ.

## 2. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Frontend | React 18, TypeScript, Vite, Ant Design 5 |
| Bản đồ | Leaflet, React-Leaflet, OpenStreetMap |
| Backend | Go 1.22+, Gin, GORM |
| Xác thực | JWT, bcrypt |
| GPS realtime | Apache Kafka, WebSocket |
| Cơ sở dữ liệu | PostgreSQL 16 |
| Môi trường Kafka | Docker Compose |

Giao diện ShipFlow sử dụng tông navy `#0B1F3A`, xanh `#2563EB`, nền `#F5F8FC`, font Be Vietnam Pro và tương thích laptop, tablet, điện thoại.

## 3. Cấu trúc dự án

```text
admin-service/
├── backend/
│   ├── cmd/server/
│   ├── internal/
│   │   ├── database/
│   │   ├── handlers/
│   │   ├── middleware/
│   │   ├── models/
│   │   └── tracking/
│   ├── .env.example
│   └── go.mod
├── database/
│   └── ERD_MAPPING.md
├── frontend/
│   ├── public/images/
│   └── src/
│       ├── api/
│       ├── auth/
│       ├── components/
│       ├── pages/
│       ├── App.tsx
│       ├── main.tsx
│       └── styles.css
├── docker-compose.yml
├── setup-local.ps1
├── start-admin-service.bat
└── README.md
```

## 4. Yêu cầu môi trường

- Windows 10/11.
- Go 1.22 trở lên.
- Node.js 20 trở lên và npm.
- PostgreSQL 16 đang chạy trên Windows, cổng `5432`.
- Docker Desktop đang chạy để khởi động Kafka.
- Visual Studio Code (khuyến nghị).

## 5. Cấu hình lần đầu

### 5.1. Tạo database

Trong pgAdmin, kết nối PostgreSQL tại `localhost:5432` và tạo database `shipment_admin` nếu database này chưa tồn tại. Nếu đã có database đang sử dụng, giữ nguyên, không xóa hoặc tạo lại.

### 5.2. Tạo file môi trường

Tại thư mục gốc `admin-service`, mở PowerShell và chạy:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Script sẽ hỏi mật khẩu PostgreSQL, email Admin và mật khẩu Admin, sau đó tạo `backend/.env`. Nếu file `.env` đã tồn tại, script không ghi đè.

Có thể tạo thủ công bằng cách sao chép `backend/.env.example` thành `backend/.env`, rồi điền các giá trị thực tế. Không đưa `backend/.env` lên GitHub.

### 5.3. Cấu hình Frontend

`frontend/.env.example` để trống `VITE_API_URL` nhằm sử dụng cùng hostname với trình duyệt. Với chạy local, API mặc định là `http://localhost:8080/api/v1`.

## 6. Chạy dự án

Đảm bảo PostgreSQL 16 đã hoạt động và Docker Desktop đã mở.

### Cách nhanh trên Windows

Nhấp đúp `start-admin-service.bat`. Script sẽ khởi động Kafka, mở cửa sổ Backend và Frontend riêng. Lần đầu chạy, script sẽ cài dependency Frontend nếu chưa có `node_modules`.

### Cách chạy thủ công

**Terminal 1 – Kafka** (tại thư mục gốc `admin-service`):

```powershell
docker compose up -d kafka
docker compose ps
```

**Terminal 2 – Backend**:

```powershell
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Backend mặc định chạy tại `http://localhost:8080`. Kiểm tra:

```text
http://localhost:8080/health
```

**Terminal 3 – Frontend**:

```powershell
cd frontend
npm install
npm run dev
```

Frontend chạy tại `http://localhost:5173`.

## 7. Các đường dẫn giao diện

| Đường dẫn | Vai trò | Chức năng |
|---|---|---|
| `/login` | Admin, Shipper | Đăng nhập |
| `/` | Admin | Tổng quan |
| `/shippers` | Admin | Quản lý nhân viên vận chuyển |
| `/users` | Admin | Quản lý tài khoản |
| `/roles` | Admin | Vai trò và phân quyền |
| `/tracking` | Admin | Theo dõi GPS |
| `/profile` | Admin | Tài khoản của tôi |
| `/delivery` | Shipper | Đơn hàng được phân công |
| `/delivery/profile` | Shipper | Hồ sơ cá nhân |
| `/delivery/location` | Shipper | Chia sẻ vị trí GPS |

Các đường dẫn, API, JWT, middleware và phân quyền được giữ theo source gốc trong ZIP đầu vào.

## 8. Lưu ý GPS

- Trình duyệt Shipper gửi tọa độ đến Backend qua API có JWT; không kết nối Kafka trực tiếp.
- Backend phát sự kiện vào topic `shipper-gps`; Kafka Consumer lưu vị trí mới nhất vào PostgreSQL và cập nhật Admin qua WebSocket.
- Trang lấy GPS nên mở tại `http://localhost:5173/delivery/location` trên chính máy Shipper để trình duyệt cho phép Geolocation.
- Bản đồ OpenStreetMap cần Internet để tải tile bản đồ.

## 9. Ghi chú khi thay thế thư mục cũ

1. Dừng các tiến trình Frontend/Backend cũ đang chạy.
2. Sao lưu thư mục `admin-service` cũ và file `backend/.env` nếu đã có.
3. Giải nén ZIP mới để thu được một thư mục tên `admin-service`.
4. Chép `backend/.env` cũ sang dự án mới nếu muốn giữ cấu hình database/JWT/Admin hiện tại; không thay bằng giá trị mẫu.
5. Mở đúng thư mục `admin-service` mới trong VS Code, không mở thư mục `DC-Post` hoặc `Customer-service`.
6. Chạy `start-admin-service.bat` hoặc làm theo mục 6.

Không xóa database PostgreSQL hiện tại khi thay thư mục mã nguồn.

## 10. Tích hợp đặt đơn và tự động phân công Shipper

Source Admin Service ban đầu chỉ có API để Shipper xem các đơn đã được gán (`GET /api/v1/shipper/orders`). Truy vấn này lọc theo `shipments.shipper_id = user_id` của tài khoản đang đăng nhập. Vì vậy, nếu Customer Service chỉ tạo bản ghi `orders` hoặc tạo `shipments` nhưng để `shipper_id` rỗng thì đơn sẽ không xuất hiện trong tài khoản Shipper.

Phiên bản này bổ sung luồng tích hợp server-to-server:

1. Khi Backend Customer/Client tạo đơn, gọi Admin Service để tạo đơn và phân công trong cùng một transaction; hoặc, nếu Customer Service đã ghi đơn vào cùng database, gọi API phân công theo `order_id` ngay sau khi tạo đơn.
2. Admin Service ưu tiên tài khoản `shipper.demo@gmail.com` nếu tài khoản này đang hoạt động. Nếu tài khoản mẫu bị khóa, hệ thống chọn Shipper đang hoạt động khác.
3. Hệ thống tạo hoặc cập nhật bản ghi `shipments`, điền `shipper_id` bằng **`users.user_id`**, đồng thời tạo sự kiện lịch sử giao nhận.
4. Shipper đăng nhập, mở `/delivery` và tải lại danh sách để thấy đơn được phân công.
5. Khách hàng tra cứu tiến trình bằng mã đơn hoặc mã vận đơn qua API công khai.

### 10.1. Cấu hình

Khi chạy `setup-local.ps1` lần đầu, script tự sinh `INTEGRATION_API_KEY` ngẫu nhiên và lưu vào `backend/.env`. Nếu bạn đã có `backend/.env` từ trước, hãy tự bổ sung các biến dưới đây vào cuối file (đặt một khóa ngẫu nhiên dài ít nhất 32 ký tự):

```env
INTEGRATION_API_KEY=thay-bang-chuoi-bi-mat-ngau-nhien-it-nhat-32-ky-tu
MOCK_SHIPPER_ENABLED=true
MOCK_SHIPPER_EMAIL=shipper.demo@gmail.com
MOCK_SHIPPER_PASSWORD=Shipper@123
MOCK_SHIPPER_NAME=Shipper Demo
MOCK_SHIPPER_AREA=Toàn khu vực
MOCK_SHIPPER_VEHICLE_PLATE=MOCK-001
```

Khởi động lại Backend. Khi chạy `Seed()`, hệ thống tự tạo tài khoản và hồ sơ Shipper mẫu nếu chưa có. Nếu tài khoản đã tồn tại, hệ thống không ghi đè mật khẩu hoặc tự mở khóa tài khoản đó.

**Tài khoản kiểm thử mặc định khi được tạo mới:**

- Email: `shipper.demo@gmail.com`
- Mật khẩu: `Shipper@123`

Chỉ dùng thông tin này cho môi trường demo local; đổi mật khẩu và khóa tích hợp trước khi triển khai hoặc chia sẻ hệ thống. Không đưa `INTEGRATION_API_KEY` vào React/frontend hoặc GitHub. Với môi trường không cần Shipper mẫu, đặt `MOCK_SHIPPER_ENABLED=false`.

### 10.2. Cách A - Customer Service gọi một API để tạo đơn và tự phân công

**Endpoint:** `POST http://localhost:8080/api/v1/integrations/orders`

**Header:** `X-Integration-Key: <INTEGRATION_API_KEY>` và `Content-Type: application/json`.

Ví dụ JSON:

```json
{
  "customer_id": 12,
  "order_code": "DH-2026-0001",
  "sender_name": "Shop Demo",
  "sender_phone": "0900000000",
  "sender_address": "Địa chỉ người gửi",
  "receiver_name": "Nguyen Van A",
  "receiver_phone": "0911111111",
  "receiver_address": "Địa chỉ người nhận",
  "area": "Da Nang",
  "goods": "Hang hoa demo",
  "weight": 1.5,
  "note": "Giao trong gio hanh chinh",
  "total_amount": 150000,
  "cod_amount": 150000,
  "payment_method": "COD"
}
```

API trả về đơn hàng kèm `shipment.shipper_id`, thông tin Shipper được phân công và `shipment.tracking_code`. Gọi lại cùng `order_code` và cùng `customer_id` không tạo đơn trùng; hệ thống kiểm tra và bổ sung phân công nếu đơn chưa có Shipper.

Ví dụ gọi từ **Backend Node.js** của Customer Service:

```js
const response = await fetch('http://localhost:8080/api/v1/integrations/orders', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'X-Integration-Key': process.env.INTEGRATION_API_KEY,
  },
  body: JSON.stringify(orderPayload),
});

const result = await response.json();
if (!response.ok) throw new Error(result.message || 'Không thể tạo đơn');
return result.data;
```

`customer_id` phải là `users.user_id` có thật trong database dùng chung với Admin Service. Nếu Customer Service đang dùng database riêng, cần đồng bộ/mapping tài khoản khách hàng trước; không được truyền một ID chỉ tồn tại ở database khác.

### 10.3. Cách B - Customer Service đã tự tạo đơn trong database dùng chung

Nếu bạn của bạn đã có API tạo đơn riêng và API đó đã insert thành công vào bảng `orders`, sau khi nhận được `order_id`, gọi tiếp:

**Endpoint:** `POST http://localhost:8080/api/v1/integrations/orders/{order_id}/assign`

**Header:** `X-Integration-Key: <INTEGRATION_API_KEY>`.

Ví dụ:

```js
await fetch(`http://localhost:8080/api/v1/integrations/orders/${createdOrder.order_id}/assign`, {
  method: 'POST',
  headers: { 'X-Integration-Key': process.env.INTEGRATION_API_KEY },
});
```

API này tạo `shipments` nếu chưa có, hoặc gán Shipper vào shipment đang để trống. Nếu đơn đã có Shipper thì giữ nguyên phân công hiện tại.

### 10.4. API tra cứu đơn hàng

**Endpoint:** `GET http://localhost:8080/api/v1/tracking/{order_code_hoặc_tracking_code}`

Ví dụ:

```text
GET http://localhost:8080/api/v1/tracking/DH-2026-0001
GET http://localhost:8080/api/v1/tracking/SF-DH-2026-0001
```

API không yêu cầu đăng nhập và chỉ trả mã đơn, mã vận đơn, trạng thái, thời điểm tạo/giao thành công và dòng thời gian xử lý. API không trả số điện thoại, địa chỉ hoặc thông tin cá nhân của khách hàng/Shipper.

### 10.5. Kiểm tra sau khi tích hợp

1. Khởi động PostgreSQL và Backend Admin Service; kiểm tra `http://localhost:8080/health`.
2. Đăng nhập bằng tài khoản Shipper mẫu để xác nhận tài khoản được tạo.
3. Từ Backend Customer Service gọi API tạo đơn ở mục 10.2, hoặc gọi API phân công ở mục 10.3.
4. Kiểm tra response có `shipment.shipper_id` khác `null` và `shipment.shipper` có thông tin Shipper.
5. Đăng nhập Shipper, mở `/delivery`, bấm **Làm mới**; đơn phải xuất hiện.
6. Dùng mã đơn hoặc mã vận đơn gọi API ở mục 10.4 để kiểm tra tra cứu.

Lưu ý: Admin Service không thể tự biết một đơn vừa được tạo trong database riêng của một service khác. Hai service phải dùng chung database hoặc Backend Customer Service phải gọi một trong hai API tích hợp nêu trên. Không cần merge toàn bộ code của các nhánh chỉ để phân công Shipper; điểm nối giữa hai phần là API backend này.
