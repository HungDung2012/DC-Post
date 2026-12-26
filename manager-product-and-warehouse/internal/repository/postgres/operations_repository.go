package postgres

import (
	"context"
	"errors"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"github.com/jackc/pgx/v5"
)

var _ domain.ShipmentAssignmentRepository = (*ShipmentRepository)(nil)
var _ domain.ShipmentTransferRepository = (*ShipmentRepository)(nil)

func (r *ShipmentRepository) ReplaceTransferLegs(ctx context.Context, shipmentID int, legs []domain.ShipmentTransferLeg) error {
	tx, ok := ctx.Value(txContextKey{}).(pgx.Tx)
	if !ok {
		return errors.New("replacing transfer legs requires a transaction")
	}
	retained := make([]int32, 0, len(legs))
	for _, leg := range legs {
		if leg.ID != 0 {
			retained = append(retained, int32(leg.ID))
		}
	}
	if _, err := tx.Exec(ctx, `DELETE FROM shipment_transfer_legs WHERE shipment_id=$1 AND leg_id <> ALL($2::integer[])`, shipmentID, retained); err != nil {
		return err
	}
	for _, leg := range legs {
		if leg.ID != 0 {
			continue
		}
		_, err := tx.Exec(ctx, `INSERT INTO shipment_transfer_legs
			(shipment_id,sequence_no,leg_type,from_warehouse_id,to_warehouse_id,status,shipper_id,completed_at)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, shipmentID, leg.SequenceNo, leg.LegType, leg.FromWarehouseID,
			leg.ToWarehouseID, leg.Status, leg.ShipperID, leg.CompletedAt)
		if err != nil {
			return err
		}
	}
	return nil
}

func (r *ShipmentRepository) ListTransferLegs(ctx context.Context, shipmentID int) ([]domain.ShipmentTransferLeg, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT leg_id,shipment_id,sequence_no,leg_type,from_warehouse_id,
		to_warehouse_id,status,shipper_id,completed_at,created_at
		FROM shipment_transfer_legs WHERE shipment_id=$1 ORDER BY sequence_no,leg_id`, shipmentID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ShipmentTransferLeg, error) {
		var leg domain.ShipmentTransferLeg
		err := row.Scan(&leg.ID, &leg.ShipmentID, &leg.SequenceNo, &leg.LegType, &leg.FromWarehouseID,
			&leg.ToWarehouseID, &leg.Status, &leg.ShipperID, &leg.CompletedAt, &leg.CreatedAt)
		return leg, err
	})
}

func (r *ShipmentRepository) UpdateTransferLeg(ctx context.Context, leg *domain.ShipmentTransferLeg) error {
	return repositoryRowError(GetQuerier(ctx, r.pool).QueryRow(ctx, `UPDATE shipment_transfer_legs
		SET status=$3,shipper_id=$4,completed_at=$5 WHERE shipment_id=$1 AND leg_id=$2 RETURNING leg_id`,
		leg.ShipmentID, leg.ID, leg.Status, leg.ShipperID, leg.CompletedAt).Scan(&leg.ID))
}

func (r *ShipmentRepository) ListOperations(ctx context.Context, shipperID *int) ([]domain.Shipment, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT `+shipmentColumns+` FROM shipment_operations WHERE ($1::integer IS NULL OR shipper_id=$1) ORDER BY shipment_id DESC`, shipperID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Shipment, error) {
		return scanShipment(row)
	})
}

func (r *ShipmentRepository) CreateAssignmentOffer(ctx context.Context, offer *domain.ShipmentAssignmentOffer) error {
	return GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipment_assignment_offers (shipment_id, shipper_id, status)
		VALUES ($1, $2, $3) RETURNING offer_id, offered_at`, offer.ShipmentID, offer.ShipperID, offer.Status).
		Scan(&offer.ID, &offer.OfferedAt)
}

func scanAssignmentOffer(row pgx.Row) (domain.ShipmentAssignmentOffer, error) {
	var offer domain.ShipmentAssignmentOffer
	err := row.Scan(&offer.ID, &offer.ShipmentID, &offer.ShipperID, &offer.Status, &offer.DeclineReason, &offer.OfferedAt, &offer.RespondedAt)
	return offer, err
}

func (r *ShipmentRepository) GetPendingOfferByShipmentAndShipper(ctx context.Context, shipmentID, shipperID int) (*domain.ShipmentAssignmentOffer, error) {
	offer, err := scanAssignmentOffer(GetQuerier(ctx, r.pool).QueryRow(ctx, `SELECT offer_id, shipment_id, shipper_id, status, decline_reason, offered_at, responded_at
		FROM shipment_assignment_offers WHERE shipment_id=$1 AND shipper_id=$2 AND status='PENDING'`, shipmentID, shipperID))
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &offer, nil
}

func (r *ShipmentRepository) UpdateAssignmentOffer(ctx context.Context, offer *domain.ShipmentAssignmentOffer) error {
	return repositoryRowError(GetQuerier(ctx, r.pool).QueryRow(ctx, `UPDATE shipment_assignment_offers SET status=$2,
		decline_reason=$3, responded_at=NOW() WHERE offer_id=$1 AND status='PENDING' RETURNING responded_at`,
		offer.ID, offer.Status, offer.DeclineReason).Scan(&offer.RespondedAt))
}

func (r *ShipmentRepository) ListDeclinedShipperIDs(ctx context.Context, shipmentID int) ([]int, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT DISTINCT shipper_id FROM shipment_assignment_offers
		WHERE shipment_id=$1 AND status='DECLINED'`, shipmentID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[int])
}

func (r *ShipmentRepository) ListPendingOffersByShipper(ctx context.Context, shipperID int) ([]domain.ShipmentAssignmentOffer, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT o.offer_id, o.shipment_id, o.shipper_id, o.status, o.decline_reason, o.offered_at, o.responded_at
		FROM shipment_assignment_offers o
		JOIN shipment_operations s ON s.shipment_id=o.shipment_id AND s.offered_shipper_id=o.shipper_id AND s.assignment_status='PENDING_ACCEPTANCE'
		JOIN shipment_statuses st ON st.status_id=s.status_id
		WHERE o.shipper_id=$1 AND o.status='PENDING' AND st.status_code NOT IN ('DELIVERED','RETURNED','CANCELLED')
		ORDER BY o.offered_at DESC, o.offer_id DESC`, shipperID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ShipmentAssignmentOffer, error) {
		return scanAssignmentOffer(row)
	})
}

func (r *ShipmentRepository) CancelPendingOffersForShipment(ctx context.Context, shipmentID int) error {
	_, err := GetQuerier(ctx, r.pool).Exec(ctx, `UPDATE shipment_assignment_offers SET status='CANCELLED', responded_at=NOW()
		WHERE shipment_id=$1 AND status='PENDING'`, shipmentID)
	return err
}

func (r *ShipmentRepository) CountActiveShipperLoads(ctx context.Context) (map[int]int, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT work.shipper_id, COUNT(*) FROM shipment_operations s
		JOIN shipment_statuses st ON st.status_id=s.status_id
		CROSS JOIN LATERAL (VALUES (s.shipper_id), (CASE WHEN s.assignment_status='PENDING_ACCEPTANCE' THEN s.offered_shipper_id END)) AS work(shipper_id)
		WHERE st.status_code NOT IN ('DELIVERED','RETURNED','CANCELLED') AND work.shipper_id IS NOT NULL
		GROUP BY work.shipper_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	loads := make(map[int]int)
	for rows.Next() {
		var id, load int
		if err := rows.Scan(&id, &load); err != nil {
			return nil, err
		}
		loads[id] = load
	}
	return loads, rows.Err()
}
func (r *ShipmentRepository) ShipperHasHistory(ctx context.Context, id int) (bool, error) {
	var exists bool
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM shipment_tracking_events WHERE assigned_shipper_id=$1) OR EXISTS(SELECT 1 FROM shipment_operations WHERE shipper_id=$1)`, id).Scan(&exists)
	return exists, err
}
