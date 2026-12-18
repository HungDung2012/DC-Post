package postgres

import (
	"context"
	"errors"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type ShipmentRepository struct{ pool *pgxpool.Pool }

var _ domain.ShipmentRepository = (*ShipmentRepository)(nil)

func NewShipmentRepository(pool *pgxpool.Pool) *ShipmentRepository {
	return &ShipmentRepository{pool: pool}
}

const shipmentColumns = `shipment_id, tracking_code, shipper_id, status_id, current_warehouse_id, delivered_at, accepted_at, updated_at, assignment_status, offered_shipper_id, offered_at, destination_warehouse_id, next_warehouse_id, pending_receive_warehouse_id`

func (r *ShipmentRepository) Create(ctx context.Context, s *domain.Shipment) error {
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipment_operations
		(tracking_code,shipper_id,status_id,current_warehouse_id,delivered_at,assignment_status,
		 destination_warehouse_id,next_warehouse_id,pending_receive_warehouse_id)
		VALUES ($1,$2,$3,$4,$5,CASE WHEN $2::integer IS NULL THEN 'UNASSIGNED' ELSE 'ACCEPTED' END,$6,$7,$8)
		RETURNING shipment_id,accepted_at,updated_at,assignment_status`, s.TrackingCode, s.ShipperID, s.StatusID,
		s.CurrentWarehouseID, s.DeliveredAt, s.DestinationWarehouseID, s.NextWarehouseID, s.PendingReceiveWarehouseID).
		Scan(&s.ID, &s.CreatedAt, &s.UpdatedAt, &s.AssignmentStatus)
	return businessCodeError(err, "shipments_tracking_code_key")
}

func (r *ShipmentRepository) GetByID(ctx context.Context, id int) (*domain.Shipment, error) {
	return r.getShipment(ctx, "shipment_id = $1", id)
}

func (r *ShipmentRepository) GetByIDForUpdate(ctx context.Context, id int) (*domain.Shipment, error) {
	if _, ok := ctx.Value(txContextKey{}).(pgx.Tx); !ok {
		return nil, errors.New("locking a shipment requires a transaction")
	}
	return r.getShipment(ctx, "shipment_id = $1 FOR UPDATE", id)
}

func (r *ShipmentRepository) GetByTrackingCode(ctx context.Context, code string) (*domain.Shipment, error) {
	return r.getShipment(ctx, "tracking_code = $1", code)
}

func (r *ShipmentRepository) GetByTrackingCodeForUpdate(ctx context.Context, code string) (*domain.Shipment, error) {
	if _, ok := ctx.Value(txContextKey{}).(pgx.Tx); !ok {
		return nil, errors.New("locking a shipment requires a transaction")
	}
	return r.getShipment(ctx, "tracking_code = $1 FOR UPDATE", code)
}

func (r *ShipmentRepository) GetPublicTracking(ctx context.Context, code string) (domain.PublicShipmentTracking, error) {
	// Read the current status and events in one snapshot. Event timestamps also
	// capture updates from the existing scan flow.
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `
		SELECT s.tracking_code, ss.status_code, ss.status_name,
		       GREATEST(s.updated_at, MAX(e.scanned_at) OVER ()), s.delivered_at,
		       w.warehouse_name, COALESCE(w.address, ''),
		       COALESCE(es.status_code, ''), COALESCE(es.status_name, ''), e.scanned_at,
		       ew.warehouse_name, COALESCE(ew.address, ''),
		       e.assigned_shipper_id IS NOT NULL AND e.scanned_by = 0
		FROM shipment_operations s
		JOIN shipment_statuses ss ON ss.status_id = s.status_id
		LEFT JOIN warehouses w ON w.warehouse_id = s.current_warehouse_id
		LEFT JOIN shipment_tracking_events e ON e.shipment_id = s.shipment_id
		LEFT JOIN shipment_statuses es ON es.status_id = e.status_id
		LEFT JOIN warehouses ew ON ew.warehouse_id = e.warehouse_id
		WHERE s.tracking_code = $1
		ORDER BY e.scanned_at DESC, e.event_id DESC`, code)
	if err != nil {
		return domain.PublicShipmentTracking{}, err
	}
	defer rows.Close()

	if !rows.Next() {
		if err := rows.Err(); err != nil {
			return domain.PublicShipmentTracking{}, err
		}
		return domain.PublicShipmentTracking{}, repositoryRowError(pgx.ErrNoRows)
	}
	var tracking domain.PublicShipmentTracking
	var name *string
	var address string
	for {
		var event domain.PublicTrackingEvent
		var occurredAt *time.Time
		var eventName *string
		var eventAddress string
		if err := rows.Scan(&tracking.TrackingCode, &tracking.CurrentStatus, &tracking.CurrentStatusName,
			&tracking.UpdatedAt, &tracking.DeliveredAt, &name, &address,
			&event.StatusCode, &event.StatusName, &occurredAt, &eventName, &eventAddress, &event.AssignmentOnly); err != nil {
			return domain.PublicShipmentTracking{}, err
		}
		if occurredAt != nil {
			event.OccurredAt = *occurredAt
			if eventName != nil {
				event.Warehouse = &domain.PublicWarehouseLocation{Name: *eventName, Address: eventAddress}
			}
			tracking.Events = append(tracking.Events, event)
		}
		if !rows.Next() {
			break
		}
	}
	if err := rows.Err(); err != nil {
		return domain.PublicShipmentTracking{}, err
	}
	if name != nil {
		tracking.CurrentWarehouse = &domain.PublicWarehouseLocation{Name: *name, Address: address}
	}
	return tracking, nil
}

func (r *ShipmentRepository) getShipment(ctx context.Context, where string, value any) (*domain.Shipment, error) {
	s, err := scanShipment(GetQuerier(ctx, r.pool).QueryRow(ctx, "SELECT "+shipmentColumns+" FROM shipment_operations WHERE "+where, value))
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &s, nil
}

func scanShipment(row pgx.Row) (domain.Shipment, error) {
	s := domain.Shipment{SourceType: domain.ShipmentSourceCustomerParcel}
	err := row.Scan(&s.ID, &s.TrackingCode, &s.ShipperID, &s.StatusID, &s.CurrentWarehouseID,
		&s.DeliveredAt, &s.CreatedAt, &s.UpdatedAt, &s.AssignmentStatus, &s.OfferedShipperID, &s.OfferedAt,
		&s.DestinationWarehouseID, &s.NextWarehouseID, &s.PendingReceiveWarehouseID)
	return s, err
}

func (r *ShipmentRepository) Update(ctx context.Context, s *domain.Shipment) error {
	return repositoryRowError(GetQuerier(ctx, r.pool).QueryRow(ctx, `UPDATE shipment_operations
		SET shipper_id=$2,status_id=$3,current_warehouse_id=$4,delivered_at=$5,assignment_status=$6,
			offered_shipper_id=$7,offered_at=$8,destination_warehouse_id=$9,next_warehouse_id=$10,
			pending_receive_warehouse_id=$11,updated_at=clock_timestamp() WHERE shipment_id=$1 RETURNING updated_at`,
		s.ID, s.ShipperID, s.StatusID, s.CurrentWarehouseID, s.DeliveredAt, s.AssignmentStatus, s.OfferedShipperID, s.OfferedAt,
		s.DestinationWarehouseID, s.NextWarehouseID, s.PendingReceiveWarehouseID).Scan(&s.UpdatedAt))
}

func (r *ShipmentRepository) GetStatusByID(ctx context.Context, id int) (*domain.ShipmentStatus, error) {
	return r.getStatus(ctx, "status_id", id)
}

func ceilTimestampBound(value *time.Time) *time.Time {
	if value == nil {
		return nil
	}
	floor := value.Truncate(time.Microsecond)
	if value.After(floor) {
		floor = floor.Add(time.Microsecond)
	}
	return &floor
}

func (r *ShipmentRepository) GetStatusByCode(ctx context.Context, code string) (*domain.ShipmentStatus, error) {
	return r.getStatus(ctx, "status_code", code)
}

func (r *ShipmentRepository) getStatus(ctx context.Context, column string, value any) (*domain.ShipmentStatus, error) {
	var s domain.ShipmentStatus
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, "SELECT status_id, status_code, status_name FROM shipment_statuses WHERE "+column+" = $1", value).
		Scan(&s.ID, &s.Code, &s.Name)
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &s, nil
}

func (r *ShipmentRepository) CreateTrackingEvent(ctx context.Context, e *domain.ShipmentTrackingEvent) error {
	return GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipment_tracking_events (shipment_id,status_id,warehouse_id,scanned_by,from_warehouse_id,scanned_at,note,assigned_shipper_id) VALUES ($1,$2,$3,$4,$5,clock_timestamp(),$6,$7) RETURNING event_id,scanned_at`, e.ShipmentID, e.StatusID, e.WarehouseID, e.ScannedBy, e.FromWarehouseID, e.Note, e.AssignedShipperID).Scan(&e.ID, &e.ScannedAt)
}

func (r *ShipmentRepository) ListTrackingEvents(ctx context.Context, id int) ([]domain.ShipmentTrackingEvent, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT event_id, shipment_id, status_id, warehouse_id, scanned_by, from_warehouse_id, scanned_at, note, assigned_shipper_id
  FROM shipment_tracking_events WHERE shipment_id = $1 ORDER BY scanned_at DESC, event_id DESC`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ShipmentTrackingEvent, error) {
		var e domain.ShipmentTrackingEvent
		err := row.Scan(&e.ID, &e.ShipmentID, &e.StatusID, &e.WarehouseID, &e.ScannedBy, &e.FromWarehouseID, &e.ScannedAt, &e.Note, &e.AssignedShipperID)
		return e, err
	})
}
