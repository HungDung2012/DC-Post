package database

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"strings"
	"testing"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

type ownershipConnection struct {
	warehouse bool
	probeErr  error
	probes    int
	deadline  bool
}

func (s *ownershipConnection) Connect(context.Context) (driver.Conn, error) {
	return &ownershipSQLConn{s}, nil
}
func (s *ownershipConnection) Driver() driver.Driver { return ownershipSQLDriver{s} }

type ownershipSQLDriver struct{ state *ownershipConnection }

func (d ownershipSQLDriver) Open(string) (driver.Conn, error) { return &ownershipSQLConn{d.state}, nil }

type ownershipSQLConn struct{ state *ownershipConnection }

func (*ownershipSQLConn) Prepare(string) (driver.Stmt, error) {
	return nil, errors.New("unexpected database mutation/query")
}
func (*ownershipSQLConn) Close() error               { return nil }
func (*ownershipSQLConn) Begin() (driver.Tx, error)  { return nil, errors.New("unexpected transaction") }
func (*ownershipSQLConn) Ping(context.Context) error { return nil }
func (c *ownershipSQLConn) QueryContext(ctx context.Context, query string, _ []driver.NamedValue) (driver.Rows, error) {
	if !strings.Contains(query, "information_schema.columns") {
		return nil, errors.New("unexpected non-metadata query")
	}
	c.state.probes++
	_, c.state.deadline = ctx.Deadline()
	if c.state.probeErr != nil {
		return nil, c.state.probeErr
	}
	return &ownershipRows{warehouse: c.state.warehouse}, nil
}

type ownershipRows struct{ warehouse, read bool }

func (*ownershipRows) Columns() []string { return []string{"warehouse"} }
func (*ownershipRows) Close() error      { return nil }
func (r *ownershipRows) Next(values []driver.Value) error {
	if r.read {
		return io.EOF
	}
	r.read = true
	values[0] = r.warehouse
	return nil
}

func TestConnectChecksActualSchemaBeforeExposingDatabase(t *testing.T) {
	prior := DB
	t.Cleanup(func() { DB = prior })
	t.Setenv("DB_SCHEMA_MODE", "standalone")
	t.Setenv("DB_NAME", "warehouse_copy")
	t.Setenv("AUTO_MIGRATE", "false")
	t.Setenv("SKIP_SEED", "true")
	for _, test := range []struct {
		name      string
		warehouse bool
		probeErr  error
		allow     bool
	}{
		{name: "renamed warehouse", warehouse: true},
		{name: "metadata failure", probeErr: errors.New("metadata unavailable")},
		{name: "standalone", allow: true},
	} {
		t.Run(test.name, func(t *testing.T) {
			DB = nil
			state := &ownershipConnection{warehouse: test.warehouse, probeErr: test.probeErr}
			pool := sql.OpenDB(state)
			t.Cleanup(func() { _ = pool.Close() })
			candidate, err := gorm.Open(postgres.New(postgres.Config{Conn: pool}), &gorm.Config{DisableAutomaticPing: true})
			if err != nil {
				t.Fatal(err)
			}
			err = connectPostgres(func(string) (*gorm.DB, error) { return candidate, nil })
			if state.probes != 1 || !state.deadline {
				t.Errorf("ownership metadata not checked with deadline: %+v", state)
			}
			if test.allow {
				if err != nil || DB != candidate {
					t.Fatalf("standalone rejected: %v", err)
				}
			} else {
				if err == nil || DB != nil {
					t.Errorf("unsafe database exposed: err=%v DB=%p", err, DB)
				}
				if err := pool.Ping(); err == nil {
					t.Error("rejected pool was not closed")
				}
			}
		})
	}
}

func TestConnectValidatesAdminEmailBeforeOpeningPostgres(t *testing.T) {
	t.Setenv("DB_SCHEMA_MODE", "standalone")
	t.Setenv("DB_NAME", "shipment_admin")
	t.Setenv("DB_PORT", "5432")
	openErr := errors.New("postgres open reached")
	for _, tc := range []struct {
		email string
		valid bool
	}{
		{email: "fixture@example.test"},
		{email: " Fixture@GMAIL.COM ", valid: true},
	} {
		t.Run(tc.email, func(t *testing.T) {
			t.Setenv("ADMIN_EMAIL", tc.email)
			opened := false
			err := connectPostgres(func(string) (*gorm.DB, error) {
				opened = true
				return nil, openErr
			})
			if tc.valid {
				if !opened || !errors.Is(err, openErr) {
					t.Fatalf("valid email must reach PostgreSQL open, got %v", err)
				}
			} else if opened || err == nil || !strings.Contains(err.Error(), "ADMIN_EMAIL") {
				t.Fatalf("invalid email must fail before PostgreSQL open, opened=%t err=%v", opened, err)
			}
		})
	}
}

func TestConfiguredAdminDefaultsAllowAdminGmailAnd12345678(t *testing.T) {
	t.Setenv("ADMIN_EMAIL", "")
	email, err := configuredAdminEmail()
	if err != nil || email != "admin@gmail.com" {
		t.Fatalf("default ADMIN_EMAIL must be admin@gmail.com, got %q err=%v", email, err)
	}

	t.Setenv("ADMIN_PASSWORD", "")
	password, err := configuredAdminPassword()
	if err != nil || password != "12345678" {
		t.Fatalf("default ADMIN_PASSWORD must be 12345678, got %q err=%v", password, err)
	}

	t.Setenv("ADMIN_PASSWORD", "1234567")
	if _, err := configuredAdminPassword(); err == nil {
		t.Fatalf("expected 7-byte ADMIN_PASSWORD to fail")
	}

	t.Setenv("ADMIN_PASSWORD", "12345678")
	if got, err := configuredAdminPassword(); err != nil || got != "12345678" {
		t.Fatalf("expected 8-byte ADMIN_PASSWORD to pass, got %q err=%v", got, err)
	}

	t.Setenv("ADMIN_PASSWORD", strings.Repeat("a", 73))
	if _, err := configuredAdminPassword(); err == nil {
		t.Fatalf("expected 73-byte ADMIN_PASSWORD to fail")
	}
}
