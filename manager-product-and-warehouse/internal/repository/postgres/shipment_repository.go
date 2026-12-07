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

const shipmentColumns = `shipment_id, order_id, tracking_code, shipper_id, status_id, current_warehouse_id,
	(cod_amount * 100)::bigint, delivered_at, source_type, external_customer_id, COALESCE(pickup_method, ''),
	drop_off_warehouse_id, created_at, updated_at`

func (r *ShipmentRepository) Create(ctx context.Context, s *domain.Shipment) error {
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipments
		(order_id, tracking_code, shipper_id, status_id, current_warehouse_id, cod_amount, delivered_at,
		 source_type, external_customer_id, pickup_method, drop_off_warehouse_id)
		VALUES ($1,$2,$3,$4,$5,$6::bigint::numeric / 100,$7,$8,$9,NULLIF($10,''),$11)
		RETURNING shipment_id, created_at, updated_at`,
		s.OrderID, s.TrackingCode, s.ShipperID, s.StatusID, s.CurrentWarehouseID, s.CODAmount, s.DeliveredAt,
		s.SourceType, s.ExternalCustomerID, s.PickupMethod, s.DropOffWarehouseID).Scan(&s.ID, &s.CreatedAt, &s.UpdatedAt)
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

func (r *ShipmentRepository) GetByOrderID(ctx context.Context, id int) (*domain.Shipment, error) {
	return r.getShipment(ctx, "order_id = $1 ORDER BY shipment_id LIMIT 1", id)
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
		       ew.warehouse_name, COALESCE(ew.address, '')
		FROM shipments s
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
			&event.StatusCode, &event.StatusName, &occurredAt, &eventName, &eventAddress); err != nil {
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
	var s domain.Shipment
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, "SELECT "+shipmentColumns+" FROM shipments WHERE "+where, value).
		Scan(&s.ID, &s.OrderID, &s.TrackingCode, &s.ShipperID, &s.StatusID, &s.CurrentWarehouseID, &s.CODAmount, &s.DeliveredAt,
			&s.SourceType, &s.ExternalCustomerID, &s.PickupMethod, &s.DropOffWarehouseID, &s.CreatedAt, &s.UpdatedAt)
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &s, nil
}

func (r *ShipmentRepository) Update(ctx context.Context, s *domain.Shipment) error {
	return repositoryRowError(GetQuerier(ctx, r.pool).QueryRow(ctx, `UPDATE shipments
  SET shipper_id = $2, status_id = $3, current_warehouse_id = $4, cod_amount = $5::bigint::numeric / 100,
      delivered_at = $6, updated_at = clock_timestamp()
  WHERE shipment_id = $1 RETURNING updated_at`, s.ID, s.ShipperID, s.StatusID, s.CurrentWarehouseID, s.CODAmount, s.DeliveredAt).Scan(&s.UpdatedAt))
}

func (r *ShipmentRepository) GetStatusByID(ctx context.Context, id int) (*domain.ShipmentStatus, error) {
	return r.getStatus(ctx, "status_id", id)
}

func (r *ShipmentRepository) CountByExternalCustomerStatus(ctx context.Context, customerID int64, from, before *time.Time) (map[string]int64, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `
		SELECT ss.status_code, COUNT(*)
		FROM shipments s
		JOIN shipment_statuses ss ON ss.status_id = s.status_id
		WHERE s.external_customer_id = $1
		  AND ($2::timestamptz IS NULL OR s.created_at >= $2)
		  AND ($3::timestamptz IS NULL OR s.created_at < $3)
		GROUP BY ss.status_code`, customerID, ceilTimestampBound(from), ceilTimestampBound(before))
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	counts := make(map[string]int64)
	for rows.Next() {
		var code string
		var count int64
		if err := rows.Scan(&code, &count); err != nil {
			return nil, err
		}
		counts[code] = count
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return counts, nil
}

// PostgreSQL stores timestamps on a microsecond grid. Rounding each bound
// upward preserves both >= from and < before for sub-microsecond inputs.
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

func (r *ShipmentRepository) CreateItems(ctx context.Context, items []domain.ShipmentItem) error {
	db := GetQuerier(ctx, r.pool)
	for i := range items {
		item := &items[i]
		err := db.QueryRow(ctx, `INSERT INTO shipment_items (shipment_id, order_item_id, quantity)
   VALUES ($1,$2,$3) RETURNING shipment_item_id`, item.ShipmentID, item.OrderItemID, item.Quantity).Scan(&item.ID)
		if err != nil {
			return err
		}
	}
	return nil
}

func (r *ShipmentRepository) ListItems(ctx context.Context, id int) ([]domain.ShipmentItem, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT shipment_item_id, shipment_id, order_item_id, quantity
  FROM shipment_items WHERE shipment_id = $1 ORDER BY shipment_item_id`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ShipmentItem, error) {
		var i domain.ShipmentItem
		err := row.Scan(&i.ID, &i.ShipmentID, &i.OrderItemID, &i.Quantity)
		return i, err
	})
}

func (r *ShipmentRepository) CreateTrackingEvent(ctx context.Context, e *domain.ShipmentTrackingEvent) error {
	// Parcel operations can wait on a shipment lock after their transaction starts.
	// Timestamp those events when they are recorded so their history follows mutation order.
	return GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipment_tracking_events
		(shipment_id, status_id, warehouse_id, scanned_by, from_warehouse_id, scanned_at)
		VALUES ($1,$2,$3,$4,$5, CASE WHEN EXISTS (
			SELECT 1 FROM shipments WHERE shipment_id = $1 AND source_type = $6
		) THEN clock_timestamp() ELSE NOW() END)
		RETURNING event_id, scanned_at`,
		e.ShipmentID, e.StatusID, e.WarehouseID, e.ScannedBy, e.FromWarehouseID, domain.ShipmentSourceCustomerParcel).Scan(&e.ID, &e.ScannedAt)
}

func (r *ShipmentRepository) ListTrackingEvents(ctx context.Context, id int) ([]domain.ShipmentTrackingEvent, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `SELECT event_id, shipment_id, status_id, warehouse_id, scanned_by, from_warehouse_id, scanned_at
  FROM shipment_tracking_events WHERE shipment_id = $1 ORDER BY scanned_at DESC, event_id DESC`, id)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.ShipmentTrackingEvent, error) {
		var e domain.ShipmentTrackingEvent
		err := row.Scan(&e.ID, &e.ShipmentID, &e.StatusID, &e.WarehouseID, &e.ScannedBy, &e.FromWarehouseID, &e.ScannedAt)
		return e, err
	})
}
