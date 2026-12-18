# Requirements: Customer parcel operations and manual warehouse inventory

Updated 2026-12-07. This document describes the accepted current architecture.
The [ownership specification](superpowers/specs/2026-12-07-service-data-ownership.md)
is authoritative for cross-service contracts. Earlier SKU-sales requirements are historical.

## Ownership and actors

Each service owns its database and facts; consumers use authenticated HTTP APIs.
A shared PostgreSQL server does not mean a shared database or shared SQL tables.

| Service | Responsibilities |
|---|---|
| Customer | Customer identities, canonical parcels/items/contact snapshots, transport fees, payments/refunds and cancellation intent |
| Warehouse | Catalog, warehouses, staff references, manual stock/ledger, parcel processing/status/location/events and idempotency |
| Admin | Staff/Admin/Shipper identities, Shipper profiles and latest GPS |

Customer authentication remains CUSTOMER-only. Admin staff IDs and Customer IDs
are separate namespaces even when integer values happen to match. Warehouse
STAFF/ADMIN permissions and warehouse membership govern operational reads/actions.
Customers use Customer APIs and the explicitly public tracking/drop-off APIs;
they do not receive staff catalog, inventory or composed contact-directory access.

## Functional requirements

1. STAFF/ADMIN manage products and manual inventory. ADMIN creates/updates
   warehouses and assigns/removes staff references after owner identity validation.
   Import/export/count adjustment atomically updates stock and its ledger.
   No sale reserves stock; a Customer parcel is not a catalog product sale.
2. STAFF/ADMIN search canonical Customer parcels through Warehouse composition.
   Responses join Customer-owned snapshot data with nullable Warehouse processing
   state by tracking code. A parcel without an accepted operation remains visible;
   it must not receive an invented Warehouse shipment ID.
3. Customer submission creates only Warehouse processing state. Existing
   submission lookup, cancellation/outcome reconciliation and idempotency behavior
   remain compatible. No contact/cargo/fee copy is persisted in Warehouse.
4. Warehouse records physical status and tracking events. Shipper commands arrive
   through authenticated Admin-to-Warehouse APIs; Warehouse validates the current
   assignment, transitions, failure reasons and request keys in its transaction.
5. Customer tracking continues to display authorized Admin-owned GPS by API.
   Keep privacy-minimized public tracking distinct from internal contact-rich reads.
6. Customer dashboard summaries derive Customer membership from owner APIs and
   operational counts from Warehouse, without a local Customer identity replica.

## Operational state

Status vocabulary: CREATED, IN_TRANSIT, OUT_FOR_DELIVERY, DELIVERED,
DELIVERY_FAILED, RETURNED, CANCELLED. Shipper transitions include pickup,
start delivery, delivery success/failure and permitted retry/return paths.
Cancellation follows the existing Customer bridge and eligibility rules.
DELIVERED, RETURNED and CANCELLED are terminal for open-assignment checks.

Admin presentation maps CREATED/PENDING_PICKUP, IN_TRANSIT/PICKED_UP,
OUT_FOR_DELIVERY/DELIVERING and DELIVERY_FAILED/FAILED. RETURNED is shown
separately. Transport fee must never be labeled merchandise COD.

## Removed requirements

SKU order creation, order items/status history, price-based product selling,
local order payment/refund handling, ORDER shipment creation and order-based stock
reservations are retired. Do not restore these through legacy route aliases.
Customer-owned payments/refunds remain supported by Customer, unchanged.

## Reliability and acceptance

Owner authentication has no blank-key bypass. Missing owners, malformed responses
and unavailable dependencies fail explicitly; no SQL fallback or persistent
replica is permitted. Commands are idempotent, warehouse stock updates are atomic,
and concurrent shipment updates are serialized locally.

Reference reads before staff removal are point-in-time checks, not a distributed
transaction. Assignment/deactivation races require an agreed owner fencing protocol
to eliminate; current contracts do not claim cross-service atomicity.

Acceptance requires fresh relevant Go, Customer and frontend checks; regression
coverage for owner outages/authorization, namespace isolation, composition,
idempotent transitions and retained GPS; and isolated backup/migration rehearsal
before deploying destructive retirement. Never discard local-only history to
make a migration pass.
