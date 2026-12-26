package postgres

import (
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"github.com/jackc/pgx/v5/pgxpool"
)

func verifyWarehouseInventoryQueries(t *testing.T, pool *pgxpool.Pool) {
	ctx := t.Context()
	warehouses := NewWarehouseRepository(pool)
	shipments := NewShipmentRepository(pool)
	origin := domain.Warehouse{Name: "Inventory origin", Address: "Hanoi", WarehouseType: "BRANCH"}
	destination := domain.Warehouse{Name: "Inventory destination", Address: "Hai Phong", WarehouseType: "BRANCH"}
	for _, warehouse := range []*domain.Warehouse{&origin, &destination} {
		if err := warehouses.CreateWarehouse(ctx, warehouse); err != nil {
			t.Fatal(err)
		}
	}
	var activeShipment domain.Shipment
	for _, statusCode := range []string{
		domain.ShipmentStatusInTransit, domain.ShipmentStatusDelivered, domain.ShipmentStatusReturned, domain.ShipmentStatusCancelled,
	} {
		status, err := shipments.GetStatusByCode(ctx, statusCode)
		if err != nil {
			t.Fatal(err)
		}
		shipment := domain.Shipment{TrackingCode: "CP-INVENTORY-" + statusCode, StatusID: status.ID,
			AssignmentStatus: domain.AssignmentUnassigned, CurrentWarehouseID: &origin.ID,
			NextWarehouseID: &destination.ID, PendingReceiveWarehouseID: &destination.ID}
		if err := shipments.Create(ctx, &shipment); err != nil {
			t.Fatal(err)
		}
		if statusCode == domain.ShipmentStatusInTransit {
			activeShipment = shipment
		}
	}
	for _, filter := range []struct {
		warehouse int
		pending   bool
	}{{origin.ID, false}, {destination.ID, true}} {
		page := domain.Page{Limit: 1}
		rows, total, err := warehouses.ListWarehouseParcels(ctx, filter.warehouse, filter.pending, &page)
		if err != nil || total != 1 || len(rows) != 1 || rows[0].ID != activeShipment.ID || rows[0].NextWarehouseName != destination.Name {
			t.Fatalf("inventory=%+v total=%d err=%v", rows, total, err)
		}
		page.Offset = 1
		rows, total, err = warehouses.ListWarehouseParcels(ctx, filter.warehouse, filter.pending, &page)
		if err != nil || total != 1 || len(rows) != 0 {
			t.Fatalf("inventory beyond last page=%+v total=%d err=%v", rows, total, err)
		}
	}
	start := time.Date(2026, 12, 15, 17, 0, 0, 0, time.UTC)
	end := start.Add(24 * time.Hour)
	scanner, assignee := 8, 45
	for _, fixture := range []struct {
		warehouseID int
		at          time.Time
		note        string
	}{
		{destination.ID, start, "At opening"},
		{destination.ID, end, "Tomorrow"},
		{origin.ID, start, "Other warehouse"},
	} {
		_, err := pool.Exec(ctx, `INSERT INTO shipment_tracking_events
			(shipment_id, status_id, warehouse_id, from_warehouse_id, scanned_by, assigned_shipper_id, note, scanned_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, activeShipment.ID, activeShipment.StatusID,
			fixture.warehouseID, origin.ID, scanner, assignee, fixture.note, fixture.at)
		if err != nil {
			t.Fatal(err)
		}
	}
	filter := domain.WarehouseEventFilter{Page: domain.Page{Limit: 1}, TrackingCode: "inventory-in_transit", From: &start, Before: &end}
	events, total, err := warehouses.ListWarehouseEvents(ctx, destination.ID, filter)
	if err != nil || total != 1 || len(events) != 1 || events[0].Note != "At opening" ||
		events[0].TrackingCode != activeShipment.TrackingCode || events[0].StatusCode != domain.ShipmentStatusInTransit ||
		events[0].StatusName == "" || events[0].WarehouseName != destination.Name ||
		events[0].ScannedBy != scanner || events[0].AssignedShipperID == nil || *events[0].AssignedShipperID != assignee {
		t.Fatalf("history=%+v total=%d err=%v", events, total, err)
	}
}
