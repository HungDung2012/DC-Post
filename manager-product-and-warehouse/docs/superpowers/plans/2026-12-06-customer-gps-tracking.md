# Customer GPS implementation plan

Binding spec: `../specs/2026-12-06-customer-gps-tracking.md`.

Ruling: use the user's current dirty feature/develop workspace in place. Previous
remediation is uncommitted and must be preserved; moving to a new clean worktree
would omit its essential APIs. Isolate files by ownership, no reset/commit/push.
Ruling: user explicitly requested Customer tracking using Admin GPS; necessary
assignment bridge is in scope per scope guard, not a new Shipper delivery module.
Ruling: use parallel implementation for independent service tasks after fixing
contracts, with root integration/frontend and independent final review. Required
execution/TDD/verification workflow applies per task; no intermediate approvals.

- [x] Warehouse: RED private vs public DTO/assignment authorization, source/status/
  lock/ID handling; implement bridge and API docs; Go tests GREEN.
- [x] Admin: RED internal key/owner/status/active assignee/filter/error cases and
  assignment validation; implement bounded Warehouse client + GPS resolver and
  assignment UI; Go and frontend verification GREEN.
- [x] Customer backend: RED ownership/no-network, envelope/echo/coordinate/time
  validation, lifecycle/staleness/errors/public privacy; implement dedicated GPS
  client, service/controller and config; Maven tests GREEN.
- [x] Customer frontend (root): RED response/polling/coordinate-state helpers;
  add Leaflet map to authenticated detail and precise status text; tests/build GREEN.
- [x] Integration: compare actual wire contracts, configuration/examples/compose,
  write runbook, independent focused review, close concrete findings with regression
  tests; fresh Go/Maven/frontend/Compose/diff verification, record actual limits.

Progress/evidence will be appended below. No DB migration is needed or permitted.

## Completion evidence, 2026-12-06

- Implemented existing-column assignment bridge, owner-only Admin latest-GPS
  resolver and Customer GPS endpoint/map. No migrations, new tables/columns,
  fake Admin orders, Kafka consumers in Customer or public GPS exposure.
- Warehouse HTTP private responses retain the existing `success/message/data`
  envelope. Fields inside `data` are flat; Admin GPS -> Customer is raw JSON.
  Independent review found the initial Admin envelope mismatch; regression tests
  first demonstrated failure, then confirmed the corrected envelope parser.
- Independent review also closed nullable-owner counter assignment, inconsistent
  NOT_ASSIGNED/nonmoving upstream data, network errors without HTTP status using
  15s rather than 30s polling, and map chunk failure taking down shipment detail.
  Frontend network polling regression was observed RED (15000 vs 30000), then GREEN.
  The lazy map has a local error boundary; coordinates/time/link remain outside it.
- Root final fresh `go test ./... -count=1`: Warehouse all packages PASS; Admin all
  packages PASS. Portable Go 1.25.5 and temporary shared caches used.
- Root final Customer Maven server install PASS; backend suite 177 tests,
  0 failures/errors/skipped PASS. Offline Maven cache used; optional `clean` plugin
  is uncached so normal install/test performed fresh compilation instead.
- Customer frontend 11/11 tests PASS; final TypeScript + Vite build PASS. Admin
  frontend agent verification 4/4 tests + production build PASS (esbuild needed
  sandbox escalation). No Warehouse frontend change for this feature.
- All three Compose configurations validated individually (exit 0).
  `git diff --check` PASS. No live DB changes, `.env` overwrites or commits.
- Docker Desktop Linux engine pipe unavailable. Live Kafka/DB/browser smoke and
  capacity/fault testing were not run. Follow Customer runbook for real service
  keys, assignment, moving shipment state and a Shipper publishing GPS.
- Runbook: `Customer-service/docs/customer-gps-tracking.md`; links added to
  Customer API docs/README, Admin GPS recovery and remediation handoff.
