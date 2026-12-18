# Current HTTP API specification

Updated 2026-12-07. Frozen contracts are defined in the
[ownership specification](superpowers/specs/2026-12-07-service-data-ownership.md).
Warehouse base path: /api/v1.

## Authentication and envelopes

JWT Bearer STAFF/ADMIN protects Warehouse operational/catalog reads and actions.
ADMIN alone manages warehouse definitions and membership; STAFF is restricted to
assigned warehouses where applicable. CUSTOMER sessions do not authorize staff reads.
Internal Warehouse routes require X-API-Key matching nonblank INTERNAL_API_KEY.
Public routes below are the explicit exceptions.

Warehouse success: {success:true,message:"OK",data:<payload>}.
Error: {success:false,error:{code,message,details?}}.
New parcel/assignment pages place pagination inside data:
{success:true,message:"OK",data:{items:[],pagination:{page,limit,total}}}.
Assignments additionally include data.summary keyed by Warehouse status.
Do not treat these as data arrays or read pagination from top-level meta.
Existing catalog/inventory list handlers retain data:[...] with
meta:{page,limit,total_items,total_pages}; clients must use the endpoint's contract.

## Staff Warehouse endpoints

| Method/path | Role and purpose |
|---|---|
| GET /products; GET /products/:id | STAFF/ADMIN catalog read |
| POST /products; PUT /products/:id | STAFF/ADMIN catalog create/update |
| GET /warehouses | STAFF/ADMIN permitted sites |
| POST /warehouses; PUT /warehouses/:id | ADMIN site definition |
| POST /warehouses/:id/staff | ADMIN; body {user_id}, validated against Admin owner |
| DELETE /warehouses/:id/staff/:user_id | ADMIN membership removal |
| GET /warehouses/:warehouse_id/inventory | STAFF/ADMIN permitted stock |
| POST /inventory/import; POST /inventory/export | STAFF/ADMIN; {warehouse_id,items:[{product_id,quantity}]} |
| POST /inventory/adjust | STAFF/ADMIN; {warehouse_id,product_id,actual_quantity}; explicit zero valid |
| GET /inventory/transactions | STAFF/ADMIN audit/filter/pagination |
| GET /customer-parcels?page=1&limit=20&q= | STAFF/ADMIN canonical Customer search plus nullable operation |
| GET /customer-parcels/:tracking_code | STAFF/ADMIN composed parcel detail |
| POST /shipments/:shipment_id/tracking-events | STAFF/ADMIN scan; existing status/location request DTO |
| GET /shipments/tracking/:tracking_code | STAFF/ADMIN operational tracking |

Parcel pages use positive 1-based page and limit 1..100. Each item is
{customer:{customerId:<nullable long>,shipment:<canonical Snapshot>},operation:null|<Operation>}.
Operation is {shipment_id,tracking_code,status_id,current_status,current_warehouse_id,
shipper_id,delivered_at,created_at,updated_at}. Timestamps are ISO8601; null
operation means no accepted Warehouse processing row, not a missing Customer parcel.

## Existing public and Customer integration bridges

| Method/path | Purpose |
|---|---|
| GET /public/warehouses/drop-off | Public drop-off site options |
| GET /public/shipments/tracking/:tracking_code | Privacy-minimized public tracking |
| POST /internal/shipments/submissions | Idempotent Customer parcel acceptance |
| GET /internal/shipments/submissions/:tracking_code | Submission outcome lookup |
| POST /internal/shipments/submissions/:tracking_code/cancel | Customer cancellation command |
| GET /internal/shipments/submissions/:tracking_code/cancellations/:request_key | Cancellation outcome reconciliation |
| GET /internal/shipments/tracking/:tracking_code | Authorized internal tracking/assignment context |
| PUT /internal/shipments/submissions/:tracking_code/shipper | Assignment command |
| GET /internal/customers/:customer_id/shipments/summary?from=&before= | Customer dashboard aggregate; RFC3339 bounds |

Submission/cancellation retain existing payloads, Idempotency-Key and outcome
semantics. A compatibility request may contain Customer facts without permission
to persist a local replica. Summary resolves Customer membership through owner APIs.

## Warehouse internal APIs for Admin

- GET /internal/shippers/:staff_id/assignments?page=1&limit=10&q=&status=
  returns data:{items:[{customer,operation}],pagination:{page,limit,total},summary}.
  status uses Warehouse vocabulary; canonical data is fetched from Customer.
- PATCH /internal/shippers/:staff_id/assignments/:shipment_id/status receives
  {status,note,request_key}; returns data:<Operation>. Validate current assignment,
  transition, failure note and idempotency. Replay may return the current operation
  after later progression; it must not append another event.
- GET /internal/shippers/:staff_id/references returns
  data:{open_assignments:<nonnegative integer>,has_history:<boolean>}.

Owner failures return service errors and do not authorize staff deletion or
successful command acknowledgments. A reference snapshot is not a distributed lock.

## Customer canonical reads: additive, schema unchanged

Authenticated SHIPMENT_READ service authority is required; blank keys are disabled.
These Customer endpoints do not use the Warehouse success envelope:

- GET /api/v1/internal/shipments?q=&page=0&size=20&customerId=
  -> {items,totalElements,totalPages,page,size}; page is 0-based, size 1..100.
- GET /api/v1/internal/shipments/by-tracking/{trackingCode}
  -> {customerId,shipment}, or 404.
- POST /api/v1/internal/shipments/batch with {trackingCodes:[...]}
  -> {items:[{customerId,shipment}]}; 1..100 unique valid codes; unknowns omitted.

shipment is the existing camelCase ShipmentDetailResponse.Snapshot: shipmentId,
trackingCode, sender/recipient {name,phone,address}, parcel
{weightKg,lengthCm,widthCm,heightCm}, items, shippingFee and existing metadata.
These owner reads never call Warehouse for enrichment or persist consumer copies.

## Admin staff and frontend contracts

GET Admin /internal/staff/:user_id uses X-API-Key equal to INTERNAL_STAFF_API_KEY
and returns bare {user_id,active,roles,full_name}; blank configuration disables it.
Warehouse ADMIN_API_KEY must match. Customer IDs never identify staff.

Admin preserves /shipper/orders and /shipper/orders/:id/status as frontend paths;
:id now means shipment_id, and status requests carry request_key. Its BFF maps
CREATED/PENDING_PICKUP, IN_TRANSIT/PICKED_UP, OUT_FOR_DELIVERY/DELIVERING,
DELIVERY_FAILED/FAILED; DELIVERED/CANCELLED/RETURNED stay distinct.
Existing Customer tracking GPS API/key/privacy contracts remain compatible.

## Retired routes

/orders and all descendants, local order payments/refunds and SKU shipment
creation are retired. They must not be repointed at Customer integer IDs.
There is no supported POST /shipments for creating an ORDER shipment.
Catalog/manual inventory APIs remain active; Customer payments/refunds remain
Customer-owned APIs.
