# Danh sách Issue chỉnh sửa DC-Post

**Ngày ghi chú:** 12/12/2026  
**Trạng thái:** Chỉ ghi chú yêu cầu, chưa triển khai code.

## Danh sách chỉnh sửa cần làm sau

1. **Tạo nhân viên vận chuyển (`Shipper`) ngay tại màn hình Quản lý tài khoản (`/users`):**
   - Cho phép chọn vai trò `Shipper` (`Nhân viên vận chuyển`) khi tạo tài khoản mới tại `/users`.
   - Khi người dùng chọn vai trò `Shipper` trên form Quản lý tài khoản, hiển thị thêm các ô nhập thông tin hồ sơ Shipper (`area` / khu vực, `vehicle_plate` / biển số xe, `identity_number` / CCCD, `notes` / ghi chú) để tạo đồng bộ tài khoản + vai trò + hồ sơ `shippers` trong cùng một transaction.
   - Bỏ nút/luồng **Thêm mới** ở màn hình **Nhân viên vận chuyển** (`/shippers`); màn hình `/shippers` chỉ giữ xem, tìm kiếm, sửa hồ sơ vận hành hoặc khóa/mở theo nghiệp vụ.

2. **Thao tác xóa nhân viên chỉ thực hiện ở Quản lý tài khoản (`/users`):**
   - Bổ sung thao tác xóa nhân viên tại màn hình `/users` (kèm kiểm tra ràng buộc đang có vận đơn chưa hoàn tất hoặc phân công kho trước khi xóa/vô hiệu hóa, tránh xóa mồ côi dữ liệu liên quan).
   - Không đặt thao tác xóa tài khoản ở màn hình `/shippers`.

3. **Kiểm tra hợp lệ số điện thoại (`phone`):**
   - Khi người dùng nhập số điện thoại (ở form tạo/sửa tài khoản và các form liên quan), bắt buộc validate chỉ cho phép ký tự số hợp lệ (cả phía Frontend form rule lẫn Backend validation, vẫn cho phép rỗng nếu trường là tùy chọn hoặc theo quy tắc bắt buộc được chốt).

4. **Bảo vệ tài khoản Admin cuối cùng khi xóa hoặc gỡ role `Admin`:**
   - Không cho phép xóa tài khoản hoặc gỡ vai trò `Admin` nếu đó là tài khoản `Admin` cuối cùng còn hoạt động trong hệ thống (kiểm tra cả phía Backend lẫn Frontend).
   - Trên giao diện Quản lý tài khoản (`/users`), disable nút xóa (không bấm được) và hiển thị giải thích rõ đối với tài khoản Admin cuối cùng (hoặc khi người dùng thao tác trên Admin cuối cùng).

5. **Chủ động tạo topic Kafka cần thiết khi khởi động Backend (`admin-service`):**
   - Khi khởi động backend (`admin-service/backend`), chủ động tạo trước topic Kafka `shipper-gps` (và topic DLQ `shipper-gps.dlq` nếu cần) trước khi chạy `StartConsumer`, tránh trường hợp consumer khởi động lúc topic chưa tồn tại trên Kafka trống và không tự nhận partition sau khi producer auto-create topic.

6. **Ẩn toàn bộ thuật ngữ kỹ thuật/hạ tầng khỏi giao diện người dùng (Admin, Shipper, Nhân viên kho, Khách hàng):**
   - Người dùng cuối không cần biết hệ thống dùng Kafka, WebSocket, Webhook, JWT, hay tên kênh truyền dữ liệu bên dưới.
   - Rà soát và bỏ/thay bằng ngôn ngữ nghiệp vụ tự nhiên trên toàn bộ UI (ví dụ: thẻ *"Kênh truyền dữ liệu: Kafka + WebSocket"*, *"Trạng thái Kafka: Đã gửi"*, câu mô tả *"Gửi vị trí laptop về hệ thống qua Kafka..."*, thông báo *"Backend lấy UserID từ JWT..."* ở màn hình `TrackingMap.tsx` và `ShipperLocation.tsx`, cũng như mọi chỗ hiển thị chi tiết kỹ thuật tương tự ở cả Portal Admin/Kho/Shipper lẫn Customer).

7. **Xử lý trạng thái GPS khi Shipper tắt chia sẻ / đăng xuất & chỉnh lại thẻ thống kê trên màn hình Theo dõi GPS (`TrackingMap.tsx`):**
   - Khi Shipper tắt chia sẻ GPS hoặc đăng xuất (`logout`), không tiếp tục hiển thị như thể Shipper đang chia sẻ GPS trực tuyến nữa (cần có trạng thái dừng chia sẻ / offline hoặc xóa/ẩn khỏi danh sách đang hoạt động theo thiết kế nghiệp vụ).
   - Đổi nhãn thẻ thống kê *"Shipper đã gửi GPS"* thành **"Shipper đang hoạt động"**.
   - Bỏ hẳn thẻ thống kê **"Vị trí mới trong 60 giây"** khỏi màn hình Theo dõi GPS.

8. **Giữ nguyên trạng thái checkbox xác nhận khi đổi hình thức thanh toán (Customer UI):**
   - Trên form tạo đơn phía Customer (`Customer-service/client`), khi người dùng đã tích vào ô *"Tôi xác nhận thông tin..."* rồi chuyển đổi hình thức thanh toán (ví dụ tiền mặt ↔ VNPay), checkbox xác nhận hiện đang bị reset về chưa tích.
   - Cần lưu lại / giữ nguyên trạng thái đã tích của checkbox khi chuyển hình thức thanh toán.

9. **Hành trình vận đơn cho Nhân viên kho (`WarehouseStaff`) & cải thiện thông báo lỗi:**
   - Cho phép nhân viên kho **xem hành trình vận đơn ở chế độ chỉ đọc** ngay cả khi đơn chưa gắn kho (`current_warehouse_id = NULL`) hoặc nhân viên chưa thuộc kho hiện tại của đơn (khớp với việc đã cho xem chi tiết đơn ở `customer-parcels`), chỉ khóa quyền quét cập nhật nếu không đúng kho được phân công.
   - Cải thiện thông báo lỗi trên UI sang tiếng Việt rõ nghĩa thay cho `"Warehouse access denied"` (nêu rõ chưa được phân công vào kho xử lý vận đơn hoặc vận đơn chưa thuộc kho nào).

10. **Thuật toán tìm Shipper phù hợp & cơ chế Shipper `Accept` / `Decline` đơn:**
    - Bổ sung thuật toán tìm kiếm/đề xuất Shipper phù hợp để nhận đơn (dựa trên trạng thái hoạt động, khu vực/kho, tải đơn hiện tại, v.v.).
    - Shipper nhận được đề nghị giao đơn có quyền **Chấp nhận (`Accept`)** hoặc **Từ chối (`Decline`)**.
    - Nếu Shipper **Từ chối (`Decline`)**, hệ thống tự động chuyển phân công sang Shipper phù hợp tiếp theo (không gán lại cho người vừa từ chối).
    - Nếu **tất cả Shipper phù hợp đều từ chối**, tạm giữ đơn hàng đó lại (trạng thái chờ phân công thủ công) để Admin hoặc Nhân viên kho xử lý.

11. **Màn hình Phân công kiện hàng Customer cho cả Admin và Nhân viên kho:**
    - Mở quyền màn hình **Phân công kiện hàng Customer** cho cả **Admin** và **Nhân viên kho (`WarehouseStaff`)**.
    - Hiển thị sẵn **danh sách các kiện hàng** để Admin/Nhân viên kho xem trực tiếp (không bắt phải nhớ mã gõ mò), đặc biệt dễ thấy các đơn đang chờ phân công hoặc vừa bị Shipper từ chối hết.
    - Khi nhập mã kiện hàng vào ô phân công, có **gợi ý / tìm kiếm (autocomplete / dropdown)** theo danh sách kiện hàng hiện có.
    - Cho phép Admin hoặc Nhân viên kho **tự phân công thủ công** cho Shipper trong trường hợp các Shipper đều từ chối hết.

12. **Tùy chọn người trả cước vận chuyển & thu hộ (COD) khi Customer tạo đơn:**
    - Ở phần thanh toán trên form tạo đơn Customer (`Customer-service/client` + API/logic liên quan), bổ sung tùy chọn rõ ràng:
      - **Người gửi tự thanh toán** (trả trước qua VNPay hoặc tiền mặt khi gửi).
      - **Người nhận thanh toán** (người nhận trả cước vận chuyển khi giao hàng).
    - Bổ sung tùy chọn/nhập **tiền thu hộ (COD)** để Shipper thu từ người nhận khi giao hàng và hiển thị rõ số tiền cần thu (cước + thu hộ nếu có) trong thông tin đơn hàng.

13. **Quy tắc hủy đơn hàng (`Cancel`):**
    - Cho phép yêu cầu hủy đơn ở các trạng thái trước khi giao hàng cho người nhận (kể cả `CREATED`, `IN_TRANSIT`, `DELIVERY_FAILED`, v.v.).
    - **Không cho phép hủy** khi đơn đang ở trạng thái **đang vận chuyển/giao cho người nhận (`OUT_FOR_DELIVERY`)** (cũng như các trạng thái kết thúc `DELIVERED`, `RETURNED`, `CANCELLED`).
    - Lưu ý đồng bộ quy tắc này ở cả `Customer-service` và `manager-product-and-warehouse` (`CancelCustomerParcel`).

14. **Tự động bật chia sẻ GPS khi Shipper đang giao hàng (`OUT_FOR_DELIVERY`):**
    - Khi Shipper có đơn đang ở trạng thái đang giao (`OUT_FOR_DELIVERY`), hệ thống **tự động bật chia sẻ GPS** (không cần bấm tay) và duy trì gửi tọa độ liên tục cho đến khi giao xong toàn bộ các đơn đang giao (hoặc Shipper chuyển trạng thái kết thúc `DELIVERED` / `DELIVERY_FAILED` / `RETURNED`).
    - Khi không còn đơn nào đang giao và Shipper không bật thủ công thì tự động dừng chia sẻ GPS.

15. **Nghiệp vụ điều phối & trung chuyển giữa các kho:**
    - Bổ sung thuật toán sắp xếp/tìm tuyến **trung chuyển giữa các kho** (kho gửi → kho trung chuyển → kho giao cuối) dựa trên vị trí/khu vực kho và địa chỉ giao nhận.
    - **Phía Shipper:** bổ sung thao tác **giao đến kho** (bàn giao hàng vào kho trung chuyển hoặc kho tiếp theo thay vì chỉ giao cho người nhận cuối).
    - **Phía Kho (`WarehouseStaff`):** bổ sung nghiệp vụ **tiếp nhận đơn vào kho / kho trung chuyển** (xác nhận đã nhận kiện hàng từ khách hàng hoặc từ Shipper trung chuyển trước khi điều phối tiếp).

16. **Tích hợp bản đồ (Map) & ghi chú địa chỉ chi tiết cho mọi điểm giao/nhận:**
    - Khi chọn địa điểm gửi, địa điểm nhận, kho/bưu cục hoặc các địa điểm liên quan đến vị trí (ở Customer, Admin, Kho), tích hợp **bản đồ (Map)** để chọn/ghim tọa độ và hiển thị vị trí trực quan (thay vì chỉ gõ chữ thuần).
    - Bổ sung trường **ghi chú địa chỉ chi tiết** (số nhà, ngõ/ngách, tòa nhà, hướng dẫn tìm đường, v.v.) đi kèm với địa chỉ đã chọn trên bản đồ.

## Tham chiếu file liên quan (để tra cứu khi làm)

- Frontend: `admin-service/frontend/src/pages/Users.tsx`, `admin-service/frontend/src/pages/Shippers.tsx`
- Backend: `admin-service/backend/internal/handlers/handlers.go` (`CreateUser`, `UpdateUser`, `assignRoles`, `CreateShipper`, `DeleteShipper`), `admin-service/backend/internal/tracking/consumer.go` & `tracking.go`
