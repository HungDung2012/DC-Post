package migrations

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

func TestSkuRetirementIsReversibleWithoutForeignKeysOrChecks(t *testing.T) {
	const name = "000010_drop_sku_products_and_inventory"
	up, err := os.ReadFile(name + ".up.sql")
	if err != nil {
		t.Fatal(err)
	}
	down, err := os.ReadFile(name + ".down.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, table := range retiredSKUTables {
		if !strings.Contains(strings.ToLower(string(up)), "drop table if exists "+table+";") ||
			!strings.Contains(strings.ToLower(string(down)), "create table "+table+" (") {
			t.Errorf("missing retirement or rollback for %s", table)
		}
	}
	for _, table := range warehouseOwnerTables {
		if strings.Contains(strings.ToLower(string(up)), "drop table if exists "+table+";") {
			t.Errorf("operational table %s must survive SKU retirement", table)
		}
	}
	for _, forbidden := range []string{"references", "foreign key", "check"} {
		if strings.Contains(strings.ToLower(string(down)), forbidden) {
			t.Errorf("unexpected constraint %s", forbidden)
		}
	}
}

func TestWarehouseTransferMigration(t *testing.T) {
	up, err := os.ReadFile("000009_warehouse_transfer_legs.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	down, err := os.ReadFile("000009_warehouse_transfer_legs.down.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range [][]byte{up, down} {
		if regexp.MustCompile(`(?i)\b(references|check)\b|foreign\s+key`).Match(sql) {
			t.Fatal("warehouse transfer migration adds forbidden constraints")
		}
	}
	for _, column := range []string{"destination_warehouse_id", "next_warehouse_id", "pending_receive_warehouse_id"} {
		if !strings.Contains(string(up), "ADD COLUMN "+column+" INTEGER NULL") ||
			!strings.Contains(string(down), "DROP COLUMN "+column) {
			t.Errorf("missing forward or rollback definition for %s", column)
		}
	}
	for _, statement := range []string{
		"CREATE TABLE shipment_transfer_legs", "leg_id SERIAL PRIMARY KEY", "sequence_no INTEGER NOT NULL",
		"completed_at TIMESTAMPTZ NULL", "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()",
		"idx_transfer_legs_shipment ON shipment_transfer_legs (shipment_id, sequence_no)",
		"idx_operations_pending_receive ON shipment_operations (pending_receive_warehouse_id)",
	} {
		if !strings.Contains(string(up), statement) {
			t.Errorf("missing %s", statement)
		}
	}
	if !strings.Contains(string(down), "DROP TABLE shipment_transfer_legs") {
		t.Error("rollback must remove transfer legs")
	}
}

func TestShipperOffersMigrationIsReversibleWithoutDatabaseConstraints(t *testing.T) {
	up, err := os.ReadFile("000008_shipper_assignment_offers.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	down, err := os.ReadFile("000008_shipper_assignment_offers.down.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range [][]byte{up, down} {
		if regexp.MustCompile(`(?i)\b(references|check)\b|foreign\s+key`).Match(sql) {
			t.Fatal("assignment migration adds forbidden constraints")
		}
	}
	for _, statement := range []string{
		"ADD COLUMN assignment_status VARCHAR(32) NOT NULL DEFAULT 'UNASSIGNED'",
		"ADD COLUMN offered_shipper_id INTEGER NULL",
		"ADD COLUMN offered_at TIMESTAMPTZ NULL",
		"SET assignment_status = 'ACCEPTED' WHERE shipper_id IS NOT NULL",
		"CREATE TABLE shipment_assignment_offers",
		"idx_offers_shipment ON shipment_assignment_offers (shipment_id, status)",
		"idx_offers_shipper ON shipment_assignment_offers (shipper_id, status)",
		"idx_operations_offered_shipper ON shipment_operations (offered_shipper_id)",
	} {
		if !strings.Contains(string(up), statement) {
			t.Errorf("missing %s", statement)
		}
	}
	for _, statement := range []string{"DROP TABLE shipment_assignment_offers", "DROP COLUMN assignment_status", "DROP COLUMN offered_shipper_id", "DROP COLUMN offered_at"} {
		if !strings.Contains(string(down), statement) {
			t.Errorf("rollback missing %s", statement)
		}
	}
}

func TestWarehouseLocationMigrationIsReversibleWithoutDatabaseConstraints(t *testing.T) {
	up, err := os.ReadFile("000007_warehouse_location_and_topology.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	down, err := os.ReadFile("000007_warehouse_location_and_topology.down.sql")
	if err != nil {
		t.Fatal(err)
	}
	for _, sql := range [][]byte{up, down} {
		if regexp.MustCompile(`(?i)\b(references|check)\b|foreign\s+key`).Match(sql) {
			t.Fatal("warehouse migration must not add referential or check constraints")
		}
	}
	for column, definition := range map[string]string{
		"latitude": "DOUBLE PRECISION NULL", "longitude": "DOUBLE PRECISION NULL",
		"address_note": "VARCHAR(500) NOT NULL DEFAULT ''", "warehouse_type": "VARCHAR(32) NOT NULL DEFAULT 'BRANCH'",
		"region_code": "VARCHAR(64) NOT NULL DEFAULT ''", "parent_hub_id": "INTEGER NULL",
	} {
		if !strings.Contains(strings.ToUpper(string(up)), strings.ToUpper("ADD COLUMN "+column+" "+definition)) ||
			!strings.Contains(strings.ToUpper(string(down)), strings.ToUpper("DROP COLUMN "+column)) {
			t.Errorf("missing forward or rollback definition for %s", column)
		}
	}
}

// This checks the additive migration contract; PostgreSQL execution and query
// plans still need an explicitly authorized representative database.
func TestForwardLookupIndexesAndRollback(t *testing.T) {
	read := func(path string) string {
		t.Helper()
		content, err := os.ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		return strings.ToLower(string(content))
	}
	up := read("000005_lookup_indexes.up.sql")
	down := read("000005_lookup_indexes.down.sql")
	for _, text := range []string{up, down} {
		if regexp.MustCompile(`(?i)\b(references|check)\b|foreign\s+key`).MatchString(text) {
			t.Fatal("index migration must not add referential/check constraints")
		}
	}
	for name, target := range map[string]string{
		"idx_order_items_order_id":       "order_items (order_id)",
		"idx_order_history_order_change": "order_status_history (order_id, change_at)",
		"idx_payments_order_id":          "payments (order_id)",
		"idx_refunds_payment_id":         "refunds (payment_id)",
		"idx_shipments_order_id":         "shipments (order_id)",
		"idx_shipment_items_shipment_id": "shipment_items (shipment_id)",
		"idx_shipment_idemp_submission":  "shipment_idempotency_records (operation_type, idempotency_key)",
	} {
		if !strings.Contains(up, "create index "+name+" on "+target) || !strings.Contains(down, "drop index "+name) {
			t.Errorf("missing matching forward/rollback index %s on %s", name, target)
		}
	}
	if !strings.Contains(up, "drop index idx_shipment_idemp_lookup") || !strings.Contains(down, "create index idx_shipment_idemp_lookup on shipment_idempotency_records (operation_type, tracking_code, idempotency_key)") {
		t.Fatal("duplicate index removal must be reversible")
	}
}
