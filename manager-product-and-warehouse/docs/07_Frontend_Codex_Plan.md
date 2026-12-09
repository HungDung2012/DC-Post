# Frontend requirements: staff parcel and warehouse console

Updated 2026-12-07. Replaces the former SKU-sales/payment/refund screen plan.
See [HTTP contracts](04_API_Specification.md) and the
[ownership specification](superpowers/specs/2026-12-07-service-data-ownership.md).

## Warehouse frontend scope

Keep React/TypeScript/Vite and the established Vietnamese staff console.
Navigation covers operational overview, Customer parcels, tracking, warehouses,
catalog and manual inventory/history. A historical OrdersPage component or hash
may remain for compatibility only if its rendered behavior is Customer parcel
search/detail; it must not create SKU orders or expose local finance actions.

STAFF/ADMIN sessions access staff pages and owner-composed contacts. CUSTOMER
sessions use Customer's application and public tracking/drop-off endpoints.
Development JWT helpers must remain development-only and cannot expose internal
service API keys or substitute Customer IDs for Admin-owned staff IDs.

## Canonical parcel list/detail

Call GET /api/v1/customer-parcels?page=1&limit=20&q= and
GET /api/v1/customer-parcels/:tracking_code. Read:
{success:true,message:"OK",data:{items:[{customer,operation}],pagination:{page,limit,total}}}.

customer is {customerId,shipment:<existing camelCase Snapshot>}. Render sender,
recipient, declared items, parcel.weightKg, shippingFee and owner creation time
from that snapshot. Render Warehouse status/location/assignment only from
operation. Operation may be null before acceptance; disable actions needing a
Warehouse shipment_id and explain that no operational record exists yet.

Do not synthesize order IDs, cache a persistent duplicate customer record, offer
catalog-item selling controls or interpret shipping fee as merchandise COD.
Show owner outages explicitly; an unavailable dependency is not an empty list.

## Tracking and actions

Use tracking_code for lookup and local operation.shipment_id for scans.
Display CREATED, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED, DELIVERY_FAILED,
RETURNED and CANCELLED distinctly. Public tracking remains privacy-minimized.
Customer tracking retains its authorized Admin GPS display; no frontend database
or Warehouse GPS copy is needed.

Admin's separate Shipper UI preserves its frontend /shipper/orders paths but
addresses shipment_id. It renders canonical contact/cargo/fee, maps display
statuses and keeps one request_key across retries of the same action. Warehouse
owns transition authorization and durable event/idempotency behavior.

## Manual inventory and permissions

Keep products, warehouse membership, manual import/export/actual-count adjustment
and ledger filtering. Existing catalog/inventory list endpoints use data arrays
and top-level meta, unlike new parcel composition pages.
Preserve validation, membership restrictions, loading/error states and explicit
zero actual counts. Remove SKU reservations, order payment/refund forms and
ORDER shipment creation controls. Historical reserved fields are compatibility
data, not an invitation to restore reservation UI.

## Deployment and acceptance

Nginx publishes localhost:3000 and proxies /api/ and /health to api:8082.
postgres, migrate, api and frontend share dc-post-net. Owner API keys stay in
backend environments; use reachable Customer/Admin URLs for the deployment.

Test staff-only page behavior, exact nested parcel pagination, nullable operation,
canonical owner field names, dependency errors, scan IDs, retired action absence
and retained tracking/GPS behavior. Run changed frontend tests and production
builds, followed by the relevant backend checks. Validate compose configuration;
a real end-to-end smoke run requires available owner services and isolated test
data, and must not create live SKU orders or bypass migration preflight.
