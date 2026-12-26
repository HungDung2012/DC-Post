# Service data ownership

User direction, 07/12/2026: each fact has one owning service; consumers call APIs.
Customer's database is canonical and must not change. Additive authenticated
internal Customer APIs are explicitly approved. Existing customer APIs remain.

## Ownership

| Service | Owns | Does not persist |
|---|---|---|
| Customer | Customer accounts/roles, canonical parcel and declared items, sender/recipient snapshots, transport fee, payment attempts/refunds, customer cancellation intent | Warehouse physical state, staff accounts or GPS |
| Warehouse | Products, warehouses, staffing references, stock and stock ledger; physical shipment processing, current warehouse/status, events, shipper reference, idempotency | Copies of Customer contact/cargo/payment/refund records or local identity accounts |
| Admin | Staff/Admin/Shipper accounts and staff roles, shipper profile, latest GPS | Orders, parcels, products, stock, warehouses, Customer accounts, payments/refunds |

Staff and Customer integer IDs are different namespaces. Staff identity remains
Admin-owned; Customer's CUSTOMER-only authentication is not reused for staff.

## Contract decisions independent of the SKU workflow

- Customer read APIs: `/api/v1/internal/shipments` (paginated search),
  `/api/v1/internal/shipments/by-tracking/{trackingCode}` (one canonical parcel),
  `/api/v1/internal/shipments/batch` (bounded POST batch lookup).
- All require an explicit `SHIPMENT_READ` service authority via the existing
  API-key filter. Missing/blank keys are disabled, wrong permissions are denied.
- Response `{customerId: nullable long, shipment: existing ShipmentDetailResponse.Snapshot}`.
  The snapshot uses the existing camelCase fields, numbers/decimals and UTC
  timestamps. Reads use only Customer's repositories and no outbound enrichment,
  avoiding a Customer→Warehouse→Customer request cycle.
- List query `q`, `page` (0-based), `size` (1..100), optional `customerId`; response
  `{items,totalElements,totalPages,page,size}`. Stable createdAt/id ordering.
- Batch body `{trackingCodes:[...]}` (1..100 unique, nonblank <=255 chars);
  response `{items:[...]}`; unknown codes omitted. Clients verify identity/count
  where completeness is required. No personal information is logged or cached
  persistently by consuming services.
- Warehouse composition joins owner API data with local processing state by
  tracking code; owner failures return service errors, never local replicas.
- Admin shipper commands are forwarded to Warehouse; Warehouse owns assignment
  validation, state transitions and history transactions.
- Existing Customer→Warehouse submission/cancellation/tracking/GPS contracts
  remain compatible while their backing storage stops copying Customer facts.

## Approved SKU decision

The user explicitly selected: **only Customer parcels; retire Warehouse product
sales**. Remove SKU order creation, sale-price payments/refunds and order-based
stock reservations. Retain catalog and manual warehouse inventory operations.
The user also explicitly requires Customer tracking to continue displaying GPS.
GPS is owned by Admin and exposed through the existing authorized tracking bridge;
ownership does not restrict Customer from displaying it by API.

## Frozen downstream contracts

Warehouse owns nine application tables: products, warehouses, warehouse_staff,
inventory, inventory_transactions, shipment_operations, shipment_statuses,
shipment_tracking_events, shipment_idempotency_records. Operational rows reference
Customer only by unique tracking_code, and own status/location/shipper/timestamps.
They do not persist customer IDs, contact, cargo, transport fees, pickup method,
drop-off warehouse selection or canonical Customer creation time.

Admin owns staff_accounts, staff_roles, staff_account_roles, shippers and
shipper_locations. Existing staff User/Role API JSON remains compatible; internal
table names distinguish staff identity from Customer identities. Staff integer
IDs remain stable through guarded table renames.

### Warehouse API for UI

- GET `/api/v1/customer-parcels?page=1&limit=20&q=...`: return
  `{items:[{customer:<canonical response>,operation:<nullable operation>}],pagination:{page,limit,total}}`.
  Use Customer pagination/search; join local operations by tracking code.
- GET `/api/v1/customer-parcels/:tracking_code`: return
  `{customer:<canonical response>,operation:<nullable operation>}`.
- operation JSON: `{shipment_id,tracking_code,status_id,current_status,
  current_warehouse_id,shipper_id,delivered_at,created_at,updated_at}`. Dates ISO8601.
- Keep existing scan, public/internal tracking, submissions, cancellations,
  assignment and customer summary paths; adapt implementation to owner lookups.
- Retire `/orders*`, local payment/refund and SKU shipment-creation routes rather
  than interpreting old order IDs as Customer shipment IDs.

### Warehouse API for Admin shipper operations

All use existing `X-API-Key` internal authorization and actor-scoped paths.

- GET `/api/v1/internal/shippers/:staff_id/assignments?page=1&limit=10&q=&status=`
  returns `{items:[{customer:<canonical response>,operation:<operation>}],
  pagination:{page,limit,total},summary:{CREATED:n,IN_TRANSIT:n,...}}`.
  status is a Warehouse status code. q may match tracking/contact; owner lookup
  must be used for canonical data and no persistent replicas introduced.
- PATCH `/api/v1/internal/shippers/:staff_id/assignments/:shipment_id/status`
  body `{status,note,request_key}`; verify current assignment, allowed transition,
  failure reason, idempotency and atomically persist operational status/event.
- GET `/api/v1/internal/shippers/:staff_id/references` returns
  `{open_assignments:n,has_history:boolean}`. Dependency failure must fail closed.
- Status mapping in Admin BFF: CREATED↔PENDING_PICKUP, IN_TRANSIT↔PICKED_UP,
  OUT_FOR_DELIVERY↔DELIVERING, DELIVERY_FAILED↔FAILED; DELIVERED/CANCELLED unchanged.
  RETURNED is terminal and presented separately. Update Admin frontend to address
  shipments by shipment_id and render canonical contact/cargo/fee; never label
  transport fee as merchandise COD. No fake order_id or Customer IDs as staff IDs.

### Admin staff owner API

- GET `/internal/staff/:user_id`, authenticated with `X-API-Key` configured by
  `INTERNAL_STAFF_API_KEY`; returns `{user_id,active,roles:["Admin","Shipper"],full_name}`.
- A missing/blank configured key disables the endpoint; no fallback public access.
- Warehouse uses `ADMIN_BASE_URL`, `ADMIN_API_KEY` for identity existence checks,
  instead of querying a local users table. Customer keeps existing GPS configuration.
- Admin uses its existing `WAREHOUSE_BASE_URL`/`WAREHOUSE_API_KEY` for operations.
  Warehouse uses `CUSTOMER_BASE_URL`/`CUSTOMER_READ_API_KEY` for canonical reads.

## Data transition

Removing models from AutoMigrate alone is insufficient. Retiring physical tables
requires an explicit forward migration and a preflight for existing data.
Never discard locally-only orders, finance history or stock reservations.
Existing data that cannot be represented by the approved owner contract must
block automatic retirement and be reported, with backup/export and recovery
instructions. Customer Flyway migrations/entities/schema are not modified.

Warehouse nonempty canonical replicas also block by default. After export and
per-tracking-code verification against Customer, the operator can explicitly set
`dcpost.ownership_reconciled=true` on the migration connection. This cannot bypass
the legacy sales/finance/reserved-stock guard. Operational `accepted_at` comes
from the first local scan, with upgrade-time fallback. Staff identity retirement
blocks Customer/unclassified accounts and preserves IDs through in-place rename.

## Verification

Test owner-read authentication, pagination/batch validation, missing parcels,
dependency failure, foreign identity namespaces, idempotent commands, concurrent
status mutations and table ownership after migrations. Run both Go service test
suites, Customer backend tests (install fresh artifact first), frontend checks
for changed flows, and migration checks in an isolated database when available.
No build/test process runs simultaneously with Maven on this machine.
