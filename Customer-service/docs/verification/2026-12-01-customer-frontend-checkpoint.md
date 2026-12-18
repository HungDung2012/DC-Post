# Checkpoint triển khai Frontend Customer — 01/12/2026

Chủ dự án đã xác nhận triển khai bằng “okee tôi đồng ý”. Source nằm trong working tree hiện tại, chưa commit/merge; các thay đổi có sẵn được giữ lại. Đây là bàn giao source và kết quả kiểm tra kỹ thuật, chưa phải nghiệm thu E2E.

## Phạm vi đã triển khai

| Task kế hoạch | Kết quả source | Giới hạn nghiệm thu |
|---|---|---|
| P1 | GET dashboard: số đơn, chuỗi ngày, phí đã PAID, đơn gần đây theo owner và khoảng ngày VN | Chưa xác minh HTTP/MySQL; chỉ số Shipping chờ merge |
| P2 | GET refund list/detail, ownership, phân trang `items`, lỗi provider được ẩn | Chỉ đọc; không chạy hoàn tiền |
| P3 | POST quotes dùng PricingClient hiện tại, kiểm tra đầu vào và VND | Adapter phát triển chưa chứng minh tương thích Pricing thật |
| P4 | Không triển khai trong đợt này | Worker/provider/reconciliation hoàn tiền cần task riêng |
| T1–T4 | Baseline/mapping, Vite SPA, primitive shadcn/Base UI, Axios và QueryClient | Contract đối chiếu source, chưa xác minh HTTP thực tế |
| T5–T7 | CSRF/refresh/guard, layout/Router, home/auth và profile/password | Cần kiểm tra trình duyệt, cookie, CORS, refresh và đổi tài khoản |
| T8 | Tracking port từ thiết kế, ghi rõ chưa khả dụng | Public tracking chờ contract bên liên quan |
| T9 | Wizard RHF/Zod, quote thật, create idempotent, CASH/VNPAY | HOME_PICKUP có source; DROP_OFF chờ danh mục bưu cục |
| T10 | List/filter/page và detail theo shipmentId, tracking availability thật | Cần dữ liệu Backend/Shipping thật để nghiệm thu |
| T11 | Lịch sử/detail payment và VNPay result | Cần Sandbox, callback/IPN và persisted status thật |
| T12 | Hủy có lý do bắt buộc, key chống trùng, phân biệt pending/confirmed | Không thông báo hoàn tiền thành công từ trạng thái hủy |
| T13–T14 | Dashboard local/Recharts và lịch sử/detail hoàn tiền | Không suy ra tổng tài chính từ một trang hoặc trạng thái Shipping từ sync |
| T15–T16 | Trạng thái lỗi/rỗng/loading, kiểm tra build và checklist thủ công | Các bước trình duyệt chưa chạy; xem bảng kết quả |

Tên T là nhóm công việc tham chiếu kế hoạch; vị trí module được gộp khi phù hợp, không bắt buộc tạo mọi filename dự kiến trong kế hoạch.

## Những quyết định đã giữ

- Login chỉ nhận email; email hồ sơ chỉ đọc; hủy bắt buộc lý do; chi tiết dùng shipmentId.
- VNPay lưu `{accountId,paymentId,shipmentId}` trong sessionStorage trước redirect. Result đọc trạng thái payment từ Backend, không tin query URL để kết luận đã trả tiền. Thiếu context hoặc khác tài khoản thì hướng về lịch sử để chọn giao dịch.
- Access token chỉ trong memory; refresh cookie theo Backend; xóa cache/context khi đổi phiên; không lưu token trong localStorage.
- Không thêm SePay, nghiệp vụ nhân viên, mock nghiệp vụ, framework test FE hay test hook trong production. Không thay đổi `ui-reference/`.
- Các bảng trạng thái payment, sync, cancellation và refund độc lập. API đọc refund không tạo worker hoàn tiền.

## Bằng chứng và giới hạn

Frontend được kiểm tra bằng `npm.cmd --prefix customer-web run typecheck` và `npm.cmd --prefix customer-web run build`. Kiểm tra HTTP static trên preview chỉ xác minh SPA fallback/deep link, không chứng minh thao tác authenticated trong trình duyệt.

Backend được build bằng JDK 21, Maven và chạy unit suite riêng trong `test/backend`. Kết quả cuối được ghi tại [bảng kết quả](../../test/frontend/manual/customer-frontend-results.md).

Lần kiểm tra cuối: service install thành công; 133 unit tests, 0 failures/errors/skipped; Frontend typecheck và production build thành công. Hash SHA-256 gộp đường dẫn/nội dung của 79 file tham khảo vẫn là `fbf4449d7441e80c789562b873888eef7aacbe6ea6839de1519b89ea6efcfcd2`, trùng baseline trước triển khai. Không có thay đổi trong thư mục tham khảo.

Chạy `CustomerPrerequisitesIT` bị chặn trước khi application context khởi tạo do MySQL báo `Plugin 'mysql_native_password' is not loaded`. Backend health cục bộ chưa phản hồi trong lần kiểm tra. Không thay đổi cấu hình xác thực MySQL và không dùng database development để chạy test có dọn dữ liệu.

Không có công cụ trình duyệt trong phiên làm việc này; chưa thực hiện các thao tác UI, kiểm tra pixel, focus bàn phím, viewport hoặc giao dịch VNPay. Các mục này được ghi **CHƯA CHẠY**, không ghi pass dựa trên typecheck/build.

## Tài liệu để tiếp tục nghiệm thu

- [Checklist thủ công M01–M26](../../test/frontend/manual/customer-frontend-checklist.md)
- [Kết quả và các bước còn chờ](../../test/frontend/manual/customer-frontend-results.md)
- [API mapping](../references/customer-frontend-api-mapping.md)
- [Kế hoạch gốc và các gate](../superpowers/plans/2026-11-30-customer-frontend-implementation.md)

Để mở gate tích hợp: khởi động MySQL/Backend với tài khoản hợp lệ, cấu hình Pricing/Shipping/VNPay đúng môi trường, mở FE trên `http://localhost:5173` khớp CORS, rồi chạy checklist và lưu bằng chứng không chứa token/cookie/PII. Bưu cục, public tracking và chỉ số Shipping chỉ hoàn thiện sau khi đọc contract đã merge.
