# SDD ledger — plan: manager-product-and-warehouse/docs/superpowers/plans/2026-12-06-audit-remediation.md

Approval: người dùng yêu cầu sửa toàn bộ theo thứ tự audit, chuẩn hóa Customer và ưu tiên Kafka đơn giản; đồng ý DB/quyền.

Ruling: tiếp tục tại workspace feature/develop — tránh đổi checkout/copy file người dùng, không commit/push; scope exception đã ghi theo chỉ đạo trực tiếp.

Pre-flight: Task 1 produces Customer camelCase facades cho Task 4; API contract ghi trong Task 1. Task 2/3 phân quyền file Admin khác nhau; Task 2 không sửa tracking/main, Task 3 không sửa database.go/handlers.go. Cả hai module Go dùng shared temp module cache an toàn theo locking của Go.

Status: Task 1–5 COMPLETE trong phạm vi code/config/docs và kiểm thử không cần service sống. Không có migration/commit/deploy. Live DB/Kafka/fault/load/E2E chưa chạy và không được tính là PASS.

Clarification: người dùng xác nhận chưa có Pricing service và cho phép công thức đơn giản, cấm tạo thêm bảng. Đã đối chiếu `shipments.shipping_fee` trong Customer; dùng lại cột này. Công thức mặc định 20.000 VND/kg đầu, 5.000 VND/kg tăng thêm làm tròn lên, server kiểm tra phí xác nhận khi tạo.

Task 2 evidence: RED→GREEN scan ORDER giữ warehouse hiệu lực, page limit 100, role Admin+Shipper/self-disable, guard DB ownership, COUNTER không có owner và tương thích hash ONLINE cũ. Fresh Go tests cả hai module PASS sau extension; warehouse frontend 49 tests PASS. Migration 000005 chỉ index, không thêm bảng/FK/CHECK, chưa chạy trên DB thật.

Task 3 evidence: retry DB→commit→broadcast, timestamp upsert, DLQ trước commit poison event, queue WebSocket giới hạn/client chậm, revoke, snapshot merge và cadence 15 giây; Go tests Admin + frontend 4 tests + build + Compose validation PASS. Đang review độc lập, không suy luận khả năng chịu tải từ unit tests.

Task 4 evidence: DROP_OFF schema cũ FAIL trước sửa; polling helper tests FAIL khi chưa có helper; sau sửa 7 tests PASS. Typecheck và production build Customer PASS. Giữ polling payment/refund hiện có.

Task 1 final evidence: server Maven install PASS, unit suite 162 tests PASS (0 failure/error/skip). Local pricing có RED→GREEN cho 1/1,001/2/2,001 kg, rates/config, FEE_CHANGED và tạo đơn theo phí xác nhận; không thêm migration/table. Review độc lập Customer backend và frontend không còn finding xác nhận. Root cập nhật các đoạn tài liệu cũ còn ghi tracking/DROP_OFF/summary chưa khả dụng.

Review Task 3: đã tái hiện và sửa (RED→GREEN) base64 làm DLQ vượt message limit, DB query không hủy/deadline, handshake trước subscription làm snapshot bỏ sót event. Chuẩn hóa timestamp về microsecond; fresh Hub sau restart dùng persisted canonical winner khi upsert không đổi bản ghi. RED tái hiện DB tọa độ 10 nhưng live 11, GREEN trả winner đã lưu; test recording driver xác nhận INSERT không đổi→SELECT dùng cùng deadline. Reviewer độc lập đóng cả bốn findings và chạy targeted tests PASS. DLQ metadata có giới hạn; bản tin ngoài API sát giới hạn broker cần thêm headroom như docs, không tuyên bố giải quyết mọi message size.

Final checks root observed: Warehouse Go `go test ./... -count=1` PASS; Admin Go `go test ./... -count=1` PASS sau canonical fix (database/handlers/middleware/tracking). Customer Maven install + 162 tests PASS; frontend Customer 7 tests + build PASS sau sửa copy, Warehouse 49 tests + build PASS, Admin 4 tests + build PASS. Cả ba Compose `config --quiet` PASS; `git diff --check` PASS. Docker info xác nhận engine pipe không tồn tại, không có live container/fault/load verification.

Review disposition: finding DB bypass qua AUTO_MIGRATE/SKIP_SEED được rút sau đối chiếu vì flags không tồn tại; Connect guard vẫn được củng cố và test. Nghi ngờ quote HTTP vượt max đã được rút sau xác nhận service kiểm tra trần. Không tính các nghi ngờ này là lỗi đã chứng minh. Worker refund vẫn pending trong dự án, không được mô tả thành đã hoàn tiền tự động.

Handoff cuối: `docs/reviews/2026-12-06-remediation-handoff.md`; config Customer, DB ownership Admin, migration 000005 và GPS recovery được liên kết tại đó.
