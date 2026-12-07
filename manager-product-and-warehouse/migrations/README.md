# Lookup index migration

`000005_lookup_indexes` adds indexes used by order detail/status/payment/refund
and shipment item lookups. The existing unique constraint on
`(operation_type, tracking_code, idempotency_key)` remains in place; its identical
non-unique index is removed. A separate `(operation_type, idempotency_key)` index
supports submission replay lookups that do not include a tracking code. The down
migration removes only the added indexes and restores the duplicate index.

These are ordinary transactional index builds. Schedule them for an appropriate
maintenance period because large tables can hold writes while an index builds.
Do not edit historical migrations or run this against a user's database without
authorization. No migration was executed as part of the audit remediation.

Unit tests verify the forward/rollback index definitions and the absence of new
referential/check constraints. They do not establish PostgreSQL execution plans
or throughput. Before making performance claims, apply in an authorized test
database with representative data and compare `EXPLAIN (ANALYZE, BUFFERS)` for
the repository queries, including submission replay by operation/key. Small
datasets can legitimately choose sequential scans.
