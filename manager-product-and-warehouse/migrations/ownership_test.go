package migrations

import (
	"os"
	"strings"
	"testing"
)

var warehouseOwnerTables = []string{
	"shipment_assignment_offers",
	"shipment_idempotency_records",
	"shipment_operations",
	"shipment_statuses",
	"shipment_tracking_events",
	"shipment_transfer_legs",
	"warehouse_staff",
	"warehouses",
}

var retiredSKUTables = []string{"inventory_transactions", "inventory", "products"}

func TestOwnershipRetirementIsGuardedAndDoesNotDropOperationalHistory(t *testing.T) {
	b, err := os.ReadFile("000006_single_domain_ownership.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	s := strings.ToLower(string(b))
	for _, v := range []string{"raise exception", "reserved_quantity", "payments", "refunds", "orders", "rename to shipment_operations", "drop table customer_parcel_details", "drop column external_customer_id", "drop column pickup_method", "drop column drop_off_warehouse_id"} {
		if !strings.Contains(s, v) {
			t.Errorf("missing guard/retirement %s", v)
		}
	}
	if strings.Contains(s, "drop table shipment_tracking_events") || strings.Contains(s, "drop table shipment_idempotency_records") {
		t.Fatal("operational history must survive")
	}
}
