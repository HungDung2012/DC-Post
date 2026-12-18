# Service Data Ownership Implementation Plan

> Implement using executing-plans/test-driven-development. Delegate independent service tasks with explicit file boundaries; review final contracts and code before completion.

**Goal:** Remove replicated domain tables from Admin/Warehouse and resolve external data via authenticated owner APIs, using Customer's unchanged schema.

**Spec:** ../specs/2026-12-07-service-data-ownership.md

**Architecture:** Customer canonical parcel/finance; Warehouse operational state/inventory; Admin staff/GPS. Preserve service API envelopes and authorization at each boundary; no direct SQL across owners.

## Global constraints

- No changes to Customer DB migrations, entities or constraints.
- Additive internal Customer endpoints authorized; public/customer contracts preserved.
- Existing checkout feature/develop contains the prior audit report; preserve user files.
- No live DB writes or destructive migration runs during implementation.
- New architecture supersedes the old audit's recommendation to retain replicated schemas.
- No Maven and other builds concurrently. Coordinate test runs across workers.
- Never move merchandise revenue into transport-fee fields.

## Tasks

### 1. Canonical Customer internal read APIs — independent

Files: Customer shipment internal DTO/controller/read service and repository as needed; application.yml internal credential permissions; Customer backend tests; API docs/config examples.

1. Write failing service/security/validation tests and observe RED.
2. Implement by-tracking, bounded batch and stable paginated search without outbound calls.
3. Add a distinct Warehouse read credential using existing API-key permissions.
4. Install fresh server artifact, run focused tests then the relevant unit suite; record evidence.
5. Verify Customer migration/entity files unchanged.

### 2. Freeze remaining owner contracts after SKU decision

Finalize Warehouse operations/assignment/reference endpoints, Admin staff identity lookup,
Customer command/financial read needs, frontend mapping and migration data preconditions.
Keep the decision and interface conflict scan in this file before implementation.

### 3. Remove Admin replicas and use owner APIs

TDD: HTTP assignment listing/status/reference validation, fail-closed dependency failure,
staff namespace handling and migration/model ownership. Retain staff/GPS only. Explicitly
retire old tables with guarded migration and documented backup/recovery.

### 4. Warehouse ownership and Customer composition

TDD: canonical reads vs operational persistence, batch enrichment, no contact/cargo copies,
summary/ownership/GPS and submission/cancellation retries. Replace direct local users SQL
with Admin staff owner API. Apply the selected SKU decision coherently across usecases,
router and migration; preserve stock ledger semantics.

### 5. Frontend/API/config migration

Update affected Warehouse UI/DTO/client paths to canonical parcels and operational commands
as approved. Preserve existing Admin frontend behavior by adapting API envelopes/statuses.
Set service URLs/keys using Docker network/host conventions. Supersede misleading audit
and architecture docs; publish exact endpoint contracts and upgrade/rollback steps.

### 6. Review and verification

Run focused tests per task, a contract/spec review, full Go suites, relevant Customer tests,
frontend checks and fresh production builds. Exercise migrations in isolated databases if
available, otherwise report that limit explicitly. No production migration execution.

## Execution ledger

- Read scope guard and mandatory skills; user correction accepted.
- User approved additive authenticated Customer internal APIs, schema frozen.
- Source investigation: Admin minimum owns staff/roles/shipper/GPS only. Warehouse SKU
  sales are distinct from Customer parcels. User explicitly approved retiring SKU sales;
  confirmed Customer must keep displaying GPS from the owner API.
- Preflight: Task 1 consumes existing Shipment entity and Snapshot without schema changes;
  produces new endpoints independent of pending SKU retirement. No conflicts found.
- Contract freeze: spec now defines owner table sets, Customer composition, Warehouse
  assignment/status/reference APIs, Admin staff owner API, status mappings and config.
  Task interfaces have no unresolved ownership conflicts. No Customer schema changes.
- Status: all implementation tasks complete in the shared working tree. No commit,
  deployment or application database migration was performed.
- Customer: list/detail/batch owner APIs added with explicit SHIPMENT_READ and
  distinct key; schema/entities/migrations untouched. Fresh installed artifact and
  all 31 suites / 181 tests passed with zero failures, errors or skips.
- Warehouse: canonical composition, staff owner lookup, operational commands,
  status/references/summary/GPS bridges implemented; SKU production code and routes
  retired. Final fresh `go test -count=1 ./...` passed with OWNERSHIP_TEST_DSN enabled.
- Admin: only staff/GPS ownership; canonical Warehouse BFF and protected staff API;
  guarded stable-ID migration. Final fresh `go test -count=1 ./...` passed with
  ADMIN_MIGRATION_TEST_DSN enabled. Frontend 4 tests and production build passed.
- Warehouse frontend: parcel list/detail, staff gates, canonical fees/contact/cargo,
  deep-linked tracking, safe public Customer tracking and failure notes; no SKU
  sales mutations. Final 46/46 tests and TypeScript/Vite production build passed.
- PostgreSQL 16 rehearsal used a separate data directory on localhost:25463, not an
  application DB. Warehouse migration tests proved schema9, preservation of
  tracking/events/idempotency, default reconciliation guard and reserved-stock
  blocker. Admin tests proved schema5, stable identity/profile/GPS IDs, history and
  nonstaff blockers, restart and transaction rollback on DDL dependency failures.
  Runtime Warehouse SQL also passed concurrent status replay, canonical contact,
  assignment, cancellation, exact scan receipt, note roundtrip, summary and GPS tests.
  Test schemas were cleaned and the temporary PostgreSQL instance stopped.
- Independent review findings were fixed with regression tests: real Admin user_id
  decoding, exact keyed scan receipts, persisted tracking-note reads, single Admin
  reference snapshot. Final rereview found no further important defects. Assignment
  composition tests cover zero and 101 records with bounded Customer batches.
- Documentation 00–07, ownership report, README and migration guide now describe the
  current architecture. Compose configuration validates; Customer host default is
  port18080, Admin8080. New key examples are documented without real credentials.
- Remaining deployment work: provision matching service keys/URLs, export/reconcile
  legacy rows and rehearse a restored real backup before authorized cutover. Current
  staff-reference checks are not atomic across services; pause assignment during
  staff revocation/deactivation as documented. No distributed fence is claimed.
