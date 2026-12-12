package tracking

import (
	"bytes"
	"context"
	"errors"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgconn"
	"github.com/segmentio/kafka-go"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type testSocket struct {
	writes  chan LocationEvent
	stopped chan map[string]any
	ready   chan struct{}
	onReady func()
	blocked chan struct{}
	closed  chan struct{}
	once    sync.Once
}

func socketForTest() *testSocket {
	return &testSocket{writes: make(chan LocationEvent, 20), stopped: make(chan map[string]any, 1), ready: make(chan struct{}, 1), closed: make(chan struct{})}
}
func (s *testSocket) WriteJSON(v any) error {
	if s.blocked != nil {
		select {
		case <-s.blocked:
		case <-s.closed:
			return errors.New("closed")
		}
	}
	switch message := v.(type) {
	case LocationEvent:
		s.writes <- message
	case map[string]any:
		s.stopped <- message
	case map[string]string:
		if message["event"] != "tracking.ready" {
			return errors.New("unexpected socket control message")
		}
		if s.onReady != nil {
			s.onReady()
		}
		s.ready <- struct{}{}
	default:
		return errors.New("unexpected socket value")
	}
	return nil
}
func (s *testSocket) SetWriteDeadline(time.Time) error { return nil }
func (s *testSocket) Close() error                     { s.once.Do(func() { close(s.closed) }); return nil }

func gps(at time.Time) LocationEvent {
	return LocationEvent{UserID: 7, Latitude: 10, Longitude: 106, RecordedAt: at, ReceivedAt: at}
}
func TestSlowSocketCannotBlockBroadcastOrHealthySocket(t *testing.T) {
	h := NewHub()
	defer h.Close()
	slow := socketForTest()
	slow.blocked = make(chan struct{})
	h.add(slow, 1, nil, hubOptions{queueSize: 2, checkInterval: time.Hour, ttl: time.Hour})
	healthy := socketForTest()
	h.add(healthy, 2, nil, hubOptions{queueSize: 20, checkInterval: time.Hour, ttl: time.Hour})
	done := make(chan struct{})
	go func() {
		for i := 0; i < 10; i++ {
			h.Broadcast(gps(time.Now().Add(time.Duration(i) * time.Second)))
		}
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("slow socket blocked broadcast")
	}
	select {
	case <-slow.closed:
	case <-time.After(time.Second):
		t.Fatal("full client queue was not disconnected")
	}
	select {
	case <-healthy.writes:
	case <-time.After(time.Second):
		t.Fatal("healthy socket did not receive location")
	}
}

func TestConnectedAdminRevokedAndExpired(t *testing.T) {
	for _, mode := range []string{"revoked", "expired"} {
		t.Run(mode, func(t *testing.T) {
			h := NewHub()
			defer h.Close()
			s := socketForTest()
			calls := make(chan uint, 1)
			check := func(ctx context.Context, id uint) bool {
				if _, ok := ctx.Deadline(); !ok {
					t.Error("authorization check has no deadline")
				}
				calls <- id
				return false
			}
			opts := hubOptions{queueSize: 2, checkInterval: 5 * time.Millisecond, ttl: time.Hour}
			if mode == "expired" {
				check = nil
				opts.ttl = 5 * time.Millisecond
			}
			h.add(s, 42, check, opts)
			select {
			case <-s.closed:
			case <-time.After(time.Second):
				t.Fatal("socket remains authorized after revocation/expiry")
			}
			if mode == "revoked" {
				if id := <-calls; id != 42 {
					t.Fatalf("rechecked user %d", id)
				}
			}
		})
	}
}

func TestHubRejectsOutOfOrderEvent(t *testing.T) {
	h := NewHub()
	defer h.Close()
	s := socketForTest()
	h.add(s, 1, nil, hubOptions{queueSize: 10, checkInterval: time.Hour, ttl: time.Hour})
	now := time.Now()
	h.Broadcast(gps(now))
	h.Broadcast(gps(now.Add(-time.Minute)))
	h.Broadcast(gps(now))
	select {
	case <-s.writes:
	case <-time.After(time.Second):
		t.Fatal("missing new event")
	}
	select {
	case event := <-s.writes:
		t.Fatalf("received stale/duplicate event: %v", event.RecordedAt)
	case <-time.After(30 * time.Millisecond):
	}
}

func TestHubStopRemovesLatestAndRejectsDelayedEvents(t *testing.T) {
	h := NewHub()
	defer h.Close()
	socket := socketForTest()
	h.add(socket, 1, nil, hubOptions{queueSize: 10, checkInterval: time.Hour, ttl: time.Hour})
	beforeStop := gps(time.Now().Add(-time.Minute))
	h.Broadcast(beforeStop)
	stopper, ok := any(h).(interface{ BroadcastStopped(uint) })
	if !ok {
		t.Fatal("hub cannot broadcast a sharing stop")
	}
	stopper.BroadcastStopped(7)
	select {
	case event := <-socket.stopped:
		if event["event"] != "shipper.location.stopped" || event["shipper_user_id"] != uint(7) {
			t.Fatalf("unexpected stop message: %v", event)
		}
	case <-time.After(time.Second):
		t.Fatal("client did not receive the stop event")
	}
	h.mu.Lock()
	_, present := h.latest[7]
	h.mu.Unlock()
	if present {
		t.Fatal("hub retained the stopped location")
	}
	h.Broadcast(gps(beforeStop.ReceivedAt.Add(time.Second)))
	afterStop := gps(time.Now().Add(time.Second))
	h.Broadcast(afterStop)
	<-socket.writes
	select {
	case event := <-socket.writes:
		if !event.ReceivedAt.Equal(afterStop.ReceivedAt) {
			t.Fatalf("delayed event restored a stopped location: %+v", event)
		}
	case <-time.After(time.Second):
		t.Fatal("fresh update did not resume sharing")
	}
}

func TestDelayedStopDoesNotRemoveAResumedLocation(t *testing.T) {
	h := NewHub()
	defer h.Close()
	socket := socketForTest()
	h.add(socket, 1, nil, hubOptions{queueSize: 10, checkInterval: time.Hour, ttl: time.Hour})
	stoppedAt := time.Now().Add(-time.Second)
	resumed := gps(stoppedAt.Add(time.Millisecond))
	h.Broadcast(resumed)
	stopper, ok := any(h).(interface{ BroadcastStoppedAt(uint, time.Time) })
	if !ok {
		t.Fatal("stop events need their persisted timestamp to preserve a newer location")
	}
	stopper.BroadcastStoppedAt(resumed.UserID, stoppedAt)
	h.mu.Lock()
	_, present := h.latest[resumed.UserID]
	h.mu.Unlock()
	if !present {
		t.Fatal("older stop removed a resumed location")
	}
}

func TestReadyAcknowledgementRegistersBeforeReconnectSnapshot(t *testing.T) {
	h := NewHub()
	defer h.Close()
	s := socketForTest()
	event := gps(time.Now())
	// The browser begins its snapshot request after reading ready. A final GPS
	// event while that HTTP request is in flight must already reach this socket.
	s.onReady = func() { h.Broadcast(event) }
	h.add(s, 7, nil, defaultHubOptions)
	select {
	case <-s.ready:
	case <-time.After(100 * time.Millisecond):
		t.Fatal("socket never acknowledged registration; onopen snapshot can race subscription")
	}
	select {
	case got := <-s.writes:
		if !got.RecordedAt.Equal(event.RecordedAt) {
			t.Fatal(got)
		}
	case <-time.After(time.Second):
		t.Fatal("GPS emitted after ready was lost before registration")
	}
}

type memoryStore struct {
	attempts int
	failures int
	err      error
	event    LocationEvent
	deadline bool
}

func (s *memoryStore) Save(ctx context.Context, event LocationEvent) (LocationEvent, error) {
	s.attempts++
	_, s.deadline = ctx.Deadline()
	if s.attempts <= s.failures {
		return LocationEvent{}, s.err
	}
	if event.RecordedAt.After(s.event.RecordedAt) {
		s.event = event
	}
	return s.event, nil
}

type messageSink struct {
	messages  []kafka.Message
	committed int
	rejected  int
	published int
	failDLQ   bool
	deadline  bool
	store     *memoryStore
}

func (s *messageSink) CommitMessages(ctx context.Context, _ ...kafka.Message) error {
	_, s.deadline = ctx.Deadline()
	if s.store != nil && s.store.event.UserID == 0 && s.rejected == 0 {
		return errors.New("commit before persistence")
	}
	s.committed++
	return nil
}
func (s *messageSink) WriteMessages(ctx context.Context, messages ...kafka.Message) error {
	if s.failDLQ {
		return errors.New("broker unavailable")
	}
	s.rejected++
	s.messages = append(s.messages, messages...)
	return nil
}
func (s *messageSink) Broadcast(LocationEvent) { s.published++ }
func quickPolicy() retryPolicy {
	return retryPolicy{attemptTimeout: 20 * time.Millisecond, initialDelay: time.Millisecond, maxDelay: 2 * time.Millisecond}
}
func validMessage() kafka.Message {
	return kafka.Message{Value: []byte(`{"shipper_user_id":7,"latitude":10,"longitude":106,"recorded_at":"2026-12-06T10:00:00Z","received_at":"2026-12-06T10:00:01Z"}`)}
}

func TestConsumerRecoversDatabaseBeforeCommit(t *testing.T) {
	store := &memoryStore{failures: 2, err: errors.New("connection unavailable")}
	sink := &messageSink{store: store}
	err := processMessage(context.Background(), validMessage(), store, sink, sink, sink, quickPolicy())
	if err != nil || store.attempts != 3 || sink.committed != 1 || sink.published != 1 || !store.deadline || !sink.deadline {
		t.Fatalf("err=%v attempts=%d committed=%d published=%d deadlines=%v/%v", err, store.attempts, sink.committed, sink.published, store.deadline, sink.deadline)
	}
}
func TestConsumerCancelsOutageWithoutLosingEvent(t *testing.T) {
	store := &memoryStore{failures: 10000, err: errors.New("offline")}
	sink := &messageSink{store: store}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Millisecond)
	defer cancel()
	err := processMessage(ctx, validMessage(), store, sink, sink, sink, quickPolicy())
	if !errors.Is(err, context.DeadlineExceeded) || sink.committed != 0 || sink.published != 0 || store.attempts > 20 {
		t.Fatalf("err=%v committed=%d attempts=%d", err, sink.committed, store.attempts)
	}
}
func TestPoisonIsDurableBeforeCommit(t *testing.T) {
	for _, test := range []struct {
		name  string
		msg   kafka.Message
		dbErr error
	}{
		{"malformed", kafka.Message{Value: []byte(`{`)}, nil},
		{"invalid", kafka.Message{Value: []byte(`{"shipper_user_id":0}`)}, nil},
		{"permanent", validMessage(), &pgconn.PgError{Code: "22003", Message: "out of range"}},
	} {
		t.Run(test.name, func(t *testing.T) {
			store := &memoryStore{failures: 10000, err: test.dbErr}
			sink := &messageSink{store: store}
			err := processMessage(context.Background(), test.msg, store, sink, sink, sink, quickPolicy())
			if err != nil || sink.rejected != 1 || sink.committed != 1 || sink.published != 0 {
				t.Fatalf("err=%v rejected=%d committed=%d published=%d", err, sink.rejected, sink.committed, sink.published)
			}
		})
	}
}
func TestPoisonBrokerOutageDoesNotCommit(t *testing.T) {
	store := &memoryStore{}
	sink := &messageSink{store: store, failDLQ: true}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	err := processMessage(ctx, kafka.Message{Value: []byte(`bad`)}, store, sink, sink, sink, quickPolicy())
	if !errors.Is(err, context.DeadlineExceeded) || sink.committed != 0 {
		t.Fatalf("err=%v committed=%d", err, sink.committed)
	}
}

func TestNearLimitPoisonRetainsRawBytesWithoutBase64Growth(t *testing.T) {
	message := kafka.Message{Topic: "gps", Partition: 3, Offset: 12345, Key: []byte("7"), Value: bytes.Repeat([]byte("x"), 800*1024)}
	sink := &messageSink{}
	if err := processMessage(context.Background(), message, &memoryStore{}, sink, sink, sink, quickPolicy()); err != nil {
		t.Fatal(err)
	}
	if len(sink.messages) != 1 || sink.committed != 1 {
		t.Fatalf("messages=%d committed=%d", len(sink.messages), sink.committed)
	}
	rejected := sink.messages[0]
	if !bytes.Equal(rejected.Value, message.Value) || !bytes.Equal(rejected.Key, message.Key) {
		t.Fatalf("DLQ must preserve bytes; input=%d output=%d", len(message.Value), len(rejected.Value))
	}
	headers := map[string]string{}
	overhead := 0
	for _, header := range rejected.Headers {
		headers[header.Key] = string(header.Value)
		overhead += len(header.Key) + len(header.Value)
	}
	if headers["gps-source-topic"] != "gps" || headers["gps-source-partition"] != "3" || headers["gps-source-offset"] != "12345" || headers["gps-error"] == "" {
		t.Fatalf("missing DLQ provenance: %v", headers)
	}
	if overhead > 1024 {
		t.Fatalf("unbounded metadata: %d bytes", overhead)
	}
}

func TestConsumerNormalizesPostgresPrecisionBeforePersistenceAndFanout(t *testing.T) {
	store := &memoryStore{}
	sink := &messageSink{store: store}
	hub := NewHub()
	defer hub.Close()
	s := socketForTest()
	hub.add(s, 7, nil, hubOptions{queueSize: 10, checkInterval: time.Hour, ttl: time.Hour})
	first := validMessage()
	first.Value = []byte(`{"shipper_user_id":7,"latitude":10,"longitude":106,"recorded_at":"2026-12-06T10:00:00.123456100Z"}`)
	second := validMessage()
	second.Value = []byte(`{"shipper_user_id":7,"latitude":11,"longitude":106,"recorded_at":"2026-12-06T10:00:00.123456900Z"}`)
	for _, message := range []kafka.Message{first, second} {
		if err := processMessage(context.Background(), message, store, sink, sink, hub, quickPolicy()); err != nil {
			t.Fatal(err)
		}
	}
	if store.event.Latitude != 10 || store.event.RecordedAt.Nanosecond() != 123456000 {
		t.Fatalf("DB/UI precision differs: %+v", store.event)
	}
	select {
	case event := <-s.writes:
		if event.Latitude != 10 || event.RecordedAt.Nanosecond() != 123456000 {
			t.Fatalf("fanout differs from persisted snapshot: %+v", event)
		}
	case <-time.After(time.Second):
		t.Fatal("missing GPS")
	}
	select {
	case event := <-s.writes:
		t.Fatalf("same PostgreSQL timestamp replaced first value: %+v", event)
	case <-time.After(20 * time.Millisecond):
	}
}

func TestRestartedConsumerBroadcastsPersistedWinnerOnEqualTimestamp(t *testing.T) {
	stamp, err := time.Parse(time.RFC3339Nano, "2026-12-06T10:00:00.123456Z")
	if err != nil {
		t.Fatal(err)
	}
	// The first event was saved/committed before a crash, with no surviving hub.
	store := &memoryStore{event: gps(stamp)}
	sink := &messageSink{store: store}
	hub := NewHub()
	defer hub.Close()
	socket := socketForTest()
	hub.add(socket, 7, nil, hubOptions{queueSize: 10, checkInterval: time.Hour, ttl: time.Hour})
	message := validMessage()
	message.Value = []byte(`{"shipper_user_id":7,"latitude":11,"longitude":106,"recorded_at":"2026-12-06T10:00:00.123456900Z"}`)
	if err := processMessage(context.Background(), message, store, sink, sink, hub, quickPolicy()); err != nil {
		t.Fatal(err)
	}
	select {
	case event := <-socket.writes:
		if event.Latitude != store.event.Latitude || !event.RecordedAt.Equal(store.event.RecordedAt) {
			t.Fatalf("fresh hub disagrees with stored snapshot: live=%+v stored=%+v", event, store.event)
		}
	case <-time.After(time.Second):
		t.Fatal("unchanged row must still fan out to this instance")
	}
	if sink.committed != 1 {
		t.Fatalf("committed=%d", sink.committed)
	}
}

func TestLocationUpsertGuardsDatabaseOrdering(t *testing.T) {
	db, err := gorm.Open(postgres.Open("host=invalid user=test dbname=test sslmode=disable"), &gorm.Config{DryRun: true, DisableAutomaticPing: true, SkipDefaultTransaction: true})
	if err != nil {
		t.Fatal(err)
	}
	var statement string
	db.Callback().Create().After("gorm:create").Register("capture_sql", func(tx *gorm.DB) { statement = tx.Statement.SQL.String() })
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	if _, err := (databaseStore{db: db}).Save(ctx, gps(time.Now())); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(statement, `ON CONFLICT ("user_id") DO UPDATE SET`) || !strings.Contains(statement, `shipper_locations.stopped_at IS NULL AND EXCLUDED.recorded_at > shipper_locations.recorded_at`) {
		t.Fatalf("upsert can overwrite newer GPS data: %s", statement)
	}
	for _, part := range []string{`"is_sharing"="excluded"."is_sharing"`, `"stopped_at"="excluded"."stopped_at"`, `OR EXCLUDED.received_at > shipper_locations.stopped_at`} {
		if !strings.Contains(statement, part) {
			t.Fatalf("upsert does not protect and resume sharing (%s): %s", part, statement)
		}
	}
}

func TestConsumerGroupIsStableAndInstanceSpecific(t *testing.T) {
	t.Setenv("KAFKA_GROUP_ID", "gps")
	t.Setenv("KAFKA_INSTANCE_ID", "")
	if ConsumerGroup() != "gps-local-single" {
		t.Fatal(ConsumerGroup())
	}
	t.Setenv("KAFKA_INSTANCE_ID", "backend-2")
	if ConsumerGroup() != "gps-backend-2" {
		t.Fatal(ConsumerGroup())
	}
}
