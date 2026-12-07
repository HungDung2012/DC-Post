# Customer runtime contracts (2026-12-06)

This document supersedes the earlier provisional `/dev/shipping/*` and `/dev/warehouse/*` contracts.
It records the approved Customer/warehouse bridge and the local pricing decision; it adds no database tables.

## Pricing

The default `PRICING_MODE=LOCAL` runs without any external Pricing service. The server uses exact `BigDecimal` arithmetic:

`feeVND = PRICING_FIRST_KG_FEE + ceil(max(weightKg - 1, 0)) * PRICING_ADDITIONAL_KG_FEE`

Defaults: first kg 20,000 VND, every additional started kg 5,000 VND. Examples: 1 kg -> 20,000; 1.001 kg -> 25,000; 2 kg -> 25,000; 2.001 kg -> 30,000. Dimensions and addresses remain validated shipment inputs and add no surcharge under this approved rule. Rates must be nonnegative whole VND amounts within the existing shipping fee limit.

The existing quote endpoint and create endpoint use the same `PricingClient`. Creation recomputes the fee and returns existing `FEE_CHANGED` with the current fee when `confirmedFee` differs. The server persists the verified value to existing `shipments.shipping_fee`; payment and cancellation retain the stored fee. Existing idempotent creation replays retain their original fee. No tariff, quote, or other table is introduced.

Optional `PRICING_MODE=HTTP` retains the separate provisional `/dev/pricing/quote` adapter and requires an explicit `PRICING_BASE_URL`. No external HTTP Pricing provider has been verified. LOCAL is the runnable default.

## Customer public facades

Both endpoints permit anonymous reads. Tracking uses the existing bounded per-IP request limiter (20 requests/minute by remote address, `Retry-After` on HTTP 429); forwarded IP headers are not trusted. Tracking codes accept 1-64 ASCII letters, digits, underscore, or hyphen and must start with a letter or digit. Invalid codes fail before upstream calls.

- `GET /api/v1/public/warehouses/drop-off` -> `{ "items": [{ "warehouseId": 101, "name": "Branch", "address": "District" }] }`. IDs are positive numeric warehouse IDs. Directory failure returns a safe 503 problem, not an empty or mock directory.
- `GET /api/v1/public/tracking/{code}` -> `{ "trackingCode": "DC123", "sourceStatus": "CREATED", "updatedAt": "...", "publicEvents": [{ "sourceStatus": "CREATED", "occurredAt": "...", "area": "District" }] }`. The DTO has no private details, contact data, or shipment items; upstream extra fields are not forwarded. An event may have an empty area when no warehouse is associated.

Public tracking absence maps to HTTP 404 `TRACKING_NOT_FOUND`; upstream outages, unauthorized credentials, or malformed responses map to safe HTTP 503 `SHIPPING_UNAVAILABLE`. Upstream error bodies and credentials are not returned to browsers.

## Authenticated dashboard

`GET /api/v1/customer/dashboard?days=7|30|90` retains all local fields and adds nullable `shippingMetrics`:

`{ "shippingMetricsAvailability": "AVAILABLE", "shippingMetrics": { "total": 4, "created": 1, "inTransit": 1, "delivered": 1, "failed": 0, "cancelled": 1 } }`

On dependency failure, availability is `UNAVAILABLE` and metrics are `null`, while the local dashboard remains available. The request uses the authenticated owner and the same Asia/Ho_Chi_Minh creation window (`createdFrom` inclusive, `createdBefore` exclusive). Metrics describe warehouse shipment states, while existing totals/chart/payments remain the Customer database's records. No delivery metric is inferred from local payment or sync status. The warehouse call does not hold a database transaction open.

## Warehouse wire contract and configuration

`WAREHOUSE_BASE_URL` and `SHIPPING_BASE_URL` both target the warehouse Go API (Docker Desktop default example `http://host.docker.internal:8082`). Set `WAREHOUSE_API_KEY` to the warehouse's configured trusted internal key. The key is sent only to `/api/v1/internal/*` as `X-API-Key`, never to public routes. Blank keys fail closed for internal operations.

All adapters validate the Go `{success,data}` envelope and explicitly map snake_case wire fields. They consume:

1. `GET /api/v1/public/warehouses/drop-off`
2. `GET /api/v1/public/shipments/tracking/{code}`
3. `POST /api/v1/internal/shipments/submissions`
4. `GET /api/v1/internal/shipments/submissions/{code}`
5. `POST /api/v1/internal/shipments/submissions/{code}/cancel`
6. `GET /api/v1/internal/shipments/submissions/{code}/cancellations/{requestKey}`
7. `GET /api/v1/internal/shipments/tracking/{code}`
8. `GET /api/v1/internal/customers/{customerId}/shipments/summary?from=...&before=...`

Submission uses stable `Idempotency-Key`, `tracking_code`, numeric `drop_off_warehouse_id`, flattened sender/recipient and parcel fields, item `declared_value`, and the persisted shipment's `external_customer_id` and `creation_channel`. ONLINE requires its actual positive owner ID. COUNTER permits a null owner and sends `creation_channel=COUNTER`; no customer ID is fabricated and the browser cannot supply owner/channel identity through this mapping. The warehouse enforces this trusted internal bridge. The Customer service rejects an ownerless ONLINE submission before sending it.

Submission lookup's successful envelope with `status=NOT_FOUND` is authoritative and permits the existing bounded retry with the same key/payload. HTTP 404, timeout, malformed data, and unknown results never authorize a resend. The receiver persists deduplication and rejects same-key payload changes. Mutation responses validate tracking code and request key before acknowledging confirmation. Cancellation lookup has its own operation and never derives cancellation from a submission lookup; `NOT_FOUND` remains unknown for cancellation.

## Verification limits

Backend unit tests cover all eight adapters, exact pricing boundaries/configuration, quote-to-create fee confirmation, owner/channel mapping, directory IDs, public privacy, validation, error mapping, request limiting, and dependency fallback. Maven server install and backend unit tests run with Java 21. These checks do not exercise live MySQL/PostgreSQL migration state, deployed cross-service credentials, VNPay, or end-to-end container networking. No database integration profile is claimed.
