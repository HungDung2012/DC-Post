# Implementation plan: current ownership transition

Updated 2026-12-07. This replaces the former SKU-sales implementation sequence.
The executable task plan is
[service-data-ownership](superpowers/plans/2026-12-07-service-data-ownership.md);
the [frozen specification](superpowers/specs/2026-12-07-service-data-ownership.md)
defines interfaces. This document is not a request to rerun completed work.

## 1. Preserve Customer as canonical owner

Add authenticated SHIPMENT_READ list/detail/batch endpoints using existing
repositories and ShipmentDetailResponse.Snapshot. Do not change Customer's seven
application tables, released Flyway migrations or customer-facing contracts.
Read responses contain no outbound operational/GPS enrichment.

## 2. Move Warehouse to operational-only persistence

Create bounded Customer and Admin owner HTTP adapters. Compose canonical parcel
search/detail and assigned work without persistent contact/cargo/fee/customer
copies. Keep nine owned tables: catalog/site/staff links/stock/ledger plus
operation/status/events/idempotency. Retire ORDER selling, local finance and stock
reservations; retain manual inventory and Customer integration bridges.

Deliver forward migration 000006 with blocking preflight for unreconciled local
SKU/finance/history/reservations. Preserve released migrations as history.
Validate staff references through Admin; never query a central users table.

## 3. Keep Admin identity/GPS ownership

Migrate only five staff/profile/latest-GPS tables. Guard in-place identity table
renames to preserve IDs and refuse ambiguous/nonstaff identities. Reject automatic
retirement of nonempty duplicate operational business tables.

Expose authenticated staff lookup, consume Warehouse assignments/status/references,
and update frontend to shipment_id and canonical parcel fields. Retain existing
Customer GPS bridge, Kafka flow and role protections. Use one reference snapshot
for deletion decisions; document the remaining cross-service assignment race.

## 4. Update Warehouse staff UI and deployment config

Replace SKU-sales screens/actions with canonical parcel search, read-only Customer
detail and local operational tracking/scans. Preserve catalog/manual inventory.
Use data.items/data.pagination for new composition routes; retain legacy
catalog/inventory meta parsing where applicable. Restrict staff reads appropriately.

Keep frontend Nginx -> api:8082, 3000:80 and dc-post-net. Configure Customer/Admin
owner URLs and server-only keys; do not bake service keys into browser assets.

## 5. Review and verification gates

Use failing meaningful contract/business tests before implementation changes.
Run focused checks, then fresh full Go suites, Customer backend tests and changed
frontend tests/builds. Do not run Maven and Go/frontend builds concurrently on this
machine. Review retired route absence, staff-only reads, owner failure handling,
namespace isolation, idempotent/concurrent updates and retained GPS.

Tests and documentation are evidence only for what actually ran. Production
database retirement requires a separate isolated restored-database rehearsal.

## 6. Upgrade and rollback

Stop legacy writers, take restore-tested backups and inventory local-only data.
Export/reconcile through owner APIs; never delete data merely to bypass a guard.
Run forward migration in isolation, verify 7/5/9 owner table sets excluding tool
metadata, then perform coordinated application/config cutover.

Rollback after destructive retirement uses a verified backup and prior binary/
configuration. A down migration cannot reconstruct removed contacts or finance
history. Reconcile new owner commands since cutover before resuming old behavior.
