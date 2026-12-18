package tracking

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

// A PostgreSQL protocol substitute: INSERT ... RETURNING yields no row when
// ON CONFLICT's newer-timestamp predicate rejects the incoming sample.
type winnerDatabase struct {
	winner  LocationEvent
	sharing bool
	queries []string
	bounded bool
}
type winnerConnector struct{ state *winnerDatabase }

func (c winnerConnector) Connect(context.Context) (driver.Conn, error) {
	return &winnerConnection{state: c.state}, nil
}
func (c winnerConnector) Driver() driver.Driver { return winnerDriver{} }

type winnerDriver struct{}

func (winnerDriver) Open(string) (driver.Conn, error) { return nil, errors.New("use connector") }

type winnerConnection struct{ state *winnerDatabase }

func (*winnerConnection) Prepare(string) (driver.Stmt, error) {
	return nil, errors.New("unexpected prepare")
}
func (*winnerConnection) Close() error              { return nil }
func (*winnerConnection) Begin() (driver.Tx, error) { return nil, errors.New("unexpected transaction") }
func (c *winnerConnection) QueryContext(ctx context.Context, query string, args []driver.NamedValue) (driver.Rows, error) {
	c.state.queries = append(c.state.queries, query)
	_, bounded := ctx.Deadline()
	c.state.bounded = c.state.bounded && bounded
	if strings.HasPrefix(query, "INSERT") {
		return &winnerRows{columns: []string{"location_id"}}, nil
	}
	if strings.HasPrefix(query, "SELECT") && len(args) > 0 && args[0].Value == int64(c.state.winner.UserID) {
		e := c.state.winner
		return &winnerRows{columns: []string{"location_id", "user_id", "latitude", "longitude", "accuracy_m", "speed_mps", "heading_deg", "recorded_at", "received_at", "is_sharing"}, values: [][]driver.Value{{int64(1), int64(e.UserID), e.Latitude, e.Longitude, nil, nil, nil, e.RecordedAt, e.ReceivedAt, c.state.sharing}}}, nil
	}
	return nil, errors.New("unexpected GPS persistence query: " + query)
}

type winnerRows struct {
	columns []string
	values  [][]driver.Value
	index   int
}

func (r *winnerRows) Columns() []string { return r.columns }
func (*winnerRows) Close() error        { return nil }
func (r *winnerRows) Next(target []driver.Value) error {
	if r.index >= len(r.values) {
		return io.EOF
	}
	copy(target, r.values[r.index])
	r.index++
	return nil
}

func TestDatabaseNoopUpsertReadsCanonicalWinnerWithSameDeadline(t *testing.T) {
	stamp, err := time.Parse(time.RFC3339Nano, "2026-12-06T10:00:00.123456Z")
	if err != nil {
		t.Fatal(err)
	}
	state := &winnerDatabase{winner: gps(stamp), sharing: true, bounded: true}
	connection := sql.OpenDB(winnerConnector{state: state})
	defer connection.Close()
	db, err := gorm.Open(postgres.New(postgres.Config{Conn: connection}), &gorm.Config{DisableAutomaticPing: true, SkipDefaultTransaction: true})
	if err != nil {
		t.Fatal(err)
	}
	incoming := gps(stamp)
	incoming.Latitude = 11
	ctx, cancel := context.WithTimeout(context.Background(), time.Second)
	defer cancel()
	stored, err := (databaseStore{db: db}).Save(ctx, incoming)
	if err != nil {
		t.Fatal(err)
	}
	if len(state.queries) != 2 || !strings.HasPrefix(state.queries[0], "INSERT") || !strings.HasPrefix(state.queries[1], "SELECT") || !state.bounded {
		t.Fatalf("queries=%v bounded=%v", state.queries, state.bounded)
	}
	if stored.Latitude != 10 || stored.Longitude != state.winner.Longitude || !stored.RecordedAt.Equal(stamp) || !stored.ReceivedAt.Equal(state.winner.ReceivedAt) {
		t.Fatalf("no-op returned incoming loser: %+v", stored)
	}
	state.sharing = false
	if stored, err = (databaseStore{db: db}).Save(ctx, incoming); err != nil || stored.UserID != 0 {
		t.Fatalf("no-op exposed the stopped location: %+v, %v", stored, err)
	}
}
