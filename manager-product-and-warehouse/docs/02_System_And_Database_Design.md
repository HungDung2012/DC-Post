# System and database design

Updated 2026-12-07. Current design follows the
[ownership specification](superpowers/specs/2026-12-07-service-data-ownership.md).
Released historical schemas are not the current ownership contract.

## Service topology

Browser -> Warehouse Nginx -> Warehouse HTTP/usecase -> Warehouse PostgreSQL.
Warehouse calls Customer read APIs for canonical parcel data and Admin staff APIs
for staff identity. Admin calls Warehouse for assignments/status/references.
Customer keeps submission/cancellation/tracking bridges and obtains permitted GPS
from Admin. Internal owner reads do not enrich by calling their consumers back.

Docker services postgres, migrate, api and frontend share dc-post-net.
Frontend publishes 3000:80 and proxies /api/ and /health to api:8082.
Configure reachable owner URLs; localhost inside a container addresses that
container, not a different service. Never expose service API keys in Vite bundles.

## Current application table ownership

| Database owner | Tables |
|---|---|
| Customer: 7, unchanged | users, roles, user_roles, shipments, shipment_items, payments, refunds |
| Admin: 5 | staff_accounts, staff_roles, staff_account_roles, shippers, shipper_locations |
| Warehouse: 9 | products, warehouses, warehouse_staff, inventory, inventory_transactions, shipment_operations, shipment_statuses, shipment_tracking_events, shipment_idempotency_records |

Counts exclude migration-tool metadata. Tables with similar historical names in
different databases do not authorize joins or duplicate persistence.

## Warehouse facts and references

- products: warehouse catalog facts for manual inventory; not parcel declared items.
- warehouses and warehouse_staff: physical sites and Admin-owned staff ID references.
- inventory: quantities per unique (warehouse_id, product_id).
  Historical reserved_quantity compatibility must not reactivate order reservations.
- inventory_transactions: durable manual import/export/adjust audit.
- shipment_operations: unique tracking_code plus local operational ID, status,
  current warehouse, assigned staff ID, accepted/updated/delivered timestamps.
  Storage accepted_at is operational acceptance time; operation JSON created_at
  represents that local time, not canonical Customer parcel creation time.
- shipment_statuses and shipment_tracking_events: operational vocabulary/history,
  scanned actor, location, note and assigned-shipper audit reference.
- shipment_idempotency_records: operation type, tracking code, key, request hash/outcome.

Customer is referenced only by tracking code. Warehouse does not store Customer
IDs, contacts, cargo, fees, pickup method, selected drop-off site or canonical
Customer creation timestamps. Such data exists only in per-request composed DTOs.
Admin staff references are logical IDs validated through Admin HTTP.

New Warehouse SQL must not add FOREIGN KEY/REFERENCES or CHECK constraints.
Use primary keys, appropriate unique business keys and NOT NULL; enforce
relationships, permissions and business rules in Go usecases. delivered_at is
nullable TIMESTAMPTZ. No current orders/order_status_history table is required.

## Composition and transactions

A composed parcel is {customer:{customerId,shipment:<Snapshot>},operation:null|<Operation>}.
Customer shipmentId, Warehouse shipment_id and tracking_code are distinct
identifiers. Join owner responses by exact tracking code and validate completeness
where required; never substitute an integer ID from another namespace.

Stock changes and their ledger entries share one Warehouse transaction.
Status commands lock the operation, validate assignment/transition and persist
event, current state and idempotency result together. Owner HTTP checks do not
create a distributed transaction with Admin.

## Forward transition and recovery

Migrations 000001 through 000005 are released history. Do not rewrite them to
pretend removed tables never existed. Forward migration 000006 retires SKU
orders/finance/detail replicas, renames shipments to shipment_operations and
removes Customer-owned columns. It must refuse nonempty local SKU/finance/history,
ORDER shipments or outstanding reservations requiring reconciliation.

Admin separately guards old users/roles/user_roles renames, preserving staff IDs,
and refuses ambiguous identities or nonempty duplicate business tables.
Customer Flyway migrations/entities/schema remain unchanged.

Stop old writers; take and restore-test backups; inventory/export local-only
history; reconcile through approved owner APIs; rehearse forward migration in an
isolated database. Do not delete business rows to bypass guards. After destructive
retirement, rollback means verified backup restore and application/config rollback,
not a claim that a down migration can reconstruct discarded history.
