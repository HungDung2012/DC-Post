# Execution instructions for the current architecture

Updated 2026-12-07. Supersedes the previous SKU-order/finance coding checklist.
Read [scope](00_Project_Context_And_Scope_Guard.md), current documents 01-07 and
the [approved ownership spec](superpowers/specs/2026-12-07-service-data-ownership.md)
before changing behavior. Follow the active
[task plan](superpowers/plans/2026-12-07-service-data-ownership.md).

## Boundaries

Customer owns seven unchanged application tables and canonical customer/parcel/
finance facts. Admin owns five staff/profile/GPS tables. Warehouse owns nine
catalog/stock/physical-operation tables. Cross-service access uses HTTP only.
No shared SQL, cross-database joins or persistent canonical-data replicas.
The accepted product scope is Customer parcels plus manual warehouse inventory;
there is no active SKU-selling/order-payment/refund feature in Warehouse/Admin.

Warehouse edits stay under manager-product-and-warehouse/ unless explicit task
authorization assigns Customer/Admin work. Do not alter released SQL/Flyway
history to conceal old ownership. New Warehouse migrations add no FK/CHECK
constraints. Never modify the Customer schema for this transition.

## Execution sequence

1. Read owner contracts and current router/DTOs before writing adapters.
   Preserve ID namespaces and distinguish 0-based Customer pages from 1-based
   Warehouse pages.
2. Write and run meaningful failing tests for owner auth/failures, composition,
   command idempotency/assignment checks and retirement safeguards.
3. Implement the smallest coherent vertical change. Keep outbound keys/timeouts
   server-side; validate owner envelopes and matching tracking/operation identity.
4. Verify targeted checks, then relevant complete suites and production builds.
   Diagnose failures before proposing fixes. Never claim success from old output.
5. Review migration preflight, runtime route registration, frontend payload
   handling, authorization and GPS compatibility together. Update current docs
   when the accepted contract changes.

## Required checks

- Warehouse and Admin: fresh go test ./... in each module.
- Customer: relevant/full backend tests with a fresh required artifact.
- Changed frontends: their test scripts and production builds.
- Configuration: compose validation and reachable owner endpoints where available.
- Migration: isolated restored PostgreSQL rehearsal, table ownership inspection
  and rollback evidence before deployment, never against an unreviewed live DB.

Maven must not overlap Go/frontend builds on this machine. Coordinate resource
usage rather than treating environmental build failures as passing checks.

## Review traps

No Customer integer ID as staff/order/operation ID; no invented order_id; no
shipping fee labeled COD; no blank-key internal access; no local SQL fallback;
no Customer contacts cached as Warehouse/Admin entities; no active /orders or
SKU shipment creation; no removed reservation or finance controls in the UI.
RETURNED remains terminal/distinct and Customer GPS remains visible by API.

Reference APIs fail closed but are not distributed transaction locks. Do not
claim assignment/deactivation atomicity under the current frozen contracts.

## Completion report

State exactly what changed and which fresh checks passed. Report owner outages,
migration rehearsal limits and remaining concurrency limits plainly. Keep backups,
preflight/reconciliation and deployment approval separate from code verification.
Do not run live migrations, publish or commit unless the task authorizes it.
