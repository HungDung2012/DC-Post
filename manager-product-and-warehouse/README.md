# DC-Post — Warehouse và xử lý đơn gửi

Module quản lý danh mục, tồn kho và xử lý vận đơn Customer, gồm Go API và React
frontend. Đơn gửi được tạo tại Customer; Warehouse nhận mã vận đơn, xử lý trạng
thái và gọi API Customer để đọc thông tin. Luồng bán sản phẩm theo SKU đã được bỏ.

| Chủ sở hữu | Dữ liệu |
| --- | --- |
| Customer | Khách, người gửi/nhận, hàng khai báo, phí, thanh toán/hoàn tiền |
| Warehouse | Sản phẩm, kho, tồn, tiếp nhận/phân công/trạng thái/lịch sử vận đơn |
| Admin | Nhân sự, shipper, GPS |

Không đọc database service khác và không giữ bản sao snapshot để phục vụ API.
Schema đích: Customer 7 bảng không thay đổi, Warehouse 9 bảng, Admin 5 bảng.
GPS cho khách vẫn đi qua các API Customer → Warehouse/Admin đã có.

## Chạy và cấu hình

Sao chép `.env.example` thành `.env`, điền cấu hình cho đúng môi trường. Không
dùng giá trị ví dụ làm secret. Docker Compose cung cấp PostgreSQL, migration,
API cổng 8082 và frontend cổng 3000 trên network `dc-post-net`.

Các biến cho tích hợp: `CUSTOMER_BASE_URL`, `CUSTOMER_READ_API_KEY`,
`ADMIN_BASE_URL`, `ADMIN_API_KEY`, `INTERNAL_API_KEY`, `JWT_SECRET`, `DB_DSN`.
Key đọc Customer phải khớp `INTERNAL_WAREHOUSE_READ_API_KEY` phía Customer;
key nhân sự khớp `INTERNAL_STAFF_API_KEY` phía Admin. Key trống vô hiệu hóa
quyền truy cập tương ứng. Customer giữ API/DB hiện có và thêm API đọc nội bộ.

Nâng cấp DB cũ trước khi khởi động API mới theo
[hướng dẫn migration](./migrations/README.md). Dữ liệu legacy chưa đối soát sẽ
chặn khởi động thay vì bị xóa. Với DB mới/đã nâng cấp:

```powershell
docker compose up --build
```

Frontend reverse proxy `/api/` và `/health` tới API. Địa chỉ service trong
container phải dùng hostname truy cập được từ network, không dùng `localhost`
để trỏ tới container khác.

## API và giao diện

Admin/Staff xem `/api/v1/customer-parcels` và chi tiết theo mã vận đơn. API ghép
`customer` từ Customer với `operation` cục bộ; đơn chưa tiếp nhận có operation
null. Các API danh mục, kho, nhập/xuất/kiểm kê và tracking được giữ. `/orders*`,
thanh toán/hoàn tiền nội bộ Warehouse và `POST /shipments` tạo từ SKU đã bỏ.

Giao diện có danh sách/chi tiết đơn gửi, phí vận chuyển, trạng thái và liên kết
tra cứu hành trình. Khách không được xem danh sách đơn của mọi Customer.

## Kiểm thử

```powershell
go test ./... -count=1
cd frontend
npm test
npm run build
```

Diễn tập migration PostgreSQL dùng `OWNERSHIP_TEST_DSN` trỏ tới database thử
nghiệm riêng rồi chạy `go test ./migrations -run TestPostgresOwnership -count=1`.
Mỗi case tạo schema riêng; không đặt DSN của DB ứng dụng đang dùng.

## Tài liệu

- [Ngữ cảnh và phạm vi](./docs/00_Project_Context_And_Scope_Guard.md)
- [Yêu cầu](./docs/01_SRS_Specification.md)
- [Thiết kế hệ thống/DB](./docs/02_System_And_Database_Design.md)
- [Kiến trúc mã](./docs/03_Folder_And_Code_Architecture.md)
- [Đặc tả API](./docs/04_API_Specification.md)
- [Kế hoạch](./docs/superpowers/plans/2026-12-07-service-data-ownership.md)
- [Báo cáo 3NF và bảng thừa](./docs/reviews/2026-12-07-database-normalization-audit.md)
