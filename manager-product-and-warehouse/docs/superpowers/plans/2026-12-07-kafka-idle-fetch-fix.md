# Kafka GPS idle fetch fix

Root cause verified: Kafka container is healthy, group joined successfully, and
`shipper-gps:0:0` indicates no GPS messages. Consumer wraps FetchMessage in the
same five-second attempt deadline used for writes. Idle long polling therefore
logs false connection failures and applies exponential backoff, despite the
minimum GPS publish interval being fifteen seconds.

Scope: existing authorized Kafka/GPS bugfix only. No schema/data/config changes,
no new feature. Preserve dirty in-place work and avoid starting server/AutoMigrate.
Ruling: wait for messages using the application lifetime context; preserve bounded
write/DB/commit attempts, real-error backoff and prompt shutdown. A longer arbitrary
fetch timeout would still misclassify normal idle time as a failure.

- [x] RED: tests for idle wait without attempt deadline, real errors retried,
  graceful cancellation without Kafka failure logging.
- [x] GREEN: allow zero attempt timeout only for fetch policy; preserve default
  five-second policy for processMessage writes, DB and commit; stop logging normal
  parent cancellation as broker failure.
- [x] Verify fresh full Admin Go suite; independent review; document long polling
  and exact verification limits. No DB/Kafka writes or backend restart.

Evidence: RED reproduced idle wait becoming 20 deadline failures and ordinary
shutdown generating a Kafka failure log. After the minimal fix, fresh Admin
`go test ./... -count=1` passes all packages including these regressions. Focused
independent read-only review found no concrete regressions. Kafka read-only check
confirmed healthy container, group registration and empty topic offset 0. Tests
use controlled doubles; no GPS writes/live fault/load tests, DB migrations or
automatic restart of the user's running backend were performed. User must restart
`go run ./cmd/server` to load this fix.
