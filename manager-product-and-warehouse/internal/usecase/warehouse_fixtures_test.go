package usecase

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"sync"
)

type uc01TxKey struct{}
type uc01Tx struct{ mu sync.Mutex }

func (tx *uc01Tx) WithTransaction(ctx context.Context, fn func(context.Context) error) error {
	tx.mu.Lock()
	defer tx.mu.Unlock()
	return fn(context.WithValue(ctx, uc01TxKey{}, true))
}

type uc01Stock struct {
	domain.WarehouseRepository
	rows         map[[2]int]*domain.Inventory
	locked       []int
	transactions []domain.InventoryTransaction
	assigned     bool
}

func (r *uc01Stock) GetWarehouseByID(_ context.Context, id int) (*domain.Warehouse, error) {
	return &domain.Warehouse{ID: id}, nil
}
func (r *uc01Stock) HasStaff(context.Context, int, int) (bool, error) { return r.assigned, nil }
func (r *uc01Stock) EnsureInventory(_ context.Context, warehouse, id int) error {
	key := [2]int{warehouse, id}
	if r.rows[key] == nil {
		r.rows[key] = &domain.Inventory{WarehouseID: warehouse, ProductID: id}
	}
	return nil
}
func (r *uc01Stock) LockInventoryForUpdate(ctx context.Context, warehouse int, ids []int) (map[int]*domain.Inventory, error) {
	if ctx.Value(uc01TxKey{}) != true {
		panic("inventory lock outside transaction")
	}
	r.locked = append(r.locked, ids...)
	rows := make(map[int]*domain.Inventory)
	for _, id := range ids {
		if row := r.rows[[2]int{warehouse, id}]; row != nil {
			copy := *row
			rows[id] = &copy
		}
	}
	return rows, nil
}
func (r *uc01Stock) UpdateInventory(_ context.Context, i *domain.Inventory) error {
	r.rows[[2]int{i.WarehouseID, i.ProductID}] = i
	return nil
}
func (r *uc01Stock) CreateInventoryTransaction(_ context.Context, tr *domain.InventoryTransaction) error {
	r.transactions = append(r.transactions, *tr)
	return nil
}

var uc01Admin = Actor{Role: RoleAdmin, UserID: 9}
var uc01Staff = Actor{Role: RoleStaff, UserID: 8}

func setupUC01() (any, any, *uc01Stock, *uc01Shipments, *uc01Tx) {
	return nil, nil, &uc01Stock{rows: map[[2]int]*domain.Inventory{}}, &uc01Shipments{}, &uc01Tx{}
}
func (r *uc01Stock) StaffUserExists(context.Context, int) (bool, error) { return true, nil }
