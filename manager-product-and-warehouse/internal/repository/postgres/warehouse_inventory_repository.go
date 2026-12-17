package postgres

import (
	"context"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"github.com/jackc/pgx/v5"
)

func (r *WarehouseRepository) ListWarehouseParcels(ctx context.Context, warehouseID int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error) {
	column := "o.current_warehouse_id"
	if pending {
		column = "o.pending_receive_warehouse_id"
	}
	const columns = `o.shipment_id, o.tracking_code, s.status_code, o.current_warehouse_id,
		o.next_warehouse_id, COALESCE(w.warehouse_name, ''), o.pending_receive_warehouse_id,
		o.shipper_id, o.assignment_status, o.updated_at`
	matching := ` FROM shipment_operations o
		JOIN shipment_statuses s ON s.status_id = o.status_id
		LEFT JOIN warehouses w ON w.warehouse_id = o.next_warehouse_id
		WHERE ` + column + ` = $1 AND s.status_code NOT IN ('DELIVERED', 'RETURNED', 'CANCELLED')`
	const order = "updated_at DESC, shipment_id DESC"
	db := GetQuerier(ctx, r.pool)
	if page != nil {
		return queryPage(ctx, db, columns, matching, order, *page, scanWarehouseParcel, warehouseID)
	}
	rows, err := db.Query(ctx, "SELECT "+columns+matching+" ORDER BY "+order, warehouseID)
	if err != nil {
		return nil, 0, err
	}
	parcels, err := pgx.CollectRows(rows, scanWarehouseParcel)
	return parcels, len(parcels), err
}

func scanWarehouseParcel(row pgx.CollectableRow) (domain.WarehouseParcel, error) {
	var p domain.WarehouseParcel
	err := row.Scan(&p.ID, &p.TrackingCode, &p.StatusCode, &p.CurrentWarehouseID,
		&p.NextWarehouseID, &p.NextWarehouseName, &p.PendingReceiveWarehouseID,
		&p.ShipperID, &p.AssignmentStatus, &p.UpdatedAt)
	return p, err
}

func (r *WarehouseRepository) ListWarehouseEvents(ctx context.Context, warehouseID int, filter domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error) {
	const columns = `e.event_id, e.shipment_id, o.tracking_code, e.warehouse_id, w.warehouse_name,
		e.from_warehouse_id, s.status_code, s.status_name, e.scanned_by, e.assigned_shipper_id, e.note, e.scanned_at`
	const matching = ` FROM shipment_tracking_events e
		JOIN shipment_operations o ON o.shipment_id = e.shipment_id
		JOIN shipment_statuses s ON s.status_id = e.status_id
		JOIN warehouses w ON w.warehouse_id = e.warehouse_id
		WHERE e.warehouse_id = $1
		AND ($2::text = '' OR strpos(lower(o.tracking_code), lower($2)) > 0)
		AND ($3::timestamptz IS NULL OR e.scanned_at >= $3)
		AND ($4::timestamptz IS NULL OR e.scanned_at < $4)`
	return queryPage(ctx, GetQuerier(ctx, r.pool), columns, matching, "scanned_at DESC, event_id DESC",
		filter.Page, scanWarehouseEvent, warehouseID, filter.TrackingCode, filter.From, filter.Before)
}

func scanWarehouseEvent(row pgx.CollectableRow) (domain.WarehouseEvent, error) {
	var e domain.WarehouseEvent
	err := row.Scan(&e.ID, &e.ShipmentID, &e.TrackingCode, &e.WarehouseID, &e.WarehouseName,
		&e.FromWarehouseID, &e.StatusCode, &e.StatusName, &e.ScannedBy, &e.AssignedShipperID, &e.Note, &e.ScannedAt)
	return e, err
}
