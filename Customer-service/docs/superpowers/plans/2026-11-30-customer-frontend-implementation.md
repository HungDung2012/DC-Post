# Customer Frontend Implementation Plan

> **Execution status (2026-12-01):** Approved by project owner. Source implementation is present; browser and live integration acceptance remain pending. See [execution checkpoint](../../verification/2026-12-01-customer-frontend-checkpoint.md). The task checkboxes below preserve the original acceptance checklist; they are not proof of executed manual tests.

**Goal:** Xây dựng Frontend Customer chính thức từ UI v0 đã duyệt, dùng API Customer Spring Boot thực tế và không chứa mock nghiệp vụ.

**Architecture:** Tiếp tục `customer-web/`, feature-based React SPA với PublicLayout, CustomerLayout và PaymentResultLayout. Tách Axios/DTO, TanStack Query, RHF/Zod và component trình bày. Giữ thiết kế và chỉ bật nghiệp vụ khi Backend thực sự hỗ trợ; không tự đặt API cho phần thiếu.

**Tech Stack:** React, TypeScript strict, Vite, Tailwind CSS, shadcn/ui (Base UI tương ứng v0), React Router, TanStack Query, React Hook Form, Zod, Axios, Recharts, Lucide React.

**Status:** Approved and implemented in the working tree on 2026-12-01. P1/P2/P3 and supported Frontend routes have source implementations; external dependencies and manual acceptance remain open. See execution checkpoint for per-task status.

**Quyết định bổ sung:** Đã chốt VNPay result lưu context `{accountId,paymentId,shipmentId}` trong sessionStorage trước redirect (T11). Tạm gác SePay/cổng thanh toán mới, ưu tiên CASH/VNPAY hiện có. Chủ dự án đã xác nhận triển khai trước coding.

**Phạm vi đã chốt:** P1 dashboard local, P2 lịch sử hoàn tiền chỉ đọc, P3 facade báo phí và Frontend theo API hiện có. Phần bưu cục/public tracking/chỉ số Shipping chờ merge bên liên quan. P4 tự hoàn theo dõi riêng. Nội dung liên hệ/rating chưa xác thực không được dùng như thông tin thật.

**Tài liệu đầu vào:** `PROJECT_SPEC.md`; [báo cáo đối chiếu và các quyết định cần duyệt](../specs/2026-11-30-customer-frontend-gap-analysis.md); source Backend tại working tree hiện tại; `ui-reference/` chỉ đọc.

**Điều chỉnh workflow:** Theo yêu cầu chủ dự án và mục 19.7, dùng kiểm thử Frontend thủ công. Không áp dụng chu trình viết test tự động Frontend mặc định của skill; không cài Vitest, Playwright, Testcontainers, không thêm test helper/hook/config vào production. Kế hoạch không chứa mã triển khai để tránh nhầm với việc đã bắt đầu coding.

---

## 1. Phạm vi và cách bàn giao

- Phương án đã duyệt: triển khai các phần đã có API; giữ bố cục/menu các phần phụ thuộc và hiển thị trạng thái chưa khả dụng rõ ràng.
- Không sửa `ui-reference/`, không import trực tiếp từ đó vào runtime, không thay Backend để hợp fixture. Không làm giao diện Counter/Admin/Shipper, COD, quản trị kho, điều phối hoặc tự tính cước.
- Customer Backend: đã bổ sung dashboard cục bộ, API đọc lịch sử/chi tiết hoàn tiền và facade báo phí theo xác nhận. Bưu cục/public tracking và dashboard phụ thuộc bên khác pending merge. Không tự đặt contract trong Frontend. Luồng thực hiện tự hoàn tách khỏi API đọc (P4).
- Bàn giao từng phần phải ghi rõ chưa hoàn thành scenario nào. Chỉ nghiệm thu đầy đủ khi các task có gate được mở và các kịch bản thủ công tương ứng đã chạy.
- Không bắt buộc Docker để phát triển hoặc nghiệm thu; dùng Java 21/Maven, MySQL và Vite cục bộ theo đặc tả cập nhật.
- Bảo vệ thay đổi chưa commit sẵn có. Tài liệu này không yêu cầu reset, stash, commit hoặc đổi nhánh toàn bộ working tree. Nếu cần commit khi triển khai, chỉ stage các file thuộc task sau review.

## 2. Hợp đồng và các gate

| Gate | Điều kiện mở | Task bị ảnh hưởng | Đầu ra khi gate chưa mở |
|---|---|---|---|
| A0 | Chủ dự án duyệt kế hoạch và phương án xử lý thiếu API | Tất cả task coding | Chỉ tài liệu, không code |
| B0 | Backend chạy được và response thực được đối chiếu DTO/source | Tích hợp/verification mọi feature | Có thể port UI; không tuyên bố đã tích hợp HTTP |
| B1 = G01 | Có API Customer báo phí công bố thật | T9, nghiệm thu create | Wizard không được xác nhận tạo đơn; không dùng FEE_CHANGED để khám phá phí |
| B2 = G02 | Có API Customer bưu cục và mapping ID thật | T9 DROP_OFF | Không gửi fixture ID, không gọi Warehouse trực tiếp |
| B3 = G03 | Có API tracking public có allowlist PII | T8 | Trang tracking hiển thị chưa khả dụng, không gọi private API |
| B4a = G04 local | P1 có API aggregate/time series cục bộ Customer | T13 phần local | Chỉ total/recent có từ list thật, metric local khác chưa khả dụng |
| B4b = G04 external | Merge source/contract Shipping và khả năng tổng hợp hàng loạt | T13 phần Shipping | Card/series trạng thái giao hàng pending, không ánh xạ từ syncStatus |
| B5a = G05 read | P2 có API list/detail refund kiểm tra ownership | T14 | Không request giả hay kết luận danh sách rỗng khi chưa có API |
| B5b = G05 execution | P4 có ensureRefund/worker/provider/reconciliation xác minh | T12 thông báo tự hoàn, M21 | Không hứa tự hoàn; API đọc riêng không đủ mở gate này |
| B6 = G06–G08 | Backend trả status/enrichment/aggregate/filter bổ sung | T10/T11/T13/T14 | Các vùng thiếu không bật; không tự định nghĩa response |
| B7 = G09 | Service liên quan và VNPay Sandbox truy cập được, contract đã thống nhất | Nghiệm thu E2E | Ghi chưa xác minh tích hợp thật, không fallback mock |

Tên gate chỉ dùng trong tài liệu quản lý công việc; không thêm cờ bypass/preview/test để thay thế API trong production.

B2/B3 pending đến khi merge source bên khác theo xác nhận của chủ dự án, không xây mới nghiệp vụ Warehouse/Shipping. B1 còn phụ thuộc Pricing dù facade Customer được bổ sung. B5a có thể mở trước B5b; một GET thành công trả items rỗng là lịch sử rỗng thật, không chứng minh worker đã hoạt động.

Mỗi lần mở gate: đọc Controller/DTO/Security/OpenAPI mới, cập nhật bảng mapping, rồi mới viết API client. Không scaffold URL hoặc response type giả trước khi Backend có contract. Không để placeholder request “đợi Backend” phát ra từ browser.

## 3. Cấu trúc file dự kiến

Tất cả đường dẫn `src/...` dưới đây nằm dưới `customer-web/`. Các tên file là đề xuất tổ chức Frontend, không phải endpoint Backend.

| Vị trí | Trách nhiệm |
|---|---|
| `src/app/App.tsx`, `providers.tsx`, `router.tsx`, `query-client.ts` | Khởi tạo ứng dụng, router, query provider và policy |
| `src/layouts/PublicLayout.tsx`, `CustomerLayout.tsx`, `PaymentResultLayout.tsx` | Khung hiển thị dùng chung |
| `src/components/shared/Brand.tsx`, `PublicHeader.tsx`, `PublicFooter.tsx`, `CustomerHeader.tsx`, `CustomerSidebar.tsx` | Port chrome của v0, bỏ tài khoản mẫu |
| `src/components/shared/AsyncState.tsx`, `StatusBadge.tsx`, `Pagination.tsx`, `ConfirmDialog.tsx`, `ToastProvider.tsx` | Loading/error/empty/unavailable, status, dialog, thông báo |
| `src/components/ui/*.tsx` | Các primitive shadcn thực sự sử dụng |
| `src/lib/env.ts`, `http.ts`, `api-problem.ts`, `format.ts`, `decimal.ts`, `identifiers.ts`, `utils.ts` | Cấu hình public, Axios, lỗi, ngày/tiền/ID, cn |
| `src/features/auth/api.ts`, `types.ts`, `schemas.ts`, `session.ts`, `AuthProvider.tsx`, `RequireCustomer.tsx`, `LoginPage.tsx`, `RegisterPage.tsx` | Auth đúng CSRF/JWT/cookie Backend |
| `src/features/home/HomePage.tsx`, `home-content.ts` | Landing page và nội dung giới thiệu tĩnh được duyệt |
| `src/features/profile/api.ts`, `types.ts`, `schemas.ts`, `queries.ts`, `ProfilePage.tsx`, `ChangePasswordPage.tsx` | Hồ sơ, địa chỉ mặc định, đổi mật khẩu |
| `src/features/shipments/api.ts`, `types.ts`, `schemas.ts`, `queries.ts`, `mappers.ts` | DTO thật, schema form, query key và mapper |
| `src/features/shipments/pages/CreateShipmentPage.tsx`, `ShipmentsPage.tsx`, `ShipmentDetailPage.tsx` | Trang vận đơn |
| `src/features/shipments/components/SenderStep.tsx`, `RecipientStep.tsx`, `ItemsStep.tsx`, `ConfirmationStep.tsx`, `ShipmentSummary.tsx`, `ShipmentTable.tsx`, `CancelShipmentDialog.tsx`, `ShipmentTimeline.tsx` | Chia wizard và chi tiết thành đơn vị nhỏ |
| `src/features/payments/api.ts`, `types.ts`, `queries.ts`, `payment-context.ts`, `PaymentsPage.tsx`, `PaymentDetailDialog.tsx`, `PaymentResultPage.tsx` | Payment attempts, lịch sử, redirect và kết quả |
| `src/features/tracking/TrackingPage.tsx`, `TrackingResult.tsx` | UI public tracking; chỉ thêm api/types/queries sau B3 |
| `src/features/dashboard/DashboardPage.tsx`, `DashboardCharts.tsx` | Khung dashboard; chỉ thêm api/types/queries sau B4a |
| `src/features/refunds/RefundsPage.tsx`, `RefundDetailDialog.tsx` | Khung hoàn tiền; chỉ thêm api/types/queries sau B5a |
| `src/styles/index.css`, `tokens.css`, `public.css`, `customer-layout.module.css` | Tailwind, token v0, public style, layout chung |
| `src/features/**/*.module.css` | CSS Modules từ UI tương ứng, sau loại bỏ rule chỉ phục vụ preview |
| `customer-web/public/` | Bản sao asset thực sự dùng của thiết kế |
| `test/frontend/manual/customer-frontend-checklist.md`, `customer-frontend-results.md` | Checklist và bằng chứng kiểm thử thủ công; không nằm trong app |

Không tạo file fixture như `dashboard-data.ts`, `customer-records-preview.ts`, `shipment-preview-data.ts`, `shipment-details-data.ts`, `mock-shipment-data.ts` trong Frontend chính thức. Type UI nếu cần viết lại độc lập, không import type từ file fixture.

## 4. Routing và luồng dữ liệu

| Route chính | Layout | Nguồn dữ liệu / guard |
|---|---|---|
| `/` | Public | Nội dung tĩnh; form tra cứu dùng chung logic tracking khi B3 mở |
| `/login`, `/register` | Public | Auth API; tài khoản đã đăng nhập về returnTo nội bộ hợp lệ hoặc dashboard |
| `/tracking`, `/tracking/:trackingCode` | Public | B3; không yêu cầu login |
| `/tra-cuu?ma=...` | Alias | Chuyển về `/tracking/:trackingCode`; nếu không có ma về `/tracking` |
| `/dashboard` | Customer | Guard; B4a cho aggregate Customer, B4b cho phần Shipping |
| `/dashboard/shipments/create` | Customer | Guard; B1, B2 tùy pickupMethod |
| `/dashboard/shipments` | Customer | List API, phân trang server |
| `/dashboard/shipments/:id` | Customer | `:id` là shipmentId số, không phải trackingCode |
| `/dashboard/payments` | Customer | Payment list và detail |
| `/dashboard/payments/result` | PaymentResult | Guard, phục hồi session rồi đọc paymentId thật |
| `/dashboard/payment-result` | Alias | Redirect về route result chuẩn, không sinh trạng thái |
| `/dashboard/refunds` | Customer | Guard; B5a |
| `/dashboard/profile`, `/dashboard/change-password` | Customer | Guard; profile API |
| Route không hợp lệ | Theo khu vực | Not found, không fallback shipment mẫu |

- Luồng đọc: route/search params → query hook → API client/Axios → DTO thực → mapper hiển thị → UI. Không double pagination/sort ở client.
- Luồng ghi: RHF → Zod/normalize → mutation → Backend → invalidate đúng query → phản hồi theo response. Không optimistic update với thanh toán/hủy/hoàn tiền.
- Query key có accountId và các filter/page liên quan. Khi logout, phiên thay đổi hoặc đổi account, hủy request đang chạy và xóa toàn bộ cache private để response cũ không xuất hiện ở tài khoản mới.
- Polling đề xuất: detail/tracking 30 giây khi tab visible; payment PENDING/UNKNOWN 10 giây trong tối đa 2 phút, sau đó cho làm mới thủ công; cancellation REQUESTED/UNKNOWN 15 giây trong tối đa 2 phút. Không tự POST lại theo polling. Tạm dừng khi hidden, unmount, mất phiên; giới hạn lại sau 429. Khi dừng chờ, trạng thái vẫn chưa xác định, không chuyển FAILED.

## 5. Các task triển khai sau phê duyệt

### P1. Prerequisite Customer Backend: dashboard cục bộ

**File dự kiến:** `customer-service/src/main/java/com/dcpost/customer/dashboard/controller/CustomerDashboardController.java`, `service/DashboardService.java`, `dto/DashboardResponse.java` dưới cùng package dashboard; bổ sung truy vấn cần thiết trong shipment/payment repository. Tên file là tổ chức đề xuất, chưa phải contract tồn tại.

- [ ] Đọc lại Task 26 trong kế hoạch Backend `2026-11-24-customer-service-implementation.md`; thống nhất DTO/range/timezone trước khi triển khai. Path GET `/api/v1/customer/dashboard` trong kế hoạch cũ chỉ là đề xuất đến khi có Controller thật.
- [ ] Tổng hợp theo principal Customer: tổng đơn, chuỗi số đơn tạo theo ngày, recent snapshot, tổng phí PAID. Nếu có số hủy cục bộ phải ghi rõ semantics; không xem đó là Shipping status.
- [ ] Range giới hạn, Asia/Ho_Chi_Minh → UTC; không tải toàn bộ đơn lên browser. Tránh cộng lặp payment khi join items/attempts/refunds; refund riêng với payment. Không suy đoán mẫu số hoặc khung thời gian của metric.
- [ ] Phần chờ lấy/đang giao/đã giao/thất bại, delivered series và donut trạng thái pending B4b. DTO phân biệt unavailable với số 0 thật; không gọi tracking từng đơn để tổng hợp.
- [ ] Công bố DTO/Security/OpenAPI và cập nhật API mapping rồi mới thực hiện T13 client. Xác minh ownership/range/tổng tài chính bằng kiểm tra Backend phù hợp, đặt dưới `test/backend/`; không thêm test code vào production.

**Nghiệm thu:** hai tài khoản độc lập, không có đơn, khoảng ngày qua nửa đêm Việt Nam, nhiều items/payment attempts không nhân tổng; các vùng Shipping vẫn unavailable rõ ràng.

### P2. Prerequisite Customer Backend: lịch sử hoàn tiền chỉ đọc

**File dự kiến:** `customer-service/src/main/java/com/dcpost/customer/refund/controller/CustomerRefundController.java`, `service/RefundQueryService.java`, `dto/RefundListResponse.java`, `dto/RefundSummary.java`; bổ sung truy vấn trong RefundRepository hiện có.

- [ ] Chốt và triển khai Backend DTO list/detail, page/size, filter thật và nullability trước client. GET `/api/v1/customer/refunds` và `/{id}` đã được đề xuất trong Task 24 Backend, **hiện chưa tồn tại**; chỉ dùng sau khi Controller thật được công bố.
- [ ] Ownership theo refund → payment → shipment → Customer từ principal; không tin userId từ query. Phân trang server, thứ tự ổn định, 404 không lộ dữ liệu người khác.
- [ ] Chỉ trả thông tin cần cho UI: định danh, payment/shipment/tracking tham chiếu, amount/status, created/refunded time, lý do lỗi được phép công khai. Không lộ requestMetadata/provider payload, secret hoặc PII không cần thiết; không dựng timeline chưa có dữ liệu.
- [ ] Không tạo refund khi GET, không retry/gọi provider; không seed mock vào production. Không thêm bảng mới chỉ để làm history. Tổng tài chính chỉ cung cấp nếu truy vấn aggregate thật, không cộng một page.
- [ ] Xác minh Backend ở `test/backend/` về ownership/page/empty/null/status, công bố contract rồi mở B5a và nối T14. Không đợi B5b mới cung cấp history; ghi rõ chưa có record nếu nguồn thực chưa tạo.

**Nghiệm thu:** API thành công rỗng được hiển thị empty, lỗi dịch vụ là error; không hiểu empty là hoàn tiền đã xong. Dữ liệu kiểm tra độc lập ở `test/`, không thêm fixture vào ứng dụng.

### P3. Đề xuất cần duyệt: facade báo phí Customer

**File dự kiến nếu được duyệt:** `customer-service/src/main/java/com/dcpost/customer/shipment/controller/CustomerQuoteController.java`, DTO request/response và service trong package shipment; tái sử dụng `integration/pricing/PricingClient.java`.

- [ ] Xác nhận contract Pricing sau merge, hoặc ghi rõ chỉ xác minh protocol development `/dev/pricing/quote`; không tuyên bố đã tích hợp service thật.
- [ ] Backend chốt endpoint/DTO có auth và validation địa chỉ/weight/dimensions, kiểm tra amount/currency và map lỗi. Tái sử dụng FeeRequest/PricingClient; không tự tính giá hoặc làm khác quy tắc ShipmentCreationService.
- [ ] Quote là đọc phí, không tạo đơn/giữ chỗ/chuyển tiền. Vẫn so confirmedFee khi tạo; FEE_CHANGED cần khách xác nhận lại. Không thêm hạn hiệu lực/quote token giả nếu Backend chưa hỗ trợ.
- [ ] Xác minh payload hợp lệ/không hợp lệ, Pricing timeout, VND/phí sai và fee thay đổi; cập nhật Controller/DTO mapping trước T9. Chỉ mở B1 khi có API thật dùng được.

**Quyết định đề xuất:** nên bổ sung facade để mở luồng tạo đơn; tiến độ tích hợp thực phụ thuộc Pricing. Chưa coding theo yêu cầu xem xét thêm.

### P4. Theo dõi riêng: hoàn thiện tự hoàn tiền Backend

**Thực trạng:** chỉ có entity/schema/repository, chưa có RefundService/worker/provider refund. P2 không thay thế công việc này. Chưa tự triển khai P4 chỉ từ yêu cầu tìm hiểu luồng hiện tại; cần chốt phạm vi trước khi thực hiện.

- [ ] Đối chiếu Task 24 kế hoạch Backend và ghi chú `docs/references/vnpay-sandbox.md`; xác minh contract refund/merchant và chứng cứ kết quả cuối trong Sandbox.
- [ ] Thiết kế/hoàn thiện ensureRefund idempotent ở cả cancellation CONFIRMED sau PAID và PAID đến sau cancellation; unique payment_id, chỉ VNPAY + PAID + CONFIRMED, hoàn toàn phần.
- [ ] Tạo record trong transaction; claim PENDING → PROCESSING; gọi provider ngoài transaction. Timeout/restart phải reconcile trước retry, không gửi lại mù.
- [ ] Accepted không thành SUCCESS; query giao dịch gốc PAID không chứng minh đã hoàn. Cần correlation đúng refund/request/amount và chứng cứ final; không có chứng cứ thì giữ PROCESSING phù hợp.
- [ ] Chỉ sau kiểm chứng mới mở B5b, bật mô tả tự hoàn và nghiệm thu M21. Không đổi payment PAID hoặc cancellation CONFIRMED vì refund thất bại; không thêm nút refund thủ công ở Customer.

**Thứ tự phụ thuộc:** sau A0, T1 chốt baseline trước mọi thay đổi; P1 → B4a → T13, P2 → B5a → T14; P3 chỉ khi được chọn → B1 → T9. P4/B5b và B2/B3/B4b được ghi trạng thái riêng, không chặn phần nền tảng có API thật.

### T1. Chốt baseline và contract trước khi sửa source

**File đọc:** `PROJECT_SPEC.md`, `docs/customer-api.md`, Controller/DTO/service/security hiện tại, `customer-web/package.json`, `ui-reference/`.
**File tạo:** `docs/references/customer-frontend-api-mapping.md`.

- [ ] Kiểm tra `git status --short`, lưu danh sách thay đổi ban đầu; tính hash cây `ui-reference/` để đối chiếu cuối đợt.
- [ ] Kiểm tra instruction áp dụng mới và source Backend có thay đổi từ ngày lập kế hoạch hay không; cập nhật báo cáo nếu cần.
- [ ] Đối chiếu đủ 20 operation trong báo cáo; ghi request/response, nullability, code lỗi, quyền, nguồn file.
- [ ] Khi Backend chạy được, đọc `/v3/api-docs/customer`, `/v3/api-docs/auth` nếu các group này được cấu hình, hoặc `/v3/api-docs`; đối chiếu với source, không dựa schema generated duy nhất để suy ra filter được hỗ trợ.
- [ ] Ghi G01–G10 và gate; chỉ mở gate có bằng chứng Controller/DTO thật. Xác nhận chưa có request nào dựa vào endpoint đoán.

**Xác minh:** inventory route/DTO khớp báo cáo; GET OpenAPI không thay đổi dữ liệu. Nếu B0 đóng, ghi rõ chưa xác minh runtime và tiếp tục phần port độc lập.

### T2. Chuẩn hóa stack và cơ chế style của UI v0

**Sửa:** `customer-web/package.json`, lockfile hiện có, `components.json`, `index.html`, `src/styles/index.css`.
**Tạo:** `src/styles/tokens.css`, `public.css`, các CSS Modules feature cần dùng; asset được dùng trong `customer-web/public/`.

- [ ] Giữ phiên bản stack đã pin nếu tương thích; chỉ thêm `@base-ui/react`, dependency style cần thiết sau kiểm tra package/peer dependency. Chọn preset Base UI tương ứng v0 với `rsc:false`.
- [ ] Chuyển token màu/font/radius/chart từ globals v0; bảo toàn Be Vietnam Pro và hình hero/login. Không tự tạo ảnh/thương hiệu mới.
- [ ] Xử lý import `tw-animate-css`/`shadcn/tailwind.css`: thêm đúng dependency cần dùng hoặc đưa style cần thiết vào local CSS đã rà soát; không để unresolved import.
- [ ] Scope public styles để không tràn dashboard; tách common layout khỏi các CSS Modules bị lặp. Giữ breakpoint/spacing hiện có và reduced motion.
- [ ] Thêm title/description/lang vi/icon vào `index.html`; không copy Next metadata/config, Analytics hoặc ignoreBuildErrors.

**Xác minh:** `npm.cmd run typecheck` và `npm.cmd run build` trong `customer-web/` phải exit 0 sau thay đổi; mở Vite kiểm tra font/ảnh/style không 404. Không cài framework kiểm thử.

### T3. Port primitive UI và các trạng thái chung

**Tạo:** `src/components/ui/{alert,avatar,badge,breadcrumb,button,card,chart,dropdown-menu,empty,select,separator,skeleton,table,dialog}.tsx`; shared AsyncState/StatusBadge/Pagination/ConfirmDialog/ToastProvider.
**Sửa:** `src/lib/utils.ts` nếu cần chuẩn hóa.

- [ ] Port primitive thực sự dùng từ v0; giữ Base UI `render`, `nativeButton`, data-slot và style selector tương ứng. Không tự chuyển chúng sang Radix rồi giữ nguyên props không tương thích.
- [ ] Đổi mọi `cn` import ngoài về `@/lib/utils`; kiểm tra type Recharts và generic/ref với TypeScript strict hiện tại.
- [ ] Dialog/toast dùng primitive accessible cùng hệ; focus trap, Escape, return focus, aria-live và trạng thái busy rõ ràng.
- [ ] AsyncState phân biệt loading, lỗi request, empty thành công và chưa có năng lực API. Không render skeleton vô hạn cho feature chưa có endpoint.
- [ ] StatusBadge phân biệt payment/sync/cancel/tracking; giá trị lạ hiển thị trung tính, không đổi thành thành công.

**Thủ công:** dùng bàn phím mở/đóng dropdown/dialog, Tab/Shift+Tab, focus quay về nút mở, zoom 200%; không nested button/anchor. Chạy typecheck/build.

### T4. Axios, lỗi, định dạng và QueryClient

**Tạo:** `src/lib/{env,http,api-problem,format,decimal,identifiers}.ts`, `src/app/providers.tsx`, `src/app/query-client.ts`, `src/types/api-problem.ts`.
**Sửa:** `src/main.tsx`, tài liệu môi trường public khi cần.

- [ ] Đọc `import.meta.env.VITE_API_BASE_URL`, mặc định phát triển chỉ theo cấu hình được xác nhận; không hardcode URL service Pricing/Warehouse/Shipping trong browser.
- [ ] Axios baseURL là origin Backend như `.env.example`; API client dùng đầy đủ `/api/v1/...` để không nhân đôi tiền tố. Bật credentials cho auth, timeout hữu hạn; không gắn API key/secret.
- [ ] Chuẩn hóa ProblemDetail: code, detail, status, correlationId, fieldErrors, currentFee; không bọc response thành contract mới. UI không hiện stack trace/raw lỗi nội bộ.
- [ ] QueryClient retry GET có giới hạn; không retry 400/401/403/404/409/429 tự động; mutation retry=false. Auth interceptor được nối ở T5 để tránh dependency vòng.
- [ ] Format date/time theo Asia/Ho_Chi_Minh; chuyển date filter local sang UTC inclusive/exclusive. Dùng VND từ Backend và phép cộng declaredValue chính xác theo đơn vị nhỏ; chặn giá trị vượt safe integer khi tính tổng, không im lặng làm tròn.
- [ ] Kiểm tra shipmentId/paymentId/accountId là positive safe integer khi dùng JSON number. Decimal input kiểm tra số chữ số/thập phân bằng chuỗi trước serialize; không dùng tính toán cước ở client.

**Thủ công:** đối chiếu request trong DevTools Network, URL/headers, lỗi 4xx/5xx và correlationId; date cuối ngày không bị loại nhầm. Typecheck/build phải pass.

### T5. Session, CSRF, refresh và route guard

**Tạo:** `src/features/auth/{api,types,session}.ts`, `AuthProvider.tsx`, `RequireCustomer.tsx`.
**Sửa:** `src/lib/http.ts`, `src/app/providers.tsx`.

- [ ] Viết DTO đúng `CustomerAccount`/`AuthSession`; access token/account ở memory, không persist token.
- [ ] GET `/api/v1/auth/csrf`, nhận token từ response body, dùng header X-XSRF-TOKEN cho POST register/login/refresh/logout. Không dựa vào đọc CSRF cookie ở route dashboard.
- [ ] Khi auth nhận đúng `CSRF_INVALID`, lấy lại token bằng GET csrf và cho thử lại có giới hạn; không xử lý mọi 403 như token hết hạn và không bỏ qua Origin/CORS bị từ chối.
- [ ] Gom bootstrap/refresh thành một promise dùng chung; hủy/xử lý response lỗi thời bằng phiên hiện tại để không phục hồi token sau logout. Kiểm tra StrictMode không xoay refresh hai lần song song.
- [ ] Bootstrap xác minh refresh cookie rồi mới quyết định route private; refresh failure 401 về anonymous, network failure có retry thủ công. Không chuyển nhầm mọi lỗi mạng thành phiên hết hạn.
- [ ] Interceptor xử lý 401 của request private tối đa một lần, chờ refresh; loại trừ auth login/register/refresh. Replay mutation chỉ sau 401 rõ ràng với body/key cũ, không tự replay timeout.
- [ ] Logout gọi endpoint thật có Bearer + CSRF, thành công mới thông báo thu hồi; lỗi mạng hiển thị chưa xác nhận đăng xuất phía server, cho thử lại. Khi kết thúc session, hủy request và clear cache/context thanh toán private.
- [ ] `returnTo` chỉ nhận đường dẫn nội bộ allowlist, không mở redirect ra domain ngoài.

**Thủ công:** refresh trang private, token hết hạn/sai, tài khoản khóa, đăng nhập thay phiên, nhiều request 401 đồng thời, backend mất mạng, logout, back button sau logout, hai tài khoản liên tiếp. Không có token trong Storage.

### T6. Layout và routing giữ thiết kế

**Tạo:** các layout/shared chrome ở mục 3, `src/app/router.tsx`, `src/styles/customer-layout.module.css`.
**Sửa:** `src/app/App.tsx`.

- [ ] Tạo route map ở mục 4, lazy load theo route, loader/error boundary và not-found.
- [ ] Port PublicHeader/Footer, sidebar thu gọn, drawer mobile, sticky header, breadcrumb và menu account. Thay Minh Anh/MA/email mẫu bằng account/profile thật.
- [ ] Thêm logout thật theo style menu hiện có; thay Next Link bằng Link/NavLink, giữ anchor hash/external link đúng ngữ nghĩa.
- [ ] Route detail dùng shipmentId, route result chuẩn trước các route động dễ xung đột. Tạo alias tracking/result như mục 4.
- [ ] Giữ PaymentResultLayout riêng giống v0; guard/restore auth dùng chung, không tự tạo shell dashboard quanh card thanh toán.

**Thủ công:** navigation desktop/mobile, reload deep link, focus drawer, không render trùng sidebar/header/main; Vite và bản preview đều điều hướng đúng. Kiểm tra cấu hình host triển khai có SPA fallback; Nginx hiện đã có try_files.

### T7. Landing page, đăng nhập, đăng ký và hồ sơ

**Tạo:** home files; `auth/{schemas,LoginPage,RegisterPage}`; `profile/{api,types,schemas,queries,ProfilePage,ChangePasswordPage}` với extension phù hợp.

- [ ] Port bố cục home/auth/profile/password và stylesheet tương ứng; bỏ notice preview, fixture account, fake timeout và giả lập save.
- [ ] CTA gửi hàng: Guest đến login kèm returnTo create, đã xác thực đến create. Nội dung dịch vụ tĩnh vẫn được giữ; bỏ code vận đơn mẫu/rating chưa có cơ sở và không tự điền hotline/email giả.
- [ ] Login chỉ email/password, không áp minLength=8 của đăng ký lên mật khẩu đăng nhập; Backend login chỉ yêu cầu nonblank/max72. Bỏ/khóa remember/reset theo quyết định duyệt.
- [ ] Register map fullName/email/phone/password; normalize phone bỏ khoảng trắng/()- và +84→0; confirm/terms không gửi Backend. Thành công chuyển login, không giả session.
- [ ] Profile GET/PUT: email read-only; fullName nonblank max255, phone `0[0-9]{9,10}`, address optional max500. Reset form bằng response thật; cập nhật header và profile cache sau success.
- [ ] Password: currentPassword required/max72; newPassword 8–72 và ≤72 byte UTF-8; confirm khớp chỉ UI. Meter chỉ gợi ý, không thêm quy tắc bắt buộc uppercase/special Backend không có.
- [ ] Sau change-password 204 xóa session/cache/context và chuyển login với thông báo. Map CURRENT_PASSWORD_INVALID, ACCOUNT_CONFLICT, VALIDATION_ERROR đúng chỗ; không đoán trường trùng nếu Backend chỉ trả lỗi chung.

**Thủ công:** tạo tài khoản thật, email/phone trùng, form thiếu/sai, login sai, profile address trống, phone +84, tên chỉ 1 ký tự hợp lệ theo Backend, byte mật khẩu Unicode, đổi password làm mất phiên. Profile đổi không sửa snapshot đơn cũ.

### T8. Public tracking và tra cứu tại trang chủ — gate B3

**Tạo trước gate:** `features/tracking/TrackingPage.tsx`, `TrackingResult.tsx` và CSS.
**Chỉ tạo sau gate:** `api.ts`, `types.ts`, `queries.ts` của tracking theo contract Backend công bố.

- [ ] Port form/timeline/privacy/error/empty của v0; xóa mock-shipment-data, code thử SF*, nút mô phỏng lỗi, ETA và trạng thái sinh từ màu badge.
- [ ] Khi B3 đóng, form hiển thị chưa khả dụng và không phát request đoán. Không dùng public health hoặc private shipment detail thay thế tracking public.
- [ ] Khi B3 mở, ghi lại method/path/DTO/rate limit/allowlist thực vào mapping, rồi nối home form và tracking route với cùng API.
- [ ] Hiển thị chỉ sự kiện, thời gian, khu vực/kết quả có trong response; sourceStatus lạ hiển thị trung tính. Không tự tạo bước còn thiếu hoặc đánh dấu đã giao theo màu.
- [ ] Tách not-found 404, unavailable, 429 Retry-After, available nhưng events rỗng; polling có giới hạn theo mục 4.

**Thủ công sau gate:** Guest tra cứu code thật, code sai, API Shipping gián đoạn, 429; kiểm tra cả response Network và DOM không lộ phone/address/account/payment/refund. Trước gate ghi chưa nghiệm thu public tracking.

### T9. Wizard tạo vận đơn thật — B1 bắt buộc, B2 cho DROP_OFF

**Tạo:** shipment types/api/schemas/queries/mappers; CreateShipmentPage và các step/summary ở mục 3.

- [ ] Giữ wizard 4 bước, summary, stepper, một kiện/nhiều items. Prefill profile thật một lần khi tải xong; không ghi đè người dùng đang sửa khi refetch.
- [ ] Form ban đầu không mang khối lượng/kích thước/tên/địa chỉ giả của v0; số lượng dòng mới có thể mặc định 1, declaredValue=0 là giá trị nhập mặc định hợp lệ, không phải bản ghi nghiệp vụ giả.
- [ ] Map form sang DTO mục 3.1 của báo cáo: uppercase pickup/payment, items.value→declaredValue, parcel đúng tên trường. category là chuỗi khai báo max100; không thêm Product/catalog API hay ép enum category Backend không có.
- [ ] Validation: name max255, address max500, phone sau normalize theo regex Backend; weight >0 tối đa 7 chữ số nguyên/3 lẻ; dimensions >0 tối đa 8 nguyên/2 lẻ; quantity số nguyên dương trong miền Integer; declaredValue ≥0 tối đa 13 nguyên/2 lẻ; item note max500, shipment note max16383.
- [ ] HOME_PICKUP gửi dropOffWarehouseId=null; DROP_OFF bắt buộc ID INT dương lấy từ dữ liệu thật, không nhận q1/q3 hoặc làm tràn miền INT.
- [ ] Khi B1/B2 chưa mở: giữ input/layout; phần báo phí/bưu cục hiển thị chưa khả dụng và chặn xác nhận tương ứng. Không tự bù confirmedFee=0/32000, không thử create để lấy currentFee.
- [ ] Sau B1/B2: đọc contract mới, tạo client quote/locations theo Backend; quote key gồm toàn bộ dữ liệu ảnh hưởng phí theo contract. Sửa dữ liệu thì vô hiệu quote/xác nhận cũ; chỉ response tương ứng input hiện tại được chấp nhận.
- [ ] Khi xác nhận: snapshot payload + UUID `Idempotency-Key` (ASCII 1–128) cho cùng ý định tạo. Double click/network retry giữ nguyên key/body. Không retry mutation tự động.
- [ ] Timeout sau POST giữ trạng thái chưa rõ, không hiện thất bại chắc chắn và không cấp key mới; cho thử lại cùng snapshot/key. Nếu reload làm mất context, hướng người dùng kiểm tra danh sách trước khi tạo lại, không tự POST lại.
- [ ] FEE_CHANGED: lấy currentFee thật, hiển thị chênh lệch, yêu cầu xác nhận lại; payload thay đổi sau response lỗi rõ ràng dùng key mới. IDEMPOTENCY_CONFLICT không tự đổi key và gửi lại.
- [ ] HTTP 201: lưu shipmentId/trackingCode thật, invalidation list/recent. CASH hiển thị chưa xác nhận thu tiền, VNPAY gọi luồng T11; không sinh code bằng Date.now và không tạo đơn mới khi payment redirect thất bại.

**Thủ công sau gate:** HOME_PICKUP/CASH, HOME_PICKUP/VNPAY, DROP_OFF/CASH/VNPAY, multi-items, back/next không mất dữ liệu, fee changed, pricing/warehouse down, đổi input lúc quote đang tải, double click, POST timeout rồi retry cùng key, amount sửa bằng DevTools bị Backend kiểm tra.

### T10. Danh sách, chi tiết và timeline vận đơn

**Tạo:** ShipmentsPage, ShipmentTable, ShipmentDetailPage, ShipmentTimeline và CSS; bổ sung shipment api/queries/mappers đã tạo T9.

- [ ] List dùng q/paymentMethod/createdFrom/createdBefore/page/size; syncStatus chỉ là filter đồng bộ nếu có vị trí UX phù hợp, không thay tên filter “Trạng thái vận chuyển”.
- [ ] Đọc capabilities; khóa paymentStatus/shippingStatus/pickup filter chưa hỗ trợ và sort tùy chọn. Dùng totalElements/totalPages từ server, reset page khi đổi filter, giữ filter trong URL.
- [ ] Giữ cột thiết kế nhưng field không có trong summary hiển thị “Chưa có dữ liệu”, không dùng syncStatus thay shippingStatus, không gọi N+1 cho từng hàng. Metric chỉ dùng số liệu có từ server, không đếm một page thành toàn tài khoản.
- [ ] Link/copy/tracking phân biệt shipmentId với trackingCode; invalid ID/not-owned 404 thật, bỏ fallbackShipment hoàn toàn.
- [ ] Render detail `shipment` snapshot và `tracking` riêng. NOT_READY/UNAVAILABLE/AVAILABLE+events rỗng có thông báo khác nhau; lỗi tracking không che dữ liệu snapshot vẫn đọc được.
- [ ] Timeline chỉ sourceStatus/occurredAt/area; kiểm tra thứ tự theo timestamp từ dữ liệu, không tự thêm mô tả/địa điểm/ETA/kết quả giao. cancellation card riêng với tracking.
- [ ] Payment trong detail: dùng API list lọc shipmentId, hiển thị các attempt và phân trang; PAID có ưu tiên thể hiện như giao dịch đã xác minh. Nếu tập attempt chưa đầy đủ, không kết luận “chưa thanh toán” chỉ vì page hiện tại không có PAID.
- [ ] Refund/tên bưu cục/deliveryResult/eligibility chỉ render khi API thật có dữ liệu; giữ vùng trạng thái chờ năng lực theo báo cáo. Mở B6 rồi mới bổ sung DTO/client tương ứng.

**Thủ công:** hai Customer riêng, truy cập ID của nhau, q có %, _, !, page rỗng, filter ngày theo giờ Việt Nam, nhiều page; tracking unavailable vẫn có snapshot; mã trạng thái lạ không bị gán thành công.

### T11. Lịch sử, tạo VNPay và trang kết quả

**Tạo:** payment files ở mục 3; CSS payments/result.

- [ ] History dùng page/size/shipmentId/paymentMethod/paymentStatus thật; display transactionRef, không dùng paymentId làm mã giao dịch người dùng. Chi tiết dialog GET `/customer/payments/{paymentId}`.
- [ ] Giữ filter/search/date/sort theo bố cục nhưng chỉ bật chức năng được API hỗ trợ; không lọc local page rồi báo toàn bộ kết quả. Provider ref/failureInfo không có thì không dựng thông tin lỗi ngân hàng.
- [ ] Các thẻ tổng tài chính chờ aggregate API; không cộng một page hoặc tải mọi page để giả dashboard tài chính. Phân biệt zero thật với chưa được cung cấp.
- [ ] Action VNPAY POST không gửi amount và không yêu cầu Idempotency-Key mà endpoint không quy định; khóa double click, không tự retry timeout. Refetch payment attempts để phục hồi khi mất response; Backend quyết định dùng lại pending hay đối soát.
- [ ] Trước redirect, lưu tối thiểu accountId/paymentId/shipmentId vào sessionStorage (không token, PII, paymentUrl hay kết quả). Nếu storage lỗi, báo không lưu được context, có đường về history; không kết luận thanh toán lỗi.
- [ ] Chuyển đến paymentUrl Backend trả; không tự xây URL/chữ ký hay gọi IPN/provider query. Chỉ chấp nhận URL HTTPS hợp lệ do Backend cung cấp; không log raw URL có chữ ký.
- [ ] Return đúng `/dashboard/payments/result`: khôi phục auth, đối chiếu accountId context, GET payment detail và ownership; query param vnp_ResponseCode/status bất kỳ không quyết định kết quả.
- [ ] Context thiếu/mất/khác tài khoản/404: thông báo không xác định được giao dịch, chuyển chọn từ history. Không dùng “giao dịch mới nhất” để tự ghép. Alias result cũ về route chuẩn.
- [ ] PAID/FAILED/EXPIRED/PENDING/UNKNOWN từ API quyết định UI; đồng hồ hết expiresAt không tự ghi EXPIRED. Polling GET có giới hạn, nút làm mới chỉ GET, không tự gọi tạo payment.
- [ ] Thanh toán lại chỉ đề nghị khi VNPAY, sync WAITING_PAYMENT, hủy NONE/REJECTED và dữ liệu đã biết không có PAID/UNKNOWN/chặn; Backend vẫn quyết định cuối. Map PAYMENT_ALREADY_PAID, PAYMENT_NOT_ALLOWED, PAYMENT_RECONCILIATION_REQUIRED, VNPAY_UNAVAILABLE, VNPAY_AMOUNT_UNSUPPORTED.
- [ ] PAID + sync chưa hoàn tất: giữ PAID, hiển thị tiến trình “Đang xử lý — Đã thanh toán, đang đồng bộ vận đơn” khi còn xử lý; BLOCKED có thêm thông báo chưa thể đồng bộ, không cho thanh toán lại và không tự hoàn tiền.
- [ ] CASH: không có nút xác nhận đã thu tiền, không gọi endpoint internal; không tự tạo payment attempt CASH trong browser khi chưa có record.

**Thủ công:** merchant/IPN thật khi B7 mở; return sớm hơn IPN vẫn đang xác minh, đổi query giả, reload result, mất context, login tài khoản khác, nhiều payment attempts, UNKNOWN không retry mới, PAID + lỗi Shipping không thu lại phí. Thiếu merchant/IPN phải ghi chưa chạy Sandbox thật.

### T12. Hủy vận đơn và phản hồi kết quả

**Tạo:** CancelShipmentDialog; bổ sung mutation cancellation trong shipment api/queries.

- [ ] Dùng một dialog dùng chung list/detail; reason trim nonblank max500, bắt buộc; giữ cảnh báo và xác nhận theo thiết kế.
- [ ] Backend hiện không trả canCancel. Với NONE cho phép gửi **yêu cầu hủy** và giải thích Backend kiểm tra; không hứa chắc đủ điều kiện, không dùng shippingStatus fixture để tính. REQUESTED/UNKNOWN khóa thao tác mới, CONFIRMED không gửi lại, REJECTED hiển thị kết quả đã từ chối thay vì tự cấp ý định mới.
- [ ] Một intent giữ request key và reason snapshot; double click/timeout không tạo key mới. Request key/reason khác có thể CANCELLATION_CONFLICT; không tự retry thay nội dung.
- [ ] Dùng response cancellationStatus: CONFIRMED mới thông báo đã hủy; REQUESTED/UNKNOWN là đang xử lý/chưa xác định; REJECTED là chưa hủy. Refetch detail/list/payments, không optimistic update shippingStatus.
- [ ] Poll GET detail theo mục 4 cho pending cancellation; không polling POST cancellation và không gọi Shipping trực tiếp. Sau reload dùng trạng thái server để khóa tạo yêu cầu mới.
- [ ] Trước B5a chưa đọc được lịch sử hoàn tiền; sau B5a chỉ hiển thị record thật. Chỉ sau B5b mới mô tả tự hoàn đang hoạt động; API history không chứng minh đã gửi yêu cầu hoàn tiền.

**Thủ công:** hủy local trước sync, hủy external confirmed/rejected/timeout, hủy người khác 404, lặp cùng key/reason, khác key conflict, pending không tự hoàn, PAID vẫn giữ kết quả tài chính khi hủy. Scenario tự hoàn chưa pass nếu B5b đóng.

### T13. Dashboard và biểu đồ — gate B4a cho Customer, B4b cho Shipping

**Tạo:** DashboardPage, DashboardCharts, CSS tương ứng; api/types/queries chỉ sau B4a.

- [ ] Port greeting/cards/range/chart/recent/quick actions, xóa customerDashboardData và status union fixture.
- [ ] Trước B4a: dùng list thật page=0 để hiển thị recent và totalElements theo phạm vi filter; recent thiếu route/status thì giữ “Chưa có dữ liệu”, không phát hiện tuyến bằng tách chuỗi địa chỉ.
- [ ] Cards và biểu đồ phụ thuộc Shipping chưa khả dụng đến B4b; chart số đơn tạo có thể chạy sau B4a. Không vẽ biểu đồ 0 giả, không tải mọi shipment hoặc gọi tracking mỗi dòng để tự thống kê.
- [ ] Sau B4a: dùng aggregate Customer P1 cho tổng đơn, chuỗi số đơn tạo và phí PAID. B4b mới bật metric Shipping; đọc semantics khoảng thời gian, timezone, nhóm trạng thái, denominator của donut và delivered series từ Backend, chỉ map nhãn/màu. Mã Shipping lạ không tự đưa vào nhóm sai.
- [ ] Bổ sung tổng phí vận chuyển đã thanh toán theo đặc tả bằng card đồng bộ style khi có aggregate thật; phân biệt phí đã thu và hoàn tiền, không tự trừ refund khỏi payment.
- [ ] Chart render Recharts theo số liệu thật, responsive container, tooltip và accessible legend. Dataset rỗng thật khác unavailable; filter range invalidates đúng query.

**Thủ công:** range 7/30/90 ngày, tài khoản không có đơn, hai tài khoản dữ liệu khác nhau, API một phần lỗi, không có request N+1; đối chiếu số tổng/đơn vị/timezone với Backend.

### T14. Lịch sử và chi tiết hoàn tiền — gate B5a

**Tạo trước gate:** RefundsPage/CSS và thông báo chưa có API đọc Backend. P2 bổ sung API này trong phạm vi đã yêu cầu.
**Chỉ tạo sau gate:** api/types/queries, RefundDetailDialog theo dữ liệu thật.

- [ ] Giữ bố cục cards/list/detail của v0; khi chưa có API không hiện rows mẫu, SUCCESS, tổng=0, nút retry hoặc thông báo giả “chưa có yêu cầu”.
- [ ] Sau P2/B5a: đối chiếu DTO/status/nullability/ownership/filter/page thật; không đoán endpoint `/refunds` chỉ từ tên feature. Ghi vào mapping trước khi nối API.
- [ ] Render số tiền, mã đơn/giao dịch, request/refunded time và failureReason đúng dữ liệu. Không dựng timeline kỹ thuật 4 bước nếu response không có bằng chứng sự kiện/thời điểm.
- [ ] Chỉ đọc tự hoàn toàn phần VNPay theo Backend; không có nút yêu cầu hoàn, phê duyệt, refund tiền mặt, refund một phần hoặc retry từ Customer.
- [ ] Các thẻ tổng chỉ dùng aggregate chính xác; dữ liệu phân trang không được xem là toàn lịch sử. Tải lại GET không thay đổi refund status.

**Thủ công sau B5a:** list/detail, empty thật, ownership, nullability và các trạng thái có dữ liệu kiểm tra hợp lệ ngoài production. Sau B5b + B7 mới nghiệm thu tự hoàn: timeout, hủy rejected không hoàn, late PAID sau hủy, không duplicate/accepted thành SUCCESS. Không đánh dấu toàn luồng PASS chỉ vì API đọc chạy được.

### T15. Hoàn thiện UX và bảo toàn thiết kế

**Sửa:** các component/style feature đã triển khai; không sửa reference.

- [ ] Kiểm tra từng route cạnh UI tham khảo: màu/font/ảnh, độ rộng sidebar, topbar, padding, card border/radius, table/mobile cards, stepper/summary, result card.
- [ ] Kiểm tra 1440, 1024, 820, 768, 640, 390 và 360px, đặc biệt trước/sau breakpoint gốc; không tràn ngang toàn trang, table scroll được và action không mất.
- [ ] Điều hướng bàn phím, label/error association, focus sau đổi route/modal, reduced motion, tương phản và zoom. Không thay bố cục toàn cục chỉ vì tách common component.
- [ ] Loading/error/empty/unavailable dựa response/capability thật; toast/modal không thông báo thành công trước HTTP success phù hợp. Error tracking không xóa snapshot/payment.
- [ ] Thông tin profile mới không sửa lịch sử snapshot; trạng thái payment/sync/cancel/refund/tracking độc lập trên mọi màn hình.
- [ ] Xác nhận branding/nội dung contact/policy/claim marketing với chủ dự án; không phát hành số hotline/email/rating giả chỉ vì có trong UI v0.

**Xác minh:** typecheck/build, duyệt thủ công theo checklist; lưu ảnh nghiệm thu trong `test/frontend/manual/evidence/` nếu thực hiện chụp, không dùng công cụ kiểm thử browser tự động.

### T16. Kiểm thử thủ công, rà soát mock và bàn giao

**Tạo:** `test/frontend/manual/customer-frontend-checklist.md`, `customer-frontend-results.md`.
**Sửa:** `README.md` phần Frontend, `docs/references/customer-frontend-api-mapping.md`; chỉ thêm nội dung liên quan, không ghi đè thay đổi chưa commit có sẵn.

- [ ] Tạo checklist ở mục 6 trước khi thực hiện; chuẩn bị dữ liệu kiểm thử ngoài production source, dùng tài khoản Customer độc lập. Setup nhân viên/callback dùng quy trình Backend ở `test/`, không đưa service key vào browser.
- [ ] Chạy typecheck/build từ `customer-web/` và kiểm tra bản `npm.cmd run preview` với Backend đã cấu hình; ghi command, thời gian, phiên bản source, kết quả thực.
- [ ] Rà soát import Next, import reference, mock/preview/fixture, fake fee/code/fallback account, simulator, random error, fake delay/success trong `customer-web/src` và bundle. Timer toast/polling/debounce hợp lệ phải được phân biệt khi review.
- [ ] Rà soát dependency/source không có Vitest, Playwright, Testcontainers hoặc code dành riêng testing trong app. Static content dịch vụ không phải mock nghiệp vụ; kiểm tra thủ công các số liệu quảng bá.
- [ ] Tính lại hash toàn cây reference và so baseline; kiểm tra diff đảm bảo chỉ các file được phép thay đổi, Backend chỉ sửa trong prerequisite Customer được duyệt, không sửa theo fixture.
- [ ] Ghi từng ca PASS/FAIL/CHƯA CHẠY cùng bằng chứng và blocker; không chuyển ca chưa có dependency thành PASS. Che token, signed URL, PII và thông tin ngân hàng trong bằng chứng.
- [ ] Cập nhật cách chạy Vite/Backend, VITE_API_BASE_URL, CORS/cookie/CSRF, route result, SPA fallback, trạng thái các gate và hạn chế thật.
- [ ] Tự review code/contract và kiểm tra thủ công luồng quan trọng trước bàn giao. Chỉ kết luận hoàn thành đầy đủ khi không còn gate bắt buộc đóng; nếu chỉ hoàn thành đợt đầu thì nêu rõ phạm vi đã nghiệm thu.

**Lệnh dự kiến trong PowerShell tại `customer-web/`:**

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run dev
```

Kỳ vọng typecheck/build exit 0; dev hiển thị URL Vite để kiểm tra thủ công. Chạy preview ở terminal riêng khi nghiệm thu build. Không coi build/typecheck là bằng chứng nghiệp vụ E2E.

## 6. Checklist kiểm thử thủ công bắt buộc

Mỗi dòng phải có bước thực hiện, kỳ vọng, kết quả thực tế, bằng chứng đã che dữ liệu và gate liên quan trong file checklist ở `test/`.

| ID | Thao tác | Kết quả mong đợi |
|---|---|---|
| M01 | Guest mở home, bấm gửi hàng, login rồi trở lại | Giữ thiết kế, login/returnTo đúng; không redirect ngoài origin |
| M02 | Register hợp lệ, trùng email/phone, mật khẩu Unicode quá 72 byte | 201 thật/chuyển login hoặc lỗi đúng; không session giả |
| M03 | Login sai/đúng, reload private, nhiều request 401, StrictMode | Không refresh vòng lặp/refresh song song; token chỉ memory |
| M04 | Login mới thay phiên, logout, back, đổi tài khoản | Phiên cũ bị Backend từ chối; không lộ cache tài khoản trước |
| M05 | GET csrf rồi POST auth từ dashboard, thử lỗi CSRF/Origin/429 | Header token đúng, credentials đúng, lỗi/Retry-After rõ |
| M06 | Update profile, email readonly, address null; đổi password | Lưu response thật, snapshot không đổi; password success về login |
| M07 | Guest tracking code đúng/sai, service lỗi, 429 | Timeline thật, privacy response và DOM; B3 |
| M08 | HOME_PICKUP/CASH với nhiều items, declaredValue dòng | Tạo một kiện thật, đúng DTO/phí, không tự xác nhận thu tiền; B1 |
| M09 | DROP_OFF với bưu cục thật, ID sai | Đúng ID/API, invalid bị chặn; B1+B2 |
| M10 | Quote lỗi/đổi input/chênh phí trước submit | Không phí giả, quote cũ không dùng; xác nhận mức phí mới; B1 |
| M11 | Double click create, timeout sau commit rồi retry | Giữ cùng key/payload, không đơn trùng, không sinh code client |
| M12 | List q/date/method/page, filter chưa hỗ trợ | Count/phân trang server đúng, ngày theo VN, không lọc riêng page |
| M13 | Customer B mở shipment/payment ID của A | 404/guard đúng; không fallback record và không lộ PII |
| M14 | Detail NOT_READY/UNAVAILABLE/available rỗng/sourceStatus lạ | Snapshot vẫn có, không sự kiện/trạng thái vận chuyển giả |
| M15 | Tạo VNPay, return trước IPN, query URL giả, reload | Đọc persisted status; không tự PAID; B7 cho Sandbox thật |
| M16 | Result mất context/khác account, nhiều giao dịch | Hướng history/chọn đúng; không tự chọn mới nhất |
| M17 | Payment FAILED/EXPIRED/PENDING/UNKNOWN, retry | Backend kiểm tra; unknown không tạo lần thu mới mù |
| M18 | PAID và Shipping sync lỗi | Giữ PAID, hiển thị đang xử lý/lỗi sync, không thu lại/tự refund |
| M19 | Hủy local/external confirmed/rejected/timeout, reason thiếu | Chỉ CONFIRMED báo đã hủy; pending không báo hoàn |
| M20 | Hủy lặp cùng key/reason và đổi key/reason | Replay hoặc conflict theo Backend, không yêu cầu mới mù |
| M21 | PAID rồi cancel, late PAID sau cancel, refund cuối cùng | Refund toàn phần đúng Backend, không duplicate/accepted→SUCCESS; B5b+B7 |
| M22 | Dashboard range/aggregate/Recharts, hai tài khoản | Dữ liệu đúng scope/timezone, không hardcode/N+1; B4a, phần Shipping B4b |
| M23 | Refund list/detail với 4 trạng thái và ownership | Không manual retry/partial/cash refund; B5a |
| M24 | 1440→360px, Tab/Escape/zoom/reduced motion | Bố cục bảo toàn, không mất control, focus hợp lý |
| M25 | Tắt Backend/Shipping rồi mở lại | Lỗi thật/retry hữu hạn, không fallback mock, không mất record đã tạo |
| M26 | Deep link và alias tracking/result trên build preview | Router/SPA fallback đúng, :id số và code không lẫn |

Ánh xạ nghiệm thu đặc tả mục 22: scenario 1 = M02/M08/M15/M14; scenario 2 = M09/M08; scenario 3 = tạo tại quầy bằng quy trình service khác + M07; scenario 4 = M19/M21/M23; scenario 5 = M19; scenario 6 = M13/M23; scenario 7 = M14/M18/M25; scenario 8 = xác minh phía Backend + M17/M20/M21; scenario 9 = M01/M07. Không xây giao diện nhân viên để chạy scenario 3.

## 7. Thứ tự và mốc review

1. **Mốc duyệt hiện tại:** xem báo cáo + kế hoạch, duyệt phần còn mở, prerequisite P1/P2 và đề xuất P3. Bốn quyết định nghiệp vụ đã chốt không hỏi lại; P4 là theo dõi riêng, chưa tự triển khai. Chưa code trước mốc này.
2. **Đợt nền tảng:** T1–T7; có thể làm mà không cần tạo contract giả. Review UI/layout/auth/profile sau đợt này.
3. **Đợt API đang có:** T10, T11, T12 và phần T13 có dữ liệu list. T9 tạo lớp API/schema dùng chung trước; hoàn tất create chỉ khi B1/B2 mở. Có thể xem detail/payment các vận đơn thật đã tồn tại khi create còn bị chặn.
4. **Đợt phụ thuộc:** T8 sau B3; T9 create sau B1/B2; T13 local sau P1/B4a, Shipping sau B4b; T14 sau P2/B5a, auto-refund UX chỉ sau P4/B5b. Mở B6 cho cột/filter/enrichment còn thiếu. B2/B3/B4b chờ merge source bên khác.
5. **Đợt nghiệm thu:** T15–T16 và B7; phân biệt kiểm tra local protocol development với tích hợp service thật/VNPay Sandbox.

Điều kiện hoàn tất không chỉ là port xong các trang. Cần đủ dữ liệu/API thật, luồng nghiệp vụ hoạt động, kiểm thử thủ công có bằng chứng, không mock trong app và `ui-reference/` nguyên vẹn.
