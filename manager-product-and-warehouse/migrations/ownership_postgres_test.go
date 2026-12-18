package migrations

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
)

// OWNERSHIP_TEST_DSN must name a disposable database. Each case also uses an
// isolated schema; application tables outside that schema are never modified.
func ownershipDB(t *testing.T) (*pgx.Conn, context.Context) {
	t.Helper()
	dsn := os.Getenv("OWNERSHIP_TEST_DSN")
	if dsn == "" {
		t.Skip("set OWNERSHIP_TEST_DSN to a disposable PostgreSQL database")
	}
	ctx := context.Background()
	conn, err := pgx.Connect(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	schema := pgx.Identifier{fmt.Sprintf("ownership_test_%d", time.Now().UnixNano())}.Sanitize()
	if _, err = conn.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		_, _ = conn.Exec(ctx, "ROLLBACK")
		_, _ = conn.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
		_ = conn.Close(ctx)
	})
	if _, err = conn.Exec(ctx, "SET search_path TO "+schema); err != nil {
		t.Fatal(err)
	}
	files, err := filepath.Glob("*.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		if file >= "000006_" {
			continue
		}
		data, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = conn.Exec(ctx, string(data)); err != nil {
			t.Fatalf("%s: %v", file, err)
		}
	}
	return conn, ctx
}

func applyOwnership(conn *pgx.Conn, ctx context.Context) error {
	data, err := os.ReadFile("000006_single_domain_ownership.up.sql")
	if err != nil {
		return err
	}
	_, err = conn.Exec(ctx, string(data))
	return err
}

func TestPostgresOwnershipRequiresCanonicalReconciliation(t *testing.T) {
	conn, ctx := ownershipDB(t)
	_, err := conn.Exec(ctx, `INSERT INTO shipments(shipment_id,tracking_code,status_id,source_type,created_at) VALUES (7,'DC-7',1,'CUSTOMER_PARCEL','2020-01-01');
 INSERT INTO customer_parcel_details(shipment_id,sender_name,sender_phone,sender_address,recipient_name,recipient_phone,recipient_address) VALUES (7,'Sender','1','A','Recipient','2','B');
 INSERT INTO shipment_tracking_events(shipment_id,status_id,scanned_by,scanned_at) VALUES (7,1,1,'2026-12-07T01:02:00Z');
 INSERT INTO shipment_idempotency_records(operation_type,tracking_code,idempotency_key,payload_hash,outcome) VALUES ('SUBMIT','DC-7','request-1','hash','CONFIRMED');`)
	if err != nil {
		t.Fatal(err)
	}
	if err = applyOwnership(conn, ctx); err == nil {
		t.Fatal("retirement discarded unreconciled Customer replicas")
	}
	_, _ = conn.Exec(ctx, "ROLLBACK")
	var rows int
	if err = conn.QueryRow(ctx, "SELECT count(*) FROM customer_parcel_details").Scan(&rows); err != nil || rows != 1 {
		t.Fatalf("blocked migration must preserve data: rows=%d err=%v", rows, err)
	}
	if _, err = conn.Exec(ctx, "SET dcpost.ownership_reconciled = 'true'"); err != nil {
		t.Fatal(err)
	}
	if err = applyOwnership(conn, ctx); err != nil {
		t.Fatal(err)
	}
	var tracking string
	var accepted time.Time
	if err = conn.QueryRow(ctx, "SELECT tracking_code,accepted_at FROM shipment_operations WHERE shipment_id=7").Scan(&tracking, &accepted); err != nil {
		t.Fatal(err)
	}
	if tracking != "DC-7" || accepted.UTC().Format(time.RFC3339) != "2026-12-07T01:02:00Z" {
		t.Fatalf("operational identity/time lost: %s %s", tracking, accepted)
	}
	for _, table := range []string{"shipment_tracking_events", "shipment_idempotency_records"} {
		if err = conn.QueryRow(ctx, "SELECT count(*) FROM "+table).Scan(&rows); err != nil || rows != 1 {
			t.Fatalf("%s history lost: %d %v", table, rows, err)
		}
	}
	files, err := filepath.Glob("*.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, file := range files {
		if file > "000006_single_domain_ownership.up.sql" {
			applyMigrationFile(t, conn, ctx, file)
		}
	}
	assertWarehouseTables(t, conn, ctx, warehouseOwnerTables)
	for _, table := range []string{"shipment_operations", "shipment_tracking_events", "shipment_idempotency_records"} {
		if err = conn.QueryRow(ctx, "SELECT count(*) FROM "+table).Scan(&rows); err != nil || rows != 1 {
			t.Fatalf("%s history lost during SKU retirement: %d %v", table, rows, err)
		}
	}
	var constraints int
	constraintQuery := `SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace
		WHERE n.nspname=current_schema() AND c.contype IN ('f', 'c')`
	if err = conn.QueryRow(ctx, constraintQuery).Scan(&constraints); err != nil || constraints != 0 {
		t.Fatalf("expected no FOREIGN KEY or CHECK constraints: %d %v", constraints, err)
	}
	applyMigrationFile(t, conn, ctx, "000010_drop_sku_products_and_inventory.down.sql")
	previous := append(slices.Clone(warehouseOwnerTables), retiredSKUTables...)
	slices.Sort(previous)
	assertWarehouseTables(t, conn, ctx, previous)
	if err = conn.QueryRow(ctx, constraintQuery).Scan(&constraints); err != nil || constraints != 0 {
		t.Fatalf("SKU rollback added FOREIGN KEY or CHECK constraints: %d %v", constraints, err)
	}
	applyMigrationFile(t, conn, ctx, "000010_drop_sku_products_and_inventory.up.sql")
	assertWarehouseTables(t, conn, ctx, warehouseOwnerTables)
}

func applyMigrationFile(t *testing.T, conn *pgx.Conn, ctx context.Context, file string) {
	t.Helper()
	sql, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := conn.Exec(ctx, string(sql)); err != nil {
		t.Fatalf("migration %s: %v", file, err)
	}
}

func assertWarehouseTables(t *testing.T, conn *pgx.Conn, ctx context.Context, expected []string) {
	t.Helper()
	rows, err := conn.Query(ctx, `SELECT table_name FROM information_schema.tables
		WHERE table_schema=current_schema() AND table_type='BASE TABLE' ORDER BY table_name COLLATE "C"`)
	if err != nil {
		t.Fatal(err)
	}
	tables, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil || !slices.Equal(tables, expected) {
		t.Fatalf("tables=%v want=%v err=%v", tables, expected, err)
	}
}

func TestPostgresOwnershipNeverOverridesLegacySalesBlock(t *testing.T) {
	conn, ctx := ownershipDB(t)
	_, err := conn.Exec(ctx, `INSERT INTO inventory(warehouse_id,product_id,quantity,reserved_quantity) VALUES(1,1,2,1); SET dcpost.ownership_reconciled = 'true';`)
	if err != nil {
		t.Fatal(err)
	}
	if err = applyOwnership(conn, ctx); err == nil {
		t.Fatal("reconciliation flag must not discard reserved stock")
	}
	_, _ = conn.Exec(ctx, "ROLLBACK")
	var reserved int
	if err = conn.QueryRow(ctx, "SELECT reserved_quantity FROM inventory").Scan(&reserved); err != nil || reserved != 1 {
		t.Fatalf("reservation changed: %d %v", reserved, err)
	}
}
