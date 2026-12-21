package postgres

import (
	"context"
	"errors"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type WarehouseRepository struct {
	staff *owner.StaffClient
	pool  *pgxpool.Pool
}

var _ domain.WarehouseRepository = (*WarehouseRepository)(nil)

func NewWarehouseRepository(pool *pgxpool.Pool) *WarehouseRepository {
	return &WarehouseRepository{pool: pool}
}

const warehouseColumns = `warehouse_id, warehouse_name, address, is_drop_off,
	latitude, longitude, address_note, warehouse_type, region_code, parent_hub_id`

func scanWarehouse(row pgx.CollectableRow) (domain.Warehouse, error) {
	var w domain.Warehouse
	err := row.Scan(&w.ID, &w.Name, &w.Address, &w.IsDropOff,
		&w.Latitude, &w.Longitude, &w.AddressNote, &w.WarehouseType, &w.RegionCode, &w.ParentHubID)
	return w, err
}

func (r *WarehouseRepository) CreateWarehouse(ctx context.Context, w *domain.Warehouse) error {
	return GetQuerier(ctx, r.pool).QueryRow(ctx, `
		INSERT INTO warehouses (warehouse_name, address, is_drop_off, latitude, longitude,
			address_note, warehouse_type, region_code, parent_hub_id)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING warehouse_id`, w.Name, w.Address, w.IsDropOff, w.Latitude, w.Longitude,
		w.AddressNote, w.WarehouseType, w.RegionCode, w.ParentHubID).Scan(&w.ID)
}

func (r *WarehouseRepository) GetWarehouseByID(ctx context.Context, id int) (*domain.Warehouse, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx,
		"SELECT "+warehouseColumns+" FROM warehouses WHERE warehouse_id = $1", id)
	if err != nil {
		return nil, err
	}
	w, err := pgx.CollectExactlyOneRow(rows, scanWarehouse)
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &w, nil
}

func (r *WarehouseRepository) ListWarehouses(ctx context.Context, page domain.Page) ([]domain.Warehouse, int, error) {
	return queryPage(ctx, GetQuerier(ctx, r.pool), warehouseColumns, " FROM warehouses", "warehouse_id", page, scanWarehouse)
}

func (r *WarehouseRepository) ListDropOffWarehouses(ctx context.Context) ([]domain.Warehouse, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx,
		"SELECT "+warehouseColumns+" FROM warehouses WHERE is_drop_off = TRUE ORDER BY warehouse_id")
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, scanWarehouse)
}

func (r *WarehouseRepository) UpdateWarehouse(ctx context.Context, w *domain.Warehouse, isDropOff *bool) error {
	return r.UpdateWarehouseFields(ctx, w, isDropOff, domain.WarehouseUpdateFields{
		Coordinates: w.Latitude != nil && w.Longitude != nil, AddressNote: w.AddressNote != "",
		WarehouseType: w.WarehouseType != "", RegionCode: w.RegionCode != "", ParentHubID: w.ParentHubID != nil,
	})
}

func (r *WarehouseRepository) UpdateWarehouseFields(ctx context.Context, w *domain.Warehouse, isDropOff *bool, fields domain.WarehouseUpdateFields) error {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx, `
		UPDATE warehouses SET warehouse_name = $2, address = $3, is_drop_off = COALESCE($4, is_drop_off),
			latitude = CASE WHEN $11 THEN $5 ELSE latitude END,
			longitude = CASE WHEN $11 THEN $6 ELSE longitude END,
			address_note = CASE WHEN $12 THEN $7 ELSE address_note END,
			warehouse_type = CASE WHEN $13 THEN $8 ELSE warehouse_type END,
			region_code = CASE WHEN $14 THEN $9 ELSE region_code END,
			parent_hub_id = CASE WHEN $15 THEN $10 ELSE parent_hub_id END
		WHERE warehouse_id = $1 RETURNING `+warehouseColumns, w.ID, w.Name, w.Address, isDropOff,
		w.Latitude, w.Longitude, w.AddressNote, w.WarehouseType, w.RegionCode, w.ParentHubID,
		fields.Coordinates, fields.AddressNote, fields.WarehouseType, fields.RegionCode, fields.ParentHubID)
	if err != nil {
		return err
	}
	updated, err := pgx.CollectExactlyOneRow(rows, scanWarehouse)
	if err != nil {
		return repositoryRowError(err)
	}
	*w = updated
	return nil
}

func (r *WarehouseRepository) SetStaffOwner(staff *owner.StaffClient) { r.staff = staff }

func (r *WarehouseRepository) CountStaffWarehouses(ctx context.Context, userID int) (int64, error) {
	var count int64
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, "SELECT COUNT(*) FROM warehouse_staff WHERE user_id = $1", userID).Scan(&count)
	return count, err
}

func (r *WarehouseRepository) StaffUserExists(ctx context.Context, userID int) (bool, error) {
	if r.staff == nil {
		return false, owner.ErrUnavailable
	}
	staff, err := r.staff.Get(ctx, userID)
	if errors.Is(err, apperror.ErrResourceNotFound) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return staff.Active, nil
}

func (r *WarehouseRepository) AssignStaff(ctx context.Context, staff domain.WarehouseStaff) error {
	_, err := GetQuerier(ctx, r.pool).Exec(ctx, `
		INSERT INTO warehouse_staff (warehouse_id, user_id) VALUES ($1, $2)
		ON CONFLICT (warehouse_id, user_id) DO NOTHING`, staff.WarehouseID, staff.UserID)
	return err
}

func (r *WarehouseRepository) RemoveStaff(ctx context.Context, staff domain.WarehouseStaff) error {
	_, err := GetQuerier(ctx, r.pool).Exec(ctx,
		"DELETE FROM warehouse_staff WHERE warehouse_id = $1 AND user_id = $2", staff.WarehouseID, staff.UserID)
	return err
}

func (r *WarehouseRepository) ListWarehouseStaff(ctx context.Context, warehouseID int) ([]int, error) {
	rows, err := GetQuerier(ctx, r.pool).Query(ctx,
		"SELECT user_id FROM warehouse_staff WHERE warehouse_id = $1 ORDER BY user_id", warehouseID)
	if err != nil {
		return nil, err
	}
	return pgx.CollectRows(rows, pgx.RowTo[int])
}

func (r *WarehouseRepository) HasStaff(ctx context.Context, warehouseID, userID int) (bool, error) {
	var assigned bool
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `
		SELECT EXISTS (SELECT 1 FROM warehouse_staff
			WHERE warehouse_id = $1 AND user_id = $2 FOR KEY SHARE)`, warehouseID, userID).Scan(&assigned)
	return assigned, err
}
