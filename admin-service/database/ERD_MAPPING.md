# TÀI LIỆU ÁNH XẠ ERD VỚI CƠ SỞ DỮ LIỆU
## HỆ THỐNG QUẢN LÝ VẬN ĐƠN

**Database Design & Entity Relationship Mapping**

---

## 1. TỔNG QUAN HỆ THỐNG

Cơ sở dữ liệu của hệ thống quản lý vận đơn được thiết kế nhằm tổ chức, lưu trữ và quản lý tập trung các thông tin liên quan đến tài khoản người dùng, phân quyền, Shop, nhân viên vận chuyển, vận đơn, giao nhận, kho hàng, tồn kho và thanh toán.

Hệ thống sử dụng mô hình cơ sở dữ liệu quan hệ (Relational Database), triển khai trên PostgreSQL. Các thực thể được tổ chức thành những bảng dữ liệu riêng biệt và liên kết với nhau thông qua khóa chính (Primary Key – PK) và khóa ngoại (Foreign Key – FK).

Tổng thể cơ sở dữ liệu gồm **20 bảng**, được chia thành các nhóm nghiệp vụ. Trong đó, hai bảng `shops` và `shippers` được bổ sung để lưu trữ hồ sơ nghiệp vụ riêng, tách biệt với thông tin tài khoản đăng nhập.

### 1.1. Mục tiêu thiết kế

- Tổ chức dữ liệu theo từng nhóm nghiệp vụ, hạn chế trùng lặp thông tin.
- Đảm bảo tính toàn vẹn và nhất quán giữa các bảng.
- Phân biệt thông tin tài khoản với thông tin hồ sơ nghiệp vụ.
- Hỗ trợ quản lý trạng thái hiện tại và lịch sử thay đổi.
- Đảm bảo khả năng truy xuất thông tin vận đơn và quá trình giao nhận.
- Tạo nền tảng thuận lợi cho việc bảo trì và mở rộng hệ thống.

## 2. DANH MỤC VÀ CHỨC NĂNG CÁC BẢNG

Cơ sở dữ liệu gồm 20 bảng được phân chia theo chức năng như sau:

| STT | Tên bảng | Chức năng |
|---:|---|---|
| 1 | `users` | Quản lý tài khoản người dùng |
| 2 | `roles` | Quản lý danh mục vai trò |
| 3 | `user_roles` | Liên kết tài khoản với vai trò |
| 4 | `shops` | Lưu trữ hồ sơ Shop |
| 5 | `shippers` | Lưu trữ hồ sơ nhân viên vận chuyển |
| 6 | `warehouses` | Quản lý thông tin kho hàng |
| 7 | `warehouse_staff` | Liên kết nhân viên với kho |
| 8 | `orders` | Lưu trữ thông tin vận đơn |
| 9 | `order_statuses` | Quản lý danh mục trạng thái vận đơn |
| 10 | `order_items` | Lưu chi tiết hàng hóa trong vận đơn |
| 11 | `order_status_history` | Ghi nhận lịch sử thay đổi trạng thái vận đơn |
| 12 | `shipments` | Quản lý thông tin giao nhận |
| 13 | `shipment_statuses` | Quản lý danh mục trạng thái giao nhận |
| 14 | `shipment_items` | Lưu chi tiết hàng hóa trong giao nhận |
| 15 | `shipment_tracking_events` | Ghi nhận lịch sử theo dõi giao hàng |
| 16 | `products` | Quản lý danh mục sản phẩm |
| 17 | `inventory` | Theo dõi số lượng hàng tồn kho |
| 18 | `inventory_transactions` | Ghi nhận các giao dịch biến động tồn kho |
| 19 | `payments` | Quản lý thông tin thanh toán |
| 20 | `refunds` | Quản lý thông tin hoàn tiền |

## 3. PHÂN TÍCH CÁC NHÓM THỰC THỂ

### 3.1. Nhóm quản lý tài khoản và phân quyền

**Các bảng:** `users`, `roles`, `user_roles`.

- `users`: Lưu thông tin tài khoản, email, số điện thoại và trạng thái hoạt động.
- `roles`: Lưu danh sách các vai trò được định nghĩa trong hệ thống.
- `user_roles`: Bảng trung gian liên kết tài khoản người dùng với các vai trò tương ứng.

Quan hệ giữa `users` và `roles` được thiết kế thông qua bảng `user_roles`, cho phép một tài khoản được liên kết với các vai trò theo cơ chế phân quyền của hệ thống.

### 3.2. Nhóm quản lý hồ sơ nghiệp vụ

**Các bảng:** `shops`, `shippers`.

- `shops`: Lưu trữ thông tin hồ sơ của Shop. Trường `user_id` tham chiếu đến tài khoản tương ứng trong bảng `users`.
- `shippers`: Lưu thông tin nghiệp vụ của nhân viên vận chuyển, bao gồm khu vực phụ trách, phương tiện, số CCCD/CMND (không bắt buộc) và ghi chú. Trường `user_id` tham chiếu đến `users.user_id`.

Việc tách riêng hai bảng hồ sơ giúp phân biệt thông tin đăng nhập và xác thực tài khoản với thông tin phục vụ hoạt động nghiệp vụ.

Đối với nhân viên vận chuyển, bảng `users` đảm nhiệm việc định danh tài khoản, trong khi bảng `shippers` lưu trữ thông tin hồ sơ chuyên biệt.

### 3.3. Nhóm quản lý kho và tồn kho

**Các bảng:** `warehouses`, `warehouse_staff`, `products`, `inventory`, `inventory_transactions`.

- `warehouses`: Lưu thông tin các kho hàng.
- `warehouse_staff`: Liên kết nhân viên với kho được phân công.
- `products`: Lưu thông tin sản phẩm.
- `inventory`: Theo dõi số lượng tồn kho của từng sản phẩm tại từng kho.
- `inventory_transactions`: Ghi nhận lịch sử các giao dịch làm thay đổi số lượng tồn kho.

Nhóm bảng này hỗ trợ quản lý thông tin kho, sản phẩm và theo dõi biến động hàng hóa trong quá trình vận hành.

### 3.4. Nhóm quản lý vận đơn

**Các bảng:** `orders`, `order_statuses`, `order_items`, `order_status_history`.

- `orders`: Lưu thông tin chính của vận đơn.
- `order_statuses`: Quản lý danh mục trạng thái vận đơn.
- `order_items`: Lưu danh sách hàng hóa thuộc từng vận đơn.
- `order_status_history`: Ghi nhận lịch sử thay đổi trạng thái, thời gian và tài khoản thực hiện.

Việc tách bảng trạng thái và lịch sử giúp phân biệt trạng thái hiện tại của vận đơn với các lần thay đổi trạng thái trước đó.

### 3.5. Nhóm quản lý giao nhận và theo dõi vận chuyển

**Các bảng:** `shipments`, `shipment_statuses`, `shipment_items`, `shipment_tracking_events`.

- `shipments`: Lưu thông tin giao nhận gắn với vận đơn và nhân viên vận chuyển được phân công.
- `shipment_statuses`: Quản lý danh mục trạng thái giao nhận.
- `shipment_items`: Liên kết hàng hóa với từng quá trình giao nhận.
- `shipment_tracking_events`: Ghi nhận các sự kiện theo dõi giao hàng, trạng thái, thời gian và tài khoản thực hiện.

**Lưu ý quan trọng về quan hệ khóa ngoại:**

Trường `shipments.shipper_id` tham chiếu trực tiếp đến `users.user_id`, không tham chiếu đến `shippers.shipper_id`.

Nguyên nhân là bảng `users` quản lý định danh tài khoản đăng nhập, còn bảng `shippers` lưu thông tin hồ sơ nghiệp vụ. Do đó, việc phân công nhân viên vận chuyển được xác định thông qua tài khoản người dùng tương ứng.

### 3.6. Nhóm quản lý thanh toán và hoàn tiền

**Các bảng:** `payments`, `refunds`.

- `payments`: Lưu thông tin các giao dịch thanh toán liên quan đến vận đơn.
- `refunds`: Lưu thông tin các giao dịch hoàn tiền liên quan đến thanh toán.

Việc tách biệt hai bảng giúp quản lý thông tin thanh toán và hoàn tiền độc lập, đồng thời duy trì mối liên kết giữa các giao dịch.

## 4. ÁNH XẠ QUAN HỆ GIỮA CÁC BẢNG

Các mối quan hệ được xác định thông qua những trường khóa ngoại tương ứng.

| STT | Bảng chứa khóa ngoại | Bảng được tham chiếu | Trường khóa ngoại |
|---:|---|---|---|
| 1 | `user_roles` | `users` | `user_id` |
| 2 | `user_roles` | `roles` | `role_id` |
| 3 | `shops` | `users` | `user_id` |
| 4 | `shippers` | `users` | `user_id` |
| 5 | `warehouse_staff` | `users` | `user_id` |
| 6 | `warehouse_staff` | `warehouses` | `warehouse_id` |
| 7 | `order_items` | `orders` | `order_id` |
| 8 | `order_status_history` | `orders` | `order_id` |
| 9 | `orders` | `order_statuses` | `status_id` |
| 10 | `order_status_history` | `order_statuses` | `old_status_id`, `new_status_id` |
| 11 | `order_status_history` | `users` | `changed_by` |
| 12 | `shipments` | `orders` | `order_id` |
| 13 | `shipments` | `users` | `shipper_id` |
| 14 | `shipments` | `shipment_statuses` | `status_id` |
| 15 | `shipment_items` | `shipments` | `shipment_id` |
| 16 | `shipment_tracking_events` | `shipments` | `shipment_id` |
| 17 | `shipment_tracking_events` | `shipment_statuses` | `status_id` |
| 18 | `inventory` | `warehouses` | `warehouse_id` |
| 19 | `inventory` | `products` | `product_id` |
| 20 | `payments` | `orders` | `order_id` |
| 21 | `refunds` | `payments` | `payment_id` |

Các liên kết trên thể hiện mối quan hệ phụ thuộc dữ liệu giữa những nhóm thực thể, đảm bảo thông tin được tổ chức thống nhất và có thể truy xuất xuyên suốt các nghiệp vụ.

## 5. CÁC QUY TẮC NGHIỆP VỤ VÀ RÀNG BUỘC DỮ LIỆU

### 5.1. Quan hệ giữa tài khoản và hồ sơ nghiệp vụ

Thông tin xác thực và trạng thái tài khoản được quản lý tại bảng `users`.

Thông tin chuyên biệt của Shop và nhân viên vận chuyển được lưu tại các bảng `shops` và `shippers`.

Các bảng hồ sơ sử dụng `user_id` để liên kết với tài khoản tương ứng, giúp tránh việc lưu trữ trùng lặp thông tin định danh.

### 5.2. Quan hệ giữa vận đơn và giao nhận

Trong phạm vi chương trình, mỗi vận đơn có tối đa một bản ghi tương ứng trong bảng `shipments`.

Trường `shipments.order_id` được sử dụng để liên kết với `orders.order_id`.

Nhân viên vận chuyển được phân công thông qua trường `shipments.shipper_id`, tham chiếu đến tài khoản trong bảng `users`.

### 5.3. Quản lý trạng thái và lịch sử vận đơn

Bảng `orders` lưu trạng thái hiện tại thông qua trường `status_id`.

Khi trạng thái vận đơn thay đổi, hệ thống thực hiện cập nhật trạng thái hiện tại và ghi nhận thông tin thay đổi vào bảng `order_status_history`.

Thông tin lịch sử bao gồm trạng thái trước đó, trạng thái mới và tài khoản thực hiện thao tác.

Đối với quá trình giao nhận, các sự kiện theo dõi được ghi nhận tại bảng `shipment_tracking_events`.

### 5.4. Đảm bảo tính nhất quán dữ liệu

Các thao tác cập nhật trạng thái vận đơn được thực hiện trong transaction (giao dịch cơ sở dữ liệu).

Việc cập nhật dữ liệu chính và ghi nhận lịch sử được thực hiện trong cùng một giao dịch nhằm đảm bảo:

- Trạng thái vận đơn và lịch sử thay đổi luôn đồng bộ.
- Tránh tình trạng cập nhật trạng thái thành công nhưng không ghi nhận lịch sử.
- Khi xảy ra lỗi, toàn bộ giao dịch được rollback để tránh dữ liệu không nhất quán.

### 5.5. Đảm bảo toàn vẹn tham chiếu

Các khóa ngoại được sử dụng nhằm đảm bảo bản ghi tham chiếu đến thực thể hợp lệ trong cơ sở dữ liệu.

Việc thay đổi hoặc xóa dữ liệu cần được xem xét dựa trên các quan hệ phụ thuộc giữa các bảng để tránh ảnh hưởng đến tính toàn vẹn của hệ thống.

## 6. NGUYÊN TẮC THIẾT KẾ CƠ SỞ DỮ LIỆU

Cơ sở dữ liệu được tổ chức theo các nguyên tắc:

1. **Phân tách theo nghiệp vụ:** Mỗi nhóm bảng đảm nhiệm một chức năng quản lý riêng.
2. **Định danh thống nhất:** Sử dụng khóa chính để xác định duy nhất các bản ghi.
3. **Liên kết dữ liệu:** Sử dụng khóa ngoại để duy trì quan hệ giữa các thực thể.
4. **Tách biệt tài khoản và hồ sơ:** Không đồng nhất thông tin đăng nhập với thông tin nghiệp vụ.
5. **Quản lý lịch sử:** Tách dữ liệu trạng thái hiện tại khỏi dữ liệu lịch sử thay đổi.
6. **Đảm bảo tính nhất quán:** Sử dụng transaction đối với các thao tác cần cập nhật nhiều dữ liệu liên quan.
7. **Hỗ trợ mở rộng:** Tổ chức dữ liệu theo nhóm chức năng để thuận tiện bảo trì và phát triển.

## 7. PHẠM VI ÁP DỤNG TRONG CHƯƠNG TRÌNH

Mặc dù cơ sở dữ liệu gồm 20 bảng phục vụ nhiều nhóm nghiệp vụ, phạm vi chức năng của chương trình được tập trung vào hai phân hệ chính:

**Phân hệ Admin**
- Quản lý tài khoản người dùng.
- Quản lý hồ sơ nhân viên vận chuyển.
- Quản lý và cấp quyền Shipper.
- Theo dõi thông tin tổng quan tài khoản và nhân sự.

**Phân hệ Shipper**
- Xem và cập nhật hồ sơ cá nhân.
- Xem các đơn hàng được phân công.
- Cập nhật trạng thái giao nhận.
- Ghi nhận lý do khi giao hàng thất bại.

Các nhóm bảng liên quan đến Shop, kho hàng, tồn kho, thanh toán và những nghiệp vụ vận hành khác vẫn được duy trì trong cơ sở dữ liệu nhằm bảo toàn cấu trúc, quan hệ khóa ngoại và khả năng hỗ trợ các nghiệp vụ giao nhận.

Việc giới hạn phạm vi chức năng trên giao diện và API không đồng nghĩa với việc loại bỏ các bảng dữ liệu khỏi mô hình cơ sở dữ liệu.

## 8. KẾT LUẬN

Mô hình cơ sở dữ liệu gồm 20 bảng được tổ chức theo các nhóm nghiệp vụ có quan hệ chặt chẽ với nhau, đáp ứng yêu cầu lưu trữ và quản lý thông tin tài khoản, phân quyền, hồ sơ nghiệp vụ, vận đơn, giao nhận, kho hàng và thanh toán.

Việc phân tách các thực thể, sử dụng khóa chính, khóa ngoại và cơ chế transaction giúp đảm bảo tính toàn vẹn, nhất quán và khả năng truy xuất dữ liệu.

Đặc biệt, việc phân biệt giữa tài khoản người dùng và hồ sơ nhân viên vận chuyển giúp hệ thống quản lý định danh, phân quyền và nghiệp vụ giao hàng một cách rõ ràng.

Mô hình được xây dựng làm nền tảng dữ liệu cho hệ thống quản lý nhân viên và vận chuyển, đồng thời tạo điều kiện thuận lợi cho việc bảo trì, phát triển và mở rộng các chức năng trong tương lai.

---

**TÀI LIỆU THIẾT KẾ CƠ SỞ DỮ LIỆU**

*Entity Relationship Diagram – ERD Mapping Documentation*