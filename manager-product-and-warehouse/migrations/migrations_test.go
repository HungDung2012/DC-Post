package migrations

import (
	"os"
	"regexp"
	"strings"
	"testing"
)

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
