package usecase

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

const RoleCustomer = "CUSTOMER"

type WarehouseIdentityStore interface {
	domain.WarehouseRepository
	StaffUserExists(context.Context, int) (bool, error)
}

func checkStaffWarehouse(ctx context.Context, warehouses domain.WarehouseRepository, actor Actor, warehouseID int) error {
	if actor.Role != RoleStaff {
		return nil
	}
	assigned, err := warehouses.HasStaff(ctx, warehouseID, actor.UserID)
	if err != nil {
		return err
	}
	if !assigned {
		return apperror.ErrWarehouseAccessDenied
	}
	return nil
}

func statusResponse(id int, code, name string) dto.StatusResponse {
	return dto.StatusResponse{StatusID: id, StatusCode: code, StatusName: name}
}
