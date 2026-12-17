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
	assigned bool
}

func (r *uc01Stock) GetWarehouseByID(_ context.Context, id int) (*domain.Warehouse, error) {
	return &domain.Warehouse{ID: id}, nil
}
func (r *uc01Stock) HasStaff(context.Context, int, int) (bool, error) { return r.assigned, nil }

var uc01Admin = Actor{Role: RoleAdmin, UserID: 9}
var uc01Staff = Actor{Role: RoleStaff, UserID: 8}

func setupUC01() (any, any, *uc01Stock, *uc01Shipments, *uc01Tx) {
	return nil, nil, &uc01Stock{}, &uc01Shipments{}, &uc01Tx{}
}
func (r *uc01Stock) StaffUserExists(context.Context, int) (bool, error) { return true, nil }
