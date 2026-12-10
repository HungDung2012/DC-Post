package postgres

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"github.com/jackc/pgx/v5"
)

func (r *ShipmentRepository) ListOperations(ctx context.Context, shipperID *int) ([]domain.Shipment, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT `+shipmentColumns+` FROM shipment_operations WHERE ($1::integer IS NULL OR shipper_id=$1) ORDER BY shipment_id DESC`, shipperID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Shipment, error) {
		var s domain.Shipment
		s.SourceType = domain.ShipmentSourceCustomerParcel
		err := row.Scan(&s.ID, &s.TrackingCode, &s.ShipperID, &s.StatusID, &s.CurrentWarehouseID, &s.DeliveredAt, &s.CreatedAt, &s.UpdatedAt)
		return s, err
	})
}
func (r *ShipmentRepository) ShipperHasHistory(ctx context.Context, id int) (bool, error) {
	var exists bool
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM shipment_tracking_events WHERE assigned_shipper_id=$1) OR EXISTS(SELECT 1 FROM shipment_operations WHERE shipper_id=$1)`, id).Scan(&exists)
	return exists, err
}
