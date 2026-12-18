# Rà soát 3NF và quyền sở hữu dữ liệu — 07/12/2026

## Kết luận theo kiến trúc đã chốt

Customer là nguồn dữ liệu đơn gửi duy nhất. Admin và Warehouse không giữ bảng
sao chép để phục vụ API của mình; các service gọi HTTP API của chủ sở hữu dữ liệu.
Luồng bán sản phẩm theo SKU tại Warehouse đã được người dùng xác nhận loại bỏ.
Danh mục sản phẩm, kho và nhập/xuất/kiểm kê thủ công vẫn được giữ.

Kết luận cũ rằng "khác database nên có thể giữ các bảng trùng miền" đã được thay
thế bởi quyết định này. Chuẩn 3NF trong một database không tự bảo đảm đúng ranh
giới microservice. Tên bảng giống nhau ở hai service cũng không đủ để kết luận
trùng dữ liệu; cần xét thực thể và quyền sở hữu.

| Service | Trước | Sau migration | Dữ liệu sở hữu |
| --- | ---: | ---: | --- |
| Customer | 7 | 7 | Khách hàng, đơn gửi, hàng khai báo, thanh toán/hoàn tiền vận chuyển |
| Admin | 21 | 5 | Tài khoản/role nhân sự, hồ sơ shipper, GPS |
| Warehouse | 17 | 9 | Danh mục, kho, tồn kho và nghiệp vụ xử lý đơn gửi |
| Tổng | 45 | 21 | Giảm 24 bảng nghiệp vụ trùng hoặc thuộc luồng đã bỏ |

Các số trên là bảng ứng dụng được khai báo bởi code/migration; không tính bảng
theo dõi phiên bản migration. Đây là schema đích, không phải xác nhận DB đang
chạy đã được nâng cấp. Không chạy migration vào DB hiện có của người dùng.

## Các bảng được giữ

**Customer, giữ nguyên toàn bộ schema và dữ liệu:** `users`, `roles`, `user_roles`,
`shipments`, `shipment_items`, `payments`, `refunds`.

**Admin:** `staff_accounts`, `staff_roles`, `staff_account_roles`, `shippers`,
`shipper_locations`. Ba bảng định danh nhân sự được đổi tên từ bảng cũ, giữ ID.
Không dùng Customer `users` làm nguồn đăng nhập nhân viên: tài khoản nhân viên
và tài khoản khách là hai miền định danh khác nhau.

**Warehouse:** `products`, `warehouses`, `warehouse_staff`, `inventory`,
`inventory_transactions`, `shipment_operations`, `shipment_statuses`,
`shipment_tracking_events`, `shipment_idempotency_records`.

`shipment_operations` chứa mã vận đơn Customer và trạng thái xử lý vật lý, kho
hiện tại, tham chiếu shipper, thời điểm xử lý. Bảng này không chứa người gửi,
người nhận, Customer ID, hàng khai báo hoặc phí vận chuyển. `accepted_at` là thời
điểm Warehouse tiếp nhận, không phải bản sao thời điểm tạo đơn tại Customer.

## Cách xử lý các bảng thừa

| Nhóm cũ | Thay đổi |
| --- | --- |
| Bảng kho/sản phẩm/tồn kho/đơn/trạng thái/thanh toán/hoàn tiền trong Admin | Bỏ model, seed và truy vấn cục bộ; lấy nghiệp vụ vận đơn qua API Warehouse |
| Warehouse `orders`, `order_items`, `order_statuses`, `order_status_history`, `payments`, `refunds`, `shipment_items` | Ngừng luồng bán hàng và bỏ bảng khi preflight chứng minh không còn dữ liệu cần giữ |
| Warehouse `customer_parcel_details` | Lấy snapshot trực tiếp từ Customer; chỉ bỏ bản sao cũ sau xuất dữ liệu và đối soát |
| Warehouse `shipments` hỗn hợp ORDER/CUSTOMER_PARCEL | Chuyển phần nghiệp vụ đơn gửi thành `shipment_operations`; loại cột đơn bán, phí/COD và tham chiếu khách |
| Warehouse truy vấn bảng `users` | Gọi API nhân sự Admin, không truy cập DB service khác |

Không gộp bảng xuyên database: việc đó tạo lại database dùng chung và trái yêu
cầu microservice. Phần trùng được quy về service sở hữu; các service khác ghép
response API trong bộ nhớ. Không chuyển doanh thu hàng hóa cũ thành phí gửi hàng.

## Đánh giá 3NF

Không phát hiện phụ thuộc hàm đã biết buộc phải gộp thêm các bảng đích. Những
bảng sau có mục đích riêng và không phải bảng thừa:

- `inventory`: một số dư cho cặp `(warehouse_id, product_id)` duy nhất;
  `inventory_transactions`: nhiều biến động của số dư, cần giữ lịch sử.
- `shipment_statuses`: mã/tên trạng thái; `shipment_operations`: trạng thái hiện
  tại; `shipment_tracking_events`: nhiều lần quét/chuyển trạng thái.
- `shipment_idempotency_records`: kết quả lệnh theo khóa yêu cầu; không thể thay
  bằng lịch sử quét vì cần phát hiện gửi lại cùng khóa với payload khác.
- `staff_account_roles`: quan hệ nhiều-nhiều nhân sự/role; `shipper_locations`:
  nhiều mẫu GPS theo thời gian của một shipper.
- `shipment_items` Customer: hàng khách khai báo, không phải bản sao danh mục
  sản phẩm SKU Warehouse.

Tên, điện thoại, địa chỉ trên đơn Customer là snapshot nghiệp vụ tại thời điểm
gửi hàng; không tự coi là phụ thuộc bắc cầu qua tài khoản khách. Không sửa schema
Customer theo yêu cầu người dùng. Nhận định 3NF dựa trên khóa, thuộc tính và quy
tắc nghiệp vụ trong mã nguồn; không khẳng định đã kiểm tra mọi dữ liệu thực tế.

## API và GPS

- Customer bổ sung API đọc nội bộ list/detail/batch, bắt buộc authority
  `SHIPMENT_READ` và API key riêng; không thay API khách hàng hiện có.
- Warehouse ghép canonical Customer với trạng thái xử lý cục bộ qua
  `/api/v1/customer-parcels`; chỉ Admin/Staff được xem danh sách khách.
- Admin lấy phân công, cập nhật trạng thái và kiểm tra tham chiếu qua Warehouse.
- Admin cung cấp `/internal/staff/:id` có xác thực để Warehouse xác minh nhân sự.
- GPS vẫn thuộc Admin; Customer tiếp tục tra cứu vị trí qua API đã có, không
  sao chép bảng GPS vào Customer.

Chi tiết HTTP, lỗi và cấu hình:
[đặc tả quyền sở hữu](../superpowers/specs/2026-12-07-service-data-ownership.md),
[API hiện hành](../04_API_Specification.md).

## An toàn chuyển đổi và bằng chứng kiểm tra

Migration Warehouse `000006` giữ lịch sử quét, khóa chống trùng và ID vận đơn.
Nó từ chối dữ liệu SKU/tài chính cũ, shipment ORDER và tồn kho giữ chỗ. Khi còn
bản sao đơn gửi, nó mặc định dừng; chỉ cho chạy sau đối soát và khai báo rõ
`dcpost.ownership_reconciled=true` trên kết nối migration. Cờ này không bỏ qua
điều kiện chặn dữ liệu bán hàng. Down migration yêu cầu khôi phục backup thay
vì dựng lại dữ liệu đã bỏ.

Admin kiểm tra dữ liệu nghiệp vụ và phân loại định danh trước khi đổi tên/xóa
bảng trong transaction. Bản ghi Customer hoặc định danh chưa xác định trong DB
Admin phải được xuất và đối soát; không tự xóa hay đổi thành nhân viên.

Đã diễn tập Warehouse trên PostgreSQL 16 tạm ở cổng 25463 với data directory
riêng: chuỗi migration từ đầu tạo đúng 9 bảng; kiểm thử có dữ liệu xác minh chặn
chưa đối soát, bảo toàn lịch sử/mã vận đơn sau đối soát và vẫn chặn tồn giữ chỗ.
Không kết nối ghi vào DB dự án. Trạng thái kiểm thử toàn hệ thống được ghi tại
[kế hoạch triển khai](../superpowers/plans/2026-12-07-service-data-ownership.md).

Admin cũng đã được kiểm tra trên PostgreSQL tạm: GORM đổi tên giữ ID nhân sự,
role, shipper và GPS, còn đúng 5 bảng; dữ liệu lịch sử và định danh Customer
chặn migration; lỗi DDL giữa chừng rollback cả các bảng vừa xóa. Các test dùng
schema riêng và đã dọn schema thử nghiệm.

Giới hạn hiện tại: kiểm tra tham chiếu Warehouse rồi sửa trạng thái nhân sự
Admin là hai request, chưa có transaction phân tán/fence. Tạm dừng phân công khi
thực hiện thu hồi nhân sự đồng thời; xem hướng dẫn Admin. Không coi kiểm tra
tham chiếu từ API là bảo đảm nguyên tử xuyên hai database.
