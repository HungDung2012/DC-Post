> Runtime additions and superseding adapter contracts: [warehouse bridge and local pricing](../warehouse-bridge-and-local-pricing.md).

﻿# Customer frontend API mapping

## Approved Customer prerequisites P1/P2/P3

### GPS detail integration

Authenticated detail also calls `GET /api/v1/customer/shipments/{id}/gps` with an
account-scoped query key and abort signal. See [GPS DTO, states and setup](../customer-gps-tracking.md).
Active GPS polls every 15 seconds, unavailable/missing assignment every 30 seconds;
completed/auth/404/429 stop. Public tracking has no GPS. Coordinates older than
120 seconds carry a stale warning; errors and terminal states hide cached points.

All paths below are implemented in Customer controllers and require a valid CUSTOMER bearer session under the existing `/api/v1/customer/**` security rule. Identity comes from the principal. No client userId is accepted. Existing ProblemDetail error responses apply.

### P3: fee quote

`POST /api/v1/customer/quotes`

Request: `{originAddress: string, destinationAddress: string, parcel: {weightKg: number, lengthCm: number, widthCm: number, heightCm: number}}`.

Addresses are trimmed, required, max 500 characters. Parcel constraints match CreateShipmentRequest.Parcel: positive weight up to 7 integer/3 fractional digits; dimensions up to 8 integer/2 fractional digits. Response: `{amount: number, currency: "VND", receivedAt: string|null}`. receivedAt is quote receipt information, not expiry. Only whole nonnegative VND up to 9999999999999 is accepted. Invalid input -> 400 VALIDATION_ERROR; invalid pricing response -> 502 EXTERNAL_INVALID_RESPONSE; optional HTTP timeout/unavailability -> 503 via existing IntegrationException handling. No token, reservation, order, or payment is created. Create compares confirmedFee with a fresh quote and can return FEE_CHANGED. Default `PRICING_MODE=LOCAL` uses `20000 + ceil(max(weightKg - 1, 0)) * 5000` VND with configurable rates and no external dependency. HTTP mode must be selected explicitly; its development protocol still needs confirmation before production use.

### P1: local dashboard

`GET /api/v1/customer/dashboard?days=30`; only 7, 30, 90 allowed; invalid range -> 400 INVALID_DASHBOARD_RANGE.

Response:

```typescript
type DashboardResponse = {
  timezone: 'Asia/Ho_Chi_Minh'
  fromDate: string // inclusive local YYYY-MM-DD
  toDate: string // inclusive local today
  createdFrom: string // UTC instant, inclusive
  createdBefore: string // UTC next local midnight, exclusive
  totalShipments: number
  paidShippingFee: number
  currency: 'VND'
  createdSeries: {date: string; count: number}[]
  recentShipments: {shipmentId: number; trackingCode: string; recipientName: string; createdAt: string}[]
  shippingMetricsAvailability: 'UNAVAILABLE'
}
```

Shipment count, daily series and recent snapshots use shipment created_at in the range. Recent is at most 5 records, created_at DESC then shipment_id DESC. Series contains every local calendar date in the requested range, including real zero days. `paidShippingFee` sums payments whose persisted status is PAID and paid_at is in this same interval, including payments for shipments created earlier. It sums payment amounts exactly once, without joining items/refunds/other attempts. Refunds are separate and never subtracted. Cash is counted only after persisted PAID. No Shipping status, delivered series, donut denominator, or cancellation metric is inferred. Four bounded local queries, no external calls or N+1. All metrics are owner scoped, including shipment ownership for payment totals.

### P2: read refund history

`GET /api/v1/customer/refunds?page=0&size=20`

Page is zero based, maximum 1000000; size 1..100; no filters/sort parameters are published. Stable order created_at DESC then refund_id DESC. Response `{items: RefundSummary[], page: number, size: number, totalElements: number, totalPages: number}`, following shared PageResponse. totalPages is zero for empty history. Invalid page/size -> 400 INVALID_REFUND_QUERY.

`GET /api/v1/customer/refunds/{id}` returns RefundSummary. Missing and foreign records both -> 404 REFUND_NOT_FOUND. Ownership is checked through refund -> payment -> shipment -> customer in the database query, including exclusion of counter shipments without customer ownership.

```typescript
type RefundSummary = {
  refundId: number
  paymentId: number
  shipmentId: number
  trackingCode: string
  amount: number
  currency: 'VND'
  status: 'PENDING' | 'PROCESSING' | 'SUCCESS' | 'FAILED'
  createdAt: string
  refundedAt: string | null
  failureReason: string | null
}
```

FAILED exposes a fixed safe support message; raw provider failure_reason and request/provider payloads are intentionally excluded. Other statuses return failureReason null. refundedAt is persisted data, never synthesized. No financial aggregate is returned, so do not sum one page as total history. GET does not create, claim, retry, or contact a provider. An empty successful list is a real empty history; it does not prove any refund succeeded or that automatic refund processing exists. P4 remains out of scope. Payment status, cancellation status, refund status and Shipping status remain separate domains.

## Existing contracts used by Frontend

The source DTO/controller contracts remain authoritative. Detailed existing references: [auth](customer-auth-api.md), [shipments](customer-shipment-api.md), and [normalized API/error contract](../customer-api.md).

| Feature | Actual Customer endpoint | Frontend handling |
|---|---|---|
| CSRF | GET `/api/v1/auth/csrf` | Reads body token, sends `X-XSRF-TOKEN` for auth writes with credentials; one recovery after CSRF_INVALID |
| Register | POST `/api/v1/auth/register` | fullName/email/phone/password; real 201 displays success with login link; no fake session |
| Login | POST `/api/v1/auth/login` | email/password only; accessToken/expiresAt/account response; token in memory |
| Restore/logout | POST `/api/v1/auth/refresh`, `/logout` | HttpOnly refresh cookie, shared refresh promise, bounded replay, account cache/context isolation |
| Profile | GET/PUT `/api/v1/customer/profile` | PUT fullName/phone/address; email readonly, address nullable; uses response rather than optimistic fiction |
| Password | POST `/api/v1/customer/change-password` | currentPassword/newPassword; 204 clears session and navigates login |
| Shipment create | POST `/api/v1/customer/shipments` | sender/recipient/parcel/items/pickupMethod/dropOffWarehouseId/paymentMethod/confirmedFee/note; Idempotency-Key preserved on uncertain retry |
| Shipment list | GET `/api/v1/customer/shipments` | page/size/q/paymentMethod/syncStatus/createdFrom/createdBefore; server items/count and capabilities; VN day boundaries converted to instants |
| Shipment detail | GET `/api/v1/customer/shipments/{shipmentId}` | numeric ID; response shipment snapshot + tracking availability/sourceStatus/events; trackingCode is display/search data |
| Cancellation | POST `/api/v1/customer/shipments/{shipmentId}/cancellations` | body reason required, trimmed max500; Idempotency-Key preserved; reports cancellationStatus separately from sync/payment/refund |
| Start VNPay | POST `/api/v1/customer/shipments/{shipmentId}/payments/vnpay` | paymentId/paymentUrl/expiresAt; stores approved account/payment/shipment context then HTTPS same-tab redirect |
| Payments | GET `/api/v1/customer/payments`, `/{paymentId}` | items pagination, shipmentId/paymentMethod/paymentStatus filters; actual owner-scoped persisted payment state |

Payment states: PENDING/UNKNOWN/PAID/FAILED/EXPIRED. Methods CASH/VNPAY. Cancellation: NONE/REQUESTED/UNKNOWN/CONFIRMED/REJECTED. Synchronization: WAITING_PAYMENT/PENDING/PROCESSING/SYNCED/UNKNOWN/BLOCKED/CANCELLED. Refund: PENDING/PROCESSING/SUCCESS/FAILED. These enums describe independent domains; no mapping of sync to delivered or cancel to refund success is introduced.

Detail tracking availability is NOT_READY/AVAILABLE/UNAVAILABLE. Empty available events remain empty; unknown sourceStatus is displayed safely rather than converted into invented lifecycle events. Dashboard Shipping metrics and public tracking are unavailable pending external contracts; DROP_OFF does not send a fake warehouse ID.

API errors use Problem Details `code`, `detail`, `fieldErrors` and correlation ID, preserving safe user-facing messages. A transient bootstrap error offers retry; it does not silently turn a valid account into guest. Mutations have no blanket automatic retry. Bounded read polling stops after its window and respects terminal state/rate limiting. Financial totals are only from aggregate endpoints; paged rows are never summed as history totals.

VNPay result is a Frontend route, not a provider confirmation endpoint. URL query strings cannot mark PAID. The stored context is only correlation information; the protected payment GET decides persisted status and ownership. Missing/foreign context directs the customer to history, without guessing the newest attempt. No new payment provider or automatic refund processing is implemented.

## Verification evidence

Backend unit tests live only in `test/backend`. Maven service compilation and focused unit verification are recorded by the implementation handoff. HTTP/database/service integration is a separate acceptance step; passing service compilation and mocked unit tests alone does not establish live Pricing/VNPay/Shipping compatibility.

Backend verification (2026-12-01): `mvn.cmd -q -f customer-service/pom.xml -DskipTests install` passed; `mvn.cmd -q -f test/backend/pom.xml test` passed (133 tests, including 12 prerequisite unit tests). Three new MySQL/HTTP cases are present in CustomerPrerequisitesIT. Running `mvn.cmd -q -f test/backend/pom.xml -Pintegration -Dit.test=CustomerPrerequisitesIT -DskipTests=false verify` failed before application context initialization because the configured local test database rejected authentication: `Plugin 'mysql_native_password' is not loaded`. No TEST_DB_* override exists in local .env; database authentication was not modified. Those live ownership/range/projection scenarios remain unverified until an isolated working test account is configured.
