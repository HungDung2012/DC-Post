# GPS delivery and recovery

The default local setup runs one Admin backend, PostgreSQL, and the existing
single Kafka broker. Start Kafka with `docker compose up -d` in `admin-service`;
start the backend/frontend using the README. No additional service is required.
The producer waits for broker acknowledgements before HTTP 202. GPS JSON bodies
are capped at 16 KiB, bounding normal API-produced Kafka records. GPS submission
attempts run at most once per 15 seconds and never overlap in the browser.

## Persistence and failure recovery

- Kafka log data lives in the Compose named volume `kafka-data`. Container
  recreation preserves it. `docker compose down -v` explicitly destroys it.
  This does not migrate any log data from a previously running ephemeral broker.
- Consumers fetch with explicit commits. Each valid event is persisted to
  PostgreSQL before committing its Kafka offset. The upsert replaces the latest
  location only when `recorded_at` is strictly newer. Equal timestamps retain the
  first persisted value. Events are normalized to UTC microsecond precision before
  persistence and fanout, matching pgx/PostgreSQL `timestamptz`; samples within the
  same microsecond keep the first value. Producers should send increasing timestamps.
  If an upsert changes no row, the consumer reads the stored winner before commit
  and broadcasts that canonical position. This also keeps a freshly restarted hub
  consistent with snapshots when a replay collides with an existing timestamp.
- Fetching is a long poll using the application lifetime context. An empty topic
  or a gap longer than five seconds between GPS samples is normal; it does not
  trigger timeout logs/backoff. Shutdown still cancels the wait immediately.
  Database writes, DLQ writes and offset commits have five-second deadlines.
  Transient operation errors retry
  with exponential waits from 250ms to ten seconds, until shutdown cancellation.
  An outage leaves the offset uncommitted, so a later restart can replay the
  accepted event. Set topic retention long enough for the intended outage window;
  Kafka cannot recover events that retention already removed.
- Invalid JSON/GPS and permanent PostgreSQL data/constraint failures go to
  `${KAFKA_TOPIC}.dlq` before the original offset is committed. DLQ entries include
  the original value/key bytes without base64 expansion. Kafka headers
  `gps-source-topic`, `gps-source-partition`, `gps-source-offset` and `gps-error`
  retain provenance; error text is capped at 512 bytes. Reserve at least 1 KiB
  additional DLQ message-limit headroom for these headers. External records exactly
  at the broker limit may still require a larger DLQ topic limit; no chunking is
  provided. The
  writer requests topic auto-creation; if the broker disables it, create the
  DLQ topic before use. A DLQ outage retries without committing the source event.
  Operators must inspect/fix/replay these entries; there is no automatic replay UI.
- SIGINT/SIGTERM cancels consuming, closes WebSocket clients and the HTTP server,
  waits for the consumer, then closes Kafka writers and PostgreSQL connections.
  Normal cancellation is not logged as a Kafka connection failure.

## WebSocket recovery and permissions

Each socket has a queue capped at 64 events and one writer with a four-second
write deadline. A full queue disconnects that client; it cannot stall Kafka
consumption or other clients. A `tracking.ready` socket acknowledgement is queued
after registration, before GPS events. Reconnecting clients start their fresh HTTP
snapshot after this acknowledgement, closing the handshake/subscription race, and
merge it with socket events using normalized `recorded_at`.
An older snapshot or late event cannot move an existing marker backwards.

Sockets retain the authenticated ticket user ID. Active Admin status/role is
rechecked every 15 seconds with a three-second DB deadline. A failed lookup,
revoked role, or disabled user closes the connection; every session also expires
after 15 minutes and must acquire another ticket. Revocation is therefore bounded
by the check interval plus its query deadline, rather than instantaneous.

## Backend instances

`KAFKA_GROUP_ID` defaults to `shipment-gps-tracking` and
`KAFKA_INSTANCE_ID` defaults to `local-single`. The effective consumer group is
`<group>-<instance>`. Keep the ID stable across restarts to retain offsets. A new
group starts at the earliest retained offset to recover the available backlog.

If multiple backend processes run simultaneously, give every process a **distinct,
stable** instance ID. Each receives all GPS events in its own group and broadcasts
to its local sockets, even if another process already persisted the same event.
Never run two live instances with the same ID: Kafka would split their events and
local sockets would miss updates. HTTP ticket issuance and the WebSocket handshake
also require load-balancer session affinity because one-use tickets are held in
process memory. The default local setup has one process and needs no load balancer.
Per-instance groups increase broker reads and DB upsert work; this is a functional
fan-out arrangement, not evidence of tested horizontal capacity.

## Validation and limits

Customer parcel detail now reads this same persisted latest GPS through an
owner-scoped backend bridge. It does not subscribe to the Admin fleet WebSocket.
Assignment, lifecycle filtering, 15-second polling and configuration are described
in [Customer GPS tracking](../../Customer-service/docs/customer-gps-tracking.md)
and [Admin bridge](customer-gps-bridge.md). No GPS history table is introduced.

Run `go test ./...` from `backend`, and `npm test` plus `npm run build` from
`frontend` (Node 22.6+ with `--test-isolation=none` support, or Node 24 recommended).
The tests exercise bounded queues, ordering, auth expiry/revocation, retry
recovery, cancellation, and durable poison handling using controlled test doubles.
No live broker/DB fault tests or load tests were run for this change. The single
broker has no replica redundancy and the named volume is not a backup.
