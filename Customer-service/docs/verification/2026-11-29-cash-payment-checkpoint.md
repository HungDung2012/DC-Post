# Checkpoint Task 22 — CASH và lịch sử thanh toán

Ngày 29/11/2026, nhánh feat/customer-service, tiếp nối 6255114 (Task 21).
Java 21/MySQL 8.4 cục bộ, test tuần tự, heap 256 MB, 2 CPU. Không Docker.

## Triển khai

- POST internal cash-confirmations yêu cầu service principal có CASH_PAYMENT_CONFIRM.
  Receipt scoped theo service, lưu transaction_ref có sẵn, ASCII phân biệt hoa/thường.
  Khóa shipment, số tiền VND nguyên bằng phí backend; cùng receipt trả giao dịch cũ,
  receipt khác khi PAID không thu thêm, unique reference chống dùng trên hai đơn.
- Ghi nhận thu tiền thực tế sau hủy với requiresCoordination, giữ PAID, không sửa
  sync hoặc tạo refund VNPay. Không bổ sung nghiệp vụ thu/hoàn tiền mặt bên ngoài.
- GET payment list/detail kiểm tra ownership trong SQL qua shipment, trước count
  và pagination. Stable order, filter có giới hạn, projection không lộ PII/provider/
  scheduler. Foreign/guest/missing detail cùng 404 PAYMENT_NOT_FOUND. GET chỉ đọc.
- Không migration, cột hay bảng mới; vẫn 7 bảng. Không HTTP trong transaction.
- OpenAPI 17 path/19 operation, 5 nhóm; contract chỉ cho API Customer sở hữu.

## TDD, lỗi phát hiện và review

| Bước | Bằng chứng |
|---|---|
| CASH trước controller | 11 tests: 10 assertion failures HTTP 404; security đã có sẵn đạt |
| History trước controller | 7 tests: 6 assertion failures; anonymous guard đã có sẵn đạt |
| CASH sau implementation ban đầu | Replay phát hiện nanosecond Java khác DATETIME(6); chuẩn hóa microsecond |
| CASH/history/security sau sửa | 31 tests đạt |
| OpenAPI trước cập nhật customizer | 1 assertion failure do thiếu response lỗi CASH |
| Full suite lần đầu | Cross-shipment receipt race trả 500; MySQL 1213 deadlock |
| Sửa nguyên nhân | Transaction CASH READ_COMMITTED tránh gap lock rỗng; giữ shipment lock và unique receipt |
| Regression cuối | Race cross-shipment lặp 5 lần; toàn suite 294 tests đạt |
| Review độc lập chỉ đọc | Không Critical/Important; Minor UTF-8 đã sửa; isolation được review lại |

Test và fixture chỉ trong test/, không hook riêng trong app. Đồng thời dùng thread/
barrier và MySQL thật, không sleep để giả lập race. Lỗi duplicate unique được đổi
409 sau rollback, không nuốt mọi lỗi database.

## Verification

| Kiểm tra | Kết quả |
|---|---|
| mvn -B -ntp -f customer-service/pom.xml install | BUILD SUCCESS |
| mvn -B -ntp -f test/backend/pom.xml verify -Pintegration | 117 JVM/HTTP + 177 MySQL = 294, 0 failures/errors/skips |
| python test/tools/verify_packaging.py | Cả hai JAR Java 21 đúng layout, không test artifacts |
| Backend Java trực tiếp | PID được quản lý đã xác minh trước restart; health 200 |
| Payment list / CASH không xác thực | 401 / 401 |
| OpenAPI trên backend đang chạy | 17 path/19 operation |

customer_test tách customer_dev. Credentials .env, log/cache/artifact không commit.
Merchant/IPN và VNPay Sandbox thực tế vẫn chưa xác minh; test local không chứng
minh tích hợp provider thành công. Hủy/refund Tasks 23–24; UI kết quả Task 30.
