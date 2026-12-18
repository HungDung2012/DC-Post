# Customer API sau merge: đối chiếu và phương án tích hợp

Ngày: 02/12/2026. Trạng thái: đề xuất, chờ chốt mô hình nghiệp vụ trước khi triển khai.

## Phạm vi đã đọc

Đối chiếu controller, integration adapter, security, dashboard và frontend Customer với router, middleware, DTO và usecase Go trong manager-product-and-warehouse. Đây là kết quả đọc source, chưa phải kết quả chạy tích hợp.

## API đã có ở Customer

Auth, profile, đổi mật khẩu; báo phí; tạo/list/detail/hủy vận đơn; tạo giao dịch VNPay, callback, đọc lịch sử thanh toán; xác nhận tiền mặt nội bộ; dashboard cục bộ; list/detail lịch sử hoàn tiền. Không cần tạo lại các endpoint này.

## Khoảng trống có bằng chứng trong code

| Hạng mục | Customer hiện tại | Go sau merge | Hệ quả |
| --- | --- | --- | --- |
| Bưu cục nhận hàng | WarehouseHttpAdapter gọi GET /dev/warehouse/locations; chưa có controller danh sách bưu cục Customer | GET /api/v1/warehouses chỉ STAFF/ADMIN | Cần API danh sách điểm nhận hàng có quyền đọc phù hợp, DTO tối thiểu, rồi facade Customer |
| Tracking | ShippingHttpAdapter gọi GET /dev/shipping/tracking/{code}; frontend public chưa gọi API | GET /api/v1/shipments/tracking/:tracking_code bắt buộc JWT, CUSTOMER bị giới hạn chủ sở hữu | Thiếu API public có lọc dữ liệu; không thể mở quyền cho nguyên response hiện có |
| Đồng bộ tạo/hủy | /dev/shipping/submissions, lookup và cancel | Go tạo shipment bằng order_id, chỉ STAFF/ADMIN; cancel nằm ở order | Không thể đổi URL để tương thích; thiếu contract tiếp nhận shipment Customer, lookup idempotent và kết quả hủy |
| Báo cước | Customer có POST /api/v1/customer/quotes nhưng gọi /dev/pricing/quote | Router Go không có API tính cước | Merge chưa cung cấp dependency Pricing thật |
| Dashboard vận chuyển | shippingMetricsAvailability = UNAVAILABLE | Chưa có endpoint tổng hợp theo các shipment Customer | Cần liên kết dữ liệu và API aggregate; không suy ra trạng thái giao hàng từ syncStatus |
| Xác thực | JWT sub/auth_version, kiểm tra tài khoản/phiên tại Customer | JWT user_id/email/role, miền ID INT32 | Token hiện tại không dùng trực tiếp được giữa hai service |
| Định danh và dữ liệu | MySQL riêng, customer_id BIGINT, tracking do Customer sinh | PostgreSQL, kiểm tra users trong DB Go, tracking do Go sinh | Cần ánh xạ định danh rõ ràng; cùng số ID không chứng minh cùng người dùng/vận đơn |
| Hoàn tiền | Có API đọc và entity; chưa có worker hoàn tiền tự động | Go có cập nhật refund của order riêng | Hai luồng tài chính khác nhau, không nối theo payment_id trùng số |

Nguồn chính: server/src/main/java/com/dcpost/customer/integration/{warehouse,shipping,pricing}/*HttpAdapter.java; security/JwtTokenService.java; dashboard/service/DashboardService.java; client/src/features/tracking/TrackingPage.tsx; manager-product-and-warehouse/internal/delivery/http/router.go; middleware/auth_middleware.go; internal/dto/{order,shipment}_dto.go; internal/usecase/{order,shipment}_usecase.go.

## Hai hướng thực hiện

### A. Giữ nghiệp vụ gửi hàng Customer — khuyến nghị

Giữ hợp đồng Customer hiện có: sender/recipient, parcel, danh sách hàng khai báo, CASH/VNPAY, cơ sở dữ liệu riêng. Bổ sung facade đọc bưu cục và tracking công khai; bổ sung contract tích hợp nội bộ ở service sở hữu dữ liệu khi cần. Giữ các API quản lý sản phẩm/tồn kho/order của Go phục vụ luồng hiện tại của Go.

Luồng: frontend → Customer controller → service → adapter HTTP → API Go dành cho tích hợp. Không chuyển JWT Customer thành quyền STAFF/ADMIN. Dùng xác thực service riêng cho endpoint nội bộ; user identity chỉ do Customer đã xác thực cung cấp. Không dùng tài khoản quản trị làm tài khoản tích hợp. Endpoint nội bộ phải tách DTO public/private.

Tạo/hủy từ Customer cần giao thức riêng có tracking code nguồn, idempotency key và lookup authoritative. Phải chốt cách Go lưu và xử lý kiện khách gửi trước khi làm adapter mutation. Không tự tạo sản phẩm, order, tồn kho, COD hay giá cước để lấp dữ liệu thiếu.

Phần Pricing phải có nguồn báo cước được xác nhận. Nếu service Go chưa sở hữu bảng cước, giữ dependency Pricing riêng; việc bổ sung quy tắc cước cần quyết định nghiệp vụ riêng.

Ưu điểm: giữ frontend và nghiệp vụ đã xây dựng; không đổi quyền sở hữu thanh toán. Chi phí: cần bổ sung API tích hợp và khả năng tiếp nhận kiện khách gửi phía Go.

### B. Chuyển Customer sang mô hình order của Go

Customer chọn product_id, warehouse_id, quantity; Go giữ/trừ tồn, sinh order và shipment. Phải thiết kế lại form, DTO, định danh, phí/giá sản phẩm, payment, refund và liên kết tài khoản; Go hiện nhận COD/BANK_TRANSFER/E_WALLET thay vì CASH/VNPAY. Đây là thay đổi phạm vi sản phẩm và dữ liệu, không phải bổ sung một số API còn thiếu.

Ưu điểm: đi theo luồng Go đã triển khai. Chi phí: thay đổi lớn và xung đột PROJECT_SPEC Customer hiện tại; cần kế hoạch migration riêng.

## Kiểm chứng cần thực hiện sau khi chốt hướng

- Test HTTP bằng contract Go thực tế, bao gồm auth, timeout, response thiếu/sai field và phân trang danh sách kho.
- Test public tracking không lộ người nhận, số điện thoại, địa chỉ chi tiết, actor và metadata nội bộ; giữ rate limiting.
- Test ownership và ánh xạ người dùng, ID vượt INT32, không lấy quyền từ request client.
- Test tạo/hủy lặp, timeout sau khi upstream ghi dữ liệu và lookup trước khi gửi lại; không gửi trùng kiện.
- Dashboard chỉ công bố aggregate từ service sở hữu trạng thái, tránh gọi từng shipment để tính tổng.
- Chạy Maven Customer, Go tests và frontend build theo phần code thực tế thay đổi; ghi rõ phần chưa chạy được với dịch vụ/database thật.

## Quyết định cần chốt

Chọn A hay B. Khuyến nghị A vì khớp PROJECT_SPEC và frontend Customer hiện có. Sau khi chốt, viết contract và kế hoạch triển khai cụ thể theo hướng đó trước khi sửa application code.
