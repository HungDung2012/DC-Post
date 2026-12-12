# Admin database ownership and upgrade

Admin uses a separate PostgreSQL database (`DB_NAME=shipment_admin`,
`DB_SCHEMA_MODE=standalone`). Warehouse owns `dc_post`; Customer owns its existing
schema unchanged. Shared PostgreSQL servers are supported, shared databases are not.
Connection/migration/seed guards reject `dc_post`, Warehouse-shaped tables and
metadata failures. Use separate service database credentials.

## Owned tables and identity

Only `staff_accounts`, `staff_roles`, `staff_account_roles`, `shippers`, and
`shipper_locations` are migrated. Staff IDs remain in the `user_id` column and are
preserved through transactional table renames from `users`, `roles`, `user_roles`.
Customer IDs are a separate namespace and are never looked up in staff tables.
The account model retains the Go/JSON name User for frontend compatibility.
Only Admin and Shipper roles are seeded; no operational statuses are seeded.

No Customer, parcel, warehouse, catalog, stock, payment or refund table belongs
here. Operational GORM models and associations have been removed. PostgreSQL
foreign-key generation is disabled for new tables. Existing indexes/sequences
are preserved by renames; IDs are never regenerated or merged.

## HTTP dependencies

`WAREHOUSE_BASE_URL` (default example `http://localhost:8082`) and
`WAREHOUSE_API_KEY` (Warehouse `INTERNAL_API_KEY`) are required for assignment,
status and reference calls. Missing configuration, connection failure, malformed
owner responses, auth rejection and dependency failure fail closed; there is no
SQL fallback. Requests time out after five seconds and do not follow redirects.

- GET `/api/v1/internal/shippers/{staff_id}/assignments` composes canonical
  Customer contacts/items/weight/shipping fee and Warehouse operation status.
- PATCH `/api/v1/internal/shippers/{staff_id}/assignments/{shipment_id}/status`
  sends `{status,note,request_key}`; Warehouse owns transitions and idempotency.
- GET `/api/v1/internal/shippers/{staff_id}/references` returns
  `{open_assignments,has_history}`. Open work prevents removal, role revocation
  and deactivation. History retains the staff account when removing its profile.

Warehouse responses use `{success,message,data}`. Admin preserves frontend
`/shipper/orders` and `/shipper/orders/:id/status`; `:id` is now a **shipment_id**.
There is no synthetic `order_id`. Status presentation maps CREATED to
PENDING_PICKUP, IN_TRANSIT to PICKED_UP, OUT_FOR_DELIVERY to DELIVERING,
DELIVERY_FAILED to FAILED; DELIVERED/CANCELLED/RETURNED remain distinct. The UI
labels shipping fee correctly; it does not present shipping fee as merchandise COD.
The browser generates one request key per action and retains it when retrying.

GET `/internal/staff/{user_id}` returns the bare object
`{user_id,active,roles,full_name}`. It requires `X-API-Key` equal to
`INTERNAL_STAFF_API_KEY`; a blank key disables the route with 503. Wrong/missing
credentials return 401. Configure Warehouse `ADMIN_BASE_URL` and `ADMIN_API_KEY`
to this Admin service and key. This endpoint exposes no email/password.
The existing Customer GPS bridge, its distinct key and Kafka flow remain intact.

## Cross-service concurrency limit

The reference read is a point-in-time HTTP check, not a distributed transaction.
Admin uses one reference snapshot for both open-work and history decisions.
Warehouse checks staff identity when assigning, but another assignment may race
with staff deactivation/deletion after either check. Local SQL transactions do not
make these owner calls atomic. During staff retirement, operational procedure must
pause/reassign work and prevent new assignment commands for that staff ID until
the mutation completes. Eliminating this race requires an agreed Warehouse-owned
assignment fence/deactivation protocol; the current frozen contracts do not expose
one. Historical accounts are preserved when the snapshot reports history.

## Backup, preflight and guarded retirement

Do not start this version against a non-reviewed existing database. Stop all old
Admin writers, take a full `pg_dump --format=custom` backup of `shipment_admin`,
and verify that it can be restored to a separate database. Keep the old binary,
environment and backup together for rollback. Never point Admin at Customer/DC Post.

Inventory all legacy tables with read-only queries before startup. Export and
reconcile any local-only operational rows with the owning service through approved
owner APIs; no code copies Customer data or modifies the Customer schema. Record
which owner tracking codes correspond to old local IDs. Before accepting legacy identity renames, startup also blocks unknown roles or
accounts without Admin/Shipper membership. Customer accounts, archived unclassified
legacy accounts or ambiguous IDs require explicit operator export/reconciliation;
no identity rows are automatically deleted. This classification gate runs only
when legacy identity tables exist, so retained roleless staff tombstones in the
new schema do not prevent subsequent startup.

Startup runs migration in a PostgreSQL transaction. It locks each existing legacy
operational table, counts its rows and refuses retirement if **any business table
is nonempty**. Seeded `order_statuses`/`shipment_statuses` dictionaries are exempt.
The blocked error identifies the table and count; do not delete rows just to make
startup pass. Nonempty catalogs, shops and warehouse links also block, even if
there are no orders. No online owner reconciliation is attempted automatically.

Only after a successful preflight are these legacy tables dropped, without CASCADE:
`inventory_transactions`, `shipment_tracking_events`, `shipment_items`,
`inventories`, `order_status_history`, `refunds`, `payments`, `order_items`,
`shipments`, `orders`, `warehouse_staff`, `products`, `warehouses`, `shops`,
`order_statuses`, `shipment_statuses`. Unexpected dependencies cause rollback.
Then legacy staff tables are renamed in place and only the five owned tables are
migrated. If both old and new identity table names exist, migration refuses to
merge them. Any failure rolls back DDL and preserves the prior schema.

For rollback after a successful upgrade, stop Admin, restore the verified backup
into a separate database, point the old binary at that restored database, and
validate staff IDs/profile/GPS before resuming. Do not run the old binary against
new schema names or attempt a blind reverse migration. Reconcile any new owner
commands performed after cutover before rolling back application behavior.

## Verification limits

Unit/HTTP contract tests cover namespace conflicts, nonempty-table refusal,
metadata/count errors, authenticated canonical reads/commands, owner failures,
malformed reference payloads, staff identity privacy and GPS behavior.
Opt-in integration tests use ADMIN_MIGRATION_TEST_DSN pointing to a disposable
ownership_migration_test database. They create and clean unique isolated schemas,
verify real PostgreSQL renames preserving staff/profile/GPS IDs, the five-table
owner result, roleless tombstone restart, history/nonstaff refusal and DDL rollback
when an unexpected dependent view blocks retirement. These passed on isolated
PostgreSQL 16 fixtures. Rehearse again with a restored deployment backup before
cutover; no live application database migration is part of this change.
