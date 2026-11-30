# HỆ THỐNG QUẢN LÝ VẬN ĐƠN — PHÂN HỆ QUẢN TRỊ

Bản triển khai phân hệ Admin theo tài liệu yêu cầu 23 trang và ERD của đồ án. React + TypeScript + Vite + Ant Design + Recharts; Go + Gin + GORM; PostgreSQL; JWT HS256 + bcrypt + RBAC. Giao diện tiếng Việt. Không tự sinh vận đơn, khách hàng, Shop, Shipper hoặc kho mẫu. Khi khởi động lần đầu chỉ khởi tạo các vai trò, danh mục trạng thái và tài khoản quản trị do người vận hành cấu hình.

## 1. Chạy trên máy Windows đã có Go, Node.js, pgAdmin và PostgreSQL 16

**Không ghi đè dự án cũ. Không xóa database `shipment_db`.** Nếu đã chạy bản V2, giữ nguyên database `shipment_admin_v2` và sao chép file `backend/.env` từ bản V2 vào bản admin mới; bỏ qua bước tạo database và chạy setup. Nếu chưa chạy V2, tạo database mới `shipment_admin_v2` bằng pgAdmin: PostgreSQL 16 > Databases > chuột phải Create > Database > tên `shipment_admin_v2`, Owner postgres > Save. Nếu bạn dùng cổng khác 5432, sửa DB_PORT trong backend/.env. Không cần Docker.

1. Tắt backend và frontend cũ bằng Ctrl+C trong từng terminal (tránh trùng cổng 8080/5173).
2. Giải nén `admin.zip`, mở thư mục `admin` bằng VS Code (File > Open Folder). Mở Terminal mới, loại Command Prompt (CMD) hoặc PowerShell. Từ thư mục gốc chứa setup-local.ps1:

```cmd
powershell -ExecutionPolicy Bypass -File .\setup-local.ps1
```

Script hỏi mật khẩu PostgreSQL đã đặt lúc cài và mật khẩu Admin **mới** do bạn lựa chọn (ít nhất 10 ký tự ASCII, tối đa 72). Khi nhập mật khẩu không hiện ký tự trên màn hình là bình thường. Script tự tạo JWT secret ngẫu nhiên và `backend/.env`; không ghi đè nếu file đã có. Email mặc định: `admin@shipment.local`. Có thể đổi ADMIN_EMAIL và ADMIN_NAME trước lần khởi động đầu tiên. Không chia sẻ file .env hoặc chụp màn hình có mật khẩu. Nếu script không chạy, copy `backend/.env.example` thành `backend/.env`, điền DB_PASSWORD, ADMIN_PASSWORD, JWT_SECRET (chuỗi ngẫu nhiên đủ 32 ký tự), DB_NAME=shipment_admin_v2.

3. Terminal 1 (backend), từ thư mục gốc:

```cmd
cd backend
go mod tidy
go test ./...
go run ./cmd/server
```

Go kết nối PostgreSQL và tự tạo bảng bằng GORM. Nếu có lỗi dừng lại ở đúng lệnh lỗi. Khi thấy `API đang chạy tại http://localhost:8080`, truy cập http://localhost:8080/health . Không đóng Terminal này.

4. Terminal 2 (frontend), từ thư mục gốc:

```cmd
cd frontend
npm install
npm run build
npm run dev
```

Truy cập http://localhost:5173 (dùng đúng localhost để khớp CORS). Nếu cổng 5173 đã bị chiếm, tắt frontend cũ. Đăng nhập admin@shipment.local với mật khẩu mới đã chọn ở bước 2. Nếu ADMIN_EMAIL được sửa, dùng email đó. Nếu admin đã tồn tại trong DB, thay ADMIN_PASSWORD trong .env không đổi mật khẩu tài khoản cũ.

## 2. Quy trình làm việc của Admin

Giao diện trắng–đỏ lấy cảm hứng từ ảnh tham khảo: header toàn chiều rộng, sidebar chia nhóm, tìm nhanh chức năng, bảng và biểu mẫu nhất quán, menu thích ứng trên màn hình nhỏ. Dùng biểu tượng vận đơn riêng, không sử dụng logo PTIT. Mã nghiệp vụ và API kế thừa bản V2; không thay đổi database.

- **Tổng quan:** số liệu thực tế, danh sách đơn mới, thống kê tự làm mới 30 giây.
- **Tài khoản:** tạo khách hàng và nhân viên kho, sửa thông tin, đổi mật khẩu, khóa/mở khóa, lọc trạng thái/vai trò. Không tự khóa hoặc thu hồi quyền Admin của tài khoản đang đăng nhập. Tạo hồ sơ Shop và Shipper qua menu chuyên biệt để có cả tài khoản và hồ sơ nghiệp vụ.
- **Shop:** thêm hồ sơ, chủ Shop, địa chỉ, liên hệ, ghi chú, khóa/mở khóa.
- **Shipper:** thêm hồ sơ, khu vực, phương tiện, liên hệ, khóa/mở khóa.
- **Kho:** thêm, sửa, ngừng hoạt động hoặc kích hoạt kho.
- **Vận đơn:** tiếp nhận đơn tại bưu cục, chọn tài khoản gửi, nhập người gửi/nhận, địa chỉ, hàng hóa, khối lượng, phí, COD. Hệ thống sinh mã vận đơn và mã tracking. Lọc theo trạng thái, thời gian, kho, shipper, khu vực, Shop/người gửi. Xem chi tiết, phân công, cập nhật trạng thái theo quy trình, xem lịch sử.
- **Báo cáo:** thống kê theo bộ lọc, biểu đồ theo ngày tạo và trạng thái, bảng hiệu suất theo shipper, kho, Shop/người gửi, khu vực. Tỷ lệ giao thành công = số vận đơn thành công / tổng số vận đơn trong bộ lọc × 100; khi không có đơn hiển thị 0%.
- **Phân quyền:** xem vai trò, gán/thu hồi nhiều vai trò tại trang Tài khoản. Hồ sơ Shop/Shipper đang tồn tại phải giữ vai trò nghiệp vụ tương ứng. Bảo vệ API phía máy chủ; thay đổi quyền và khóa tài khoản được kiểm tra lại trên mỗi request.

## 3. Bài thực hành kiểm thử trước khi nộp

Tạo dữ liệu kiểm thử hợp pháp, không dùng thông tin cá nhân thật nếu không được phép. Bản mới không tự sinh dữ liệu nghiệp vụ. Không nên trình bày dữ liệu kiểm thử như dữ liệu vận hành thực tế.

1. Đăng nhập sai mật khẩu phải thất bại. Đăng nhập đúng bằng Admin phải vào Dashboard.
2. Tạo khách hàng trong Tài khoản. Tạo Shop, Shipper và kho. Thử email trùng (phải bị từ chối). Chỉnh sửa và khóa/mở khóa; refresh trình duyệt xác nhận dữ liệu vẫn còn.
3. Vào Quản lý vận đơn > Tiếp nhận vận đơn. Nhập dữ liệu, chọn tài khoản gửi. Trạng thái đầu tiên là Chờ lấy hàng. Mở chi tiết, chọn Điều phối để gán shipper và kho đang hoạt động.
4. Chuyển theo luồng: Chờ lấy hàng > Đã lấy hàng > Đã nhập kho > Đã xuất kho > Chờ giao > Đang giao hàng > Giao thành công. Mỗi bước kiểm tra nhật ký có thời gian và người cập nhật. Nhánh hủy chỉ từ Chờ lấy hàng; giao thất bại yêu cầu lý do; có thể chuyển thất bại về Chờ giao để giao lại.
5. Thử cập nhật trạng thái không hợp lệ, khóa shipper rồi thử chuyển đơn sang đang giao, khóa kho rồi thử nhập kho. Backend phải từ chối. Admin đang đăng nhập không được tự khóa.
6. Kiểm tra báo cáo theo thời gian/kho/shipper và so sánh với dữ liệu trong pgAdmin. Dữ liệu được tổng hợp theo ngày tạo (múi giờ Việt Nam); nhóm dựa trên người/kho hiện được gán, không phải lịch sử mọi lần phân công.
7. Mở pgAdmin > shipment_admin_v2 > Schemas > public > Tables > Refresh. Query Tool:

```sql
SELECT user_id, full_name, email, status FROM users;
SELECT order_code, receiver_name, created_at FROM orders;
SELECT * FROM order_status_history ORDER BY changed_at DESC;
SELECT u.email, r.role_name FROM users u JOIN user_roles ur ON ur.user_id=u.user_id JOIN roles r ON r.role_id=ur.role_id;
```

8. Kiểm tra API không token: trong CMD mới chạy `curl.exe -i http://localhost:8080/api/v1/admin/users`. Kết quả cần là 401.

## 4. Kiến trúc, giải thích code

`frontend/src/pages`: mỗi trang là một module giao diện. `components/AdminLayout.tsx` xây dựng sidebar/header; `ProtectedRoute.tsx` kiểm tra phiên; `auth/AuthContext.tsx` quản lý phiên; `api/client.ts` cấu hình Axios và gắn Bearer JWT. `orderShared.tsx` chứa danh mục trạng thái, bộ lọc dùng chung.

`backend/cmd/server/main.go`: điểm khởi động, cấu hình CORS, đăng ký REST route. `internal/database/database.go`: kết nối, migrate và khởi tạo danh mục. `internal/models/models.go`: ánh xạ bảng và khóa ngoại. `internal/middleware/auth.go`: kiểm tra chữ ký JWT HS256, hạn dùng, issuer, trạng thái người dùng và vai trò hiện thời trong DB. `internal/handlers/handlers.go`: tài khoản, Shop, Shipper, kho. `internal/handlers/operations.go`: nghiệp vụ vận đơn, điều phối, thống kê, bộ lọc, phân trang, transaction.

Luồng đăng nhập: React gửi email/mật khẩu -> Gin tìm tài khoản -> bcrypt kiểm tra hash -> cấp JWT nếu Admin -> frontend gửi JWT ở header Authorization -> middleware xác minh và truy vấn role hiện tại -> handler xử lý -> GORM/PostgreSQL -> trả JSON -> React cập nhật giao diện.

Luồng trạng thái: API kiểm tra quyền -> transaction khóa dòng orders -> kiểm tra trạng thái hiện tại và điều kiện -> cập nhật orders + shipments -> ghi order_status_history + shipment_tracking_events -> commit; lỗi thì rollback.

## 5. API (prefix /api/v1)

- POST /auth/login, GET /auth/me
- GET /admin/dashboard/summary, GET /admin/statistics, GET /admin/options
- GET/POST /admin/users, PUT /admin/users/:id, PATCH /admin/users/:id/status, GET /admin/roles
- GET/POST /admin/shops, PUT /admin/shops/:id, PATCH /admin/shops/:id/status
- GET/POST /admin/shippers, PUT /admin/shippers/:id, PATCH /admin/shippers/:id/status
- GET/POST /admin/warehouses, PUT /admin/warehouses/:id, PATCH /admin/warehouses/:id/status
- GET/POST /admin/orders, GET /admin/orders/:id, PATCH /admin/orders/:id/dispatch, PATCH /admin/orders/:id/status

## 6. Giới hạn và quyết định thiết kế

Phạm vi là Admin; chưa có các ứng dụng độc lập cho Shop/Shipper/nhân viên kho/khách tra cứu. Tiếp nhận đơn và điều phối ở Admin là lựa chọn mở rộng từ use case nhân viên tạo đơn và nghiệp vụ phân công trong tài liệu. Chưa có GPS live, WebSocket, tích hợp hãng vận chuyển, thanh toán/hoàn tiền thực, tính phí tự động, quản trị tồn kho chi tiết và phân công nhân viên vào kho. Phí/COD được nhập khi tiếp nhận đơn; đây không phải số tiền đã thu thực tế. Danh sách Shop, shipper và kho dùng phân trang phía giao diện, tài khoản và vận đơn dùng phân trang phía API. RBAC là cấp/thu hồi vai trò cố định, không phải trình thiết kế quyền tùy biến từng API. Dùng AutoMigrate trên database mới dành cho đồ án; khi triển khai production cần migration có version, HTTPS, JWT cookie HttpOnly hoặc cơ chế quản lý token an toàn hơn, rate-limit login, audit log đầy đủ, sao lưu, giám sát và kiểm thử bảo mật. JWT hiện lưu localStorage; phù hợp phát triển local nhưng có nguy cơ XSS nếu triển khai thực tế. Server chỉ bind loopback mặc định.

Kiểm tra thực hiện trong môi trường tạo source: gofmt toàn bộ Go; TypeScript transpile syntax (không kiểm tra kiểu với thư viện); chưa thể chạy go test/npm build/kiểm thử PostgreSQL end-to-end vì môi trường không có các dependency và không truy cập được registry. Các lệnh build/test trong mục 1 là bắt buộc để xác nhận trên máy Windows của bạn. Không khẳng định đã kiểm thử vận hành thực tế hoặc đạt chuẩn production.
