# Nâng cấp schema quyền sở hữu dữ liệu

`000001`–`000005` là lịch sử schema đã phát hành. Không sửa các file đó để giả
lập DB mới. `000006_single_domain_ownership` chuyển schema cũ sang 9 bảng
Warehouse sở hữu: products, warehouses, warehouse_staff, inventory,
inventory_transactions, shipment_operations, shipment_statuses,
shipment_tracking_events, shipment_idempotency_records.

`000010_drop_sku_products_and_inventory` xóa danh mục SKU, tồn kho thủ công và
lịch sử giao dịch SKU. Sau migration này, Warehouse sở hữu 8 bảng nghiệp vụ
`warehouses`, `warehouse_staff`, `shipment_operations`, `shipment_statuses`,
`shipment_tracking_events`, `shipment_idempotency_records`,
`shipment_assignment_offers` và `shipment_transfer_legs`.

Sao lưu và xuất dữ liệu ba bảng SKU trước khi nâng cấp DB đang sử dụng.
Rollback `000010` tạo lại ba bảng rỗng. Dữ liệu cũ cần được khôi phục từ bản sao lưu.

## Trước khi chạy trên DB hiện có

1. Dừng ghi/tiếp nhận/đồng bộ và tạm dừng phân công; chụp backup toàn bộ Warehouse,
   Customer và Admin, thử khôi phục backup trên DB riêng.
2. Xuất lịch sử đơn SKU, hàng bán, thanh toán/hoàn tiền và các số dư giữ chỗ.
   Không chuyển tiền hàng thành phí vận chuyển. Có bất kỳ dữ liệu thuộc luồng
   bán hàng nào, migration sẽ dừng trước khi xóa bảng; cần đối soát và quyết
   định lưu trữ với người vận hành trước khi giải phóng các bảng legacy.
3. Xuất `shipments`, `customer_parcel_details`, lịch sử và idempotency. Đối chiếu
   từng tracking code với API Customer nội bộ. Giữ cả bản ghi guest/counter
   có customerId null. Không bỏ snapshot nếu chưa chứng minh Customer giữ đầy
   đủ dữ liệu và không còn tác vụ sync đang chờ.
4. Với DB có đơn gửi cũ, migration chỉ chạy khi người vận hành xác nhận đối soát
   bằng session setting `dcpost.ownership_reconciled=true` trên **kết nối của
   migration runner**. Cờ này không vượt qua điều kiện chặn SKU/tài chính/tồn
   đang giữ chỗ.
5. Chạy thử migration và API trên bản khôi phục. Kiểm tra số bảng, mã vận đơn,
   số lịch sử quét/idempotency, tra cứu, hủy, phân công, GPS và thống kê trước
   khi nâng cấp môi trường đang dùng.

Một cách truyền session setting vào migration runner là thêm tham số PostgreSQL
`options=-c%20dcpost.ownership_reconciled%3Dtrue` vào DSN tạm của runner, giữ nguyên
các tham số DSN hiện có. Chỉ thêm sau bước 3. Không ghi cờ này vào cấu hình API
chung và không thay DSN bằng database khác để vượt qua preflight.

Docker Compose dùng bảng lịch sử
`manager_product_warehouse_schema_migrations`. Dùng đúng runner này cho nâng cấp;
không chạy SQL thủ công rồi bỏ quên phiên bản migration. Với DB mới, không có
dữ liệu cần đối soát thì không cần cờ.

## Bảo toàn và khôi phục

ID/mã vận đơn, trạng thái, kho hiện tại, shipper và lịch sử quét/idempotency
được giữ. `shipments` đổi thành `shipment_operations`; cột nội dung Customer
và các cột đơn bán bị bỏ. `accepted_at` được dựng từ lần quét Warehouse đầu
tiên, hoặc thời điểm nâng cấp nếu không có lịch sử; nó không dùng thời điểm
tạo đơn Customer. Các snapshot canonical chỉ còn ở Customer.

Forward migration có transaction. Nếu preflight thất bại, transaction giữ nguyên
schema/dữ liệu. Dừng và xử lý nguyên nhân; không tự xóa dữ liệu để lách điều kiện.
Down migration chủ động báo lỗi: không thể tái tạo snapshot/tài chính đã bỏ.
Muốn quay lại, khôi phục backup trước nâng cấp cùng phiên bản ứng dụng trước đó.

Admin có migration riêng trong startup, chặn nghiệp vụ cũ chưa rỗng và định
danh không phải nhân sự trước khi đổi tên bảng. Xem tài liệu Admin. Không có
migration Customer trong thay đổi này.

## Kiểm thử

`go test ./migrations` kiểm tra các định nghĩa migration. Để chạy SQL thực tế,
đặt `OWNERSHIP_TEST_DSN` trỏ tới PostgreSQL thử nghiệm riêng và chạy:

```powershell
go test ./migrations -run TestPostgresOwnership -count=1
```

Các case tạo schema riêng để kiểm tra chặn snapshot chưa đối soát, bảo toàn dữ
liệu vận hành, đúng 8 bảng sau `000010`, rollback schema SKU và điều kiện chặn ở
`000006` khi còn tồn đang giữ chỗ. Không đặt DSN của DB ứng dụng đang sử dụng.
