package usecase

import (
	"context"
	"errors"
	"math"
	"strings"
	"unicode/utf8"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type WarehouseStore interface {
	domain.WarehouseRepository
	UpdateWarehouseFields(ctx context.Context, warehouse *domain.Warehouse, isDropOff *bool, fields domain.WarehouseUpdateFields) error
	StaffUserExists(ctx context.Context, userID int) (bool, error)
	ListWarehouseStaff(ctx context.Context, warehouseID int) ([]int, error)
	ListWarehouseParcels(ctx context.Context, warehouseID int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error)
	ListAccessibleWarehouseParcels(ctx context.Context, staffUserID *int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error)
	ListWarehouseEvents(ctx context.Context, warehouseID int, filter domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error)
	ListAccessibleWarehouseEvents(ctx context.Context, staffUserID *int, filter domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error)
}

type WarehouseUsecase struct {
	warehouses WarehouseStore
	customer   *owner.Customer
	tx         domain.TxManager
}

func NewWarehouseUsecase(warehouses WarehouseStore, customer *owner.Customer, tx domain.TxManager) *WarehouseUsecase {
	return &WarehouseUsecase{warehouses: warehouses, customer: customer, tx: tx}
}

func (uc *WarehouseUsecase) CreateWarehouse(ctx context.Context, actor Actor, req dto.WarehouseReq) (dto.WarehouseResponse, error) {
	if err := requireAdmin(actor); err != nil {
		return dto.WarehouseResponse{}, err
	}
	warehouse, err := warehouseInput(req)
	if err != nil {
		return dto.WarehouseResponse{}, err
	}
	warehouse.IsDropOff = req.IsDropOff == nil || *req.IsDropOff
	if err := uc.validateParentHub(ctx, warehouse); err != nil {
		return dto.WarehouseResponse{}, err
	}
	if err := uc.warehouses.CreateWarehouse(ctx, &warehouse); err != nil {
		return dto.WarehouseResponse{}, err
	}
	return warehouseResponse(warehouse), nil
}

func (uc *WarehouseUsecase) ListWarehouses(ctx context.Context, actor Actor, query dto.WarehouseListQuery) ([]dto.WarehouseResponse, int, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, 0, err
	}
	page, err := listPage(query.Page, query.Limit)
	if err != nil {
		return nil, 0, err
	}
	warehouses, total, err := uc.warehouses.ListWarehouses(ctx, page)
	if err != nil {
		return nil, 0, err
	}
	result := make([]dto.WarehouseResponse, 0, len(warehouses))
	for _, warehouse := range warehouses {
		result = append(result, warehouseResponse(warehouse))
	}
	return result, total, nil
}

func (uc *WarehouseUsecase) ListDropOffWarehouses(ctx context.Context) ([]dto.DropOffWarehouseResponse, error) {
	warehouses, err := uc.warehouses.ListDropOffWarehouses(ctx)
	if err != nil {
		return nil, err
	}
	result := make([]dto.DropOffWarehouseResponse, 0, len(warehouses))
	for _, warehouse := range warehouses {
		result = append(result, dto.DropOffWarehouseResponse{
			WarehouseID: warehouse.ID, WarehouseName: warehouse.Name, Address: warehouse.Address,
			Latitude: warehouse.Latitude, Longitude: warehouse.Longitude, AddressNote: warehouse.AddressNote,
			WarehouseType: warehouse.WarehouseType, RegionCode: warehouse.RegionCode, ParentHubID: warehouse.ParentHubID,
		})
	}
	return result, nil
}

func (uc *WarehouseUsecase) UpdateWarehouse(ctx context.Context, actor Actor, id int, req dto.WarehouseReq) (dto.WarehouseResponse, error) {
	if err := requireAdmin(actor); err != nil {
		return dto.WarehouseResponse{}, err
	}
	warehouse, err := warehouseInput(req)
	if err != nil || !validID(id) {
		return dto.WarehouseResponse{}, apperror.ErrInvalidRequest
	}
	warehouse.ID = id
	if err := uc.validateParentHub(ctx, warehouse); err != nil {
		return dto.WarehouseResponse{}, err
	}
	if err := uc.warehouses.UpdateWarehouseFields(ctx, &warehouse, req.IsDropOff, req.LocationFields()); err != nil {
		return dto.WarehouseResponse{}, err
	}
	return warehouseResponse(warehouse), nil
}

func warehouseInput(req dto.WarehouseReq) (domain.Warehouse, error) {
	name, address := strings.TrimSpace(req.WarehouseName), strings.TrimSpace(req.Address)
	if !validCatalogText(name) || !validCatalogText(address) ||
		utf8.RuneCountInString(req.AddressNote) > 500 || utf8.RuneCountInString(req.RegionCode) > 64 {
		return domain.Warehouse{}, apperror.ErrInvalidRequest
	}
	if (req.Latitude == nil) != (req.Longitude == nil) ||
		(req.Latitude != nil && !(math.Abs(*req.Latitude) <= 90 && math.Abs(*req.Longitude) <= 180)) {
		return domain.Warehouse{}, apperror.ErrInvalidRequest
	}
	kind := req.WarehouseType
	if kind == "" {
		kind = "BRANCH"
	}
	if kind != "BRANCH" && kind != "HUB" {
		return domain.Warehouse{}, apperror.ErrInvalidRequest
	}
	return domain.Warehouse{Name: name, Address: address, Latitude: req.Latitude, Longitude: req.Longitude,
		AddressNote: req.AddressNote, WarehouseType: kind, RegionCode: req.RegionCode, ParentHubID: req.ParentHubID}, nil
}

func (uc *WarehouseUsecase) validateParentHub(ctx context.Context, warehouse domain.Warehouse) error {
	if warehouse.ParentHubID == nil {
		return nil
	}
	parentID := *warehouse.ParentHubID
	if !validID(parentID) || parentID == warehouse.ID {
		return apperror.ErrInvalidRequest
	}
	_, err := uc.warehouses.GetWarehouseByID(ctx, parentID)
	if errors.Is(err, apperror.ErrResourceNotFound) {
		return apperror.ErrInvalidRequest
	}
	return err
}

func warehouseSummary(warehouse domain.Warehouse) dto.WarehouseSummary {
	return dto.WarehouseSummary{WarehouseID: warehouse.ID, WarehouseName: warehouse.Name,
		Latitude: warehouse.Latitude, Longitude: warehouse.Longitude, AddressNote: warehouse.AddressNote,
		WarehouseType: warehouse.WarehouseType, RegionCode: warehouse.RegionCode, ParentHubID: warehouse.ParentHubID}
}

func warehouseResponse(warehouse domain.Warehouse) dto.WarehouseResponse {
	return dto.WarehouseResponse{
		WarehouseSummary: warehouseSummary(warehouse), Address: warehouse.Address, IsDropOff: warehouse.IsDropOff,
	}
}

func (uc *WarehouseUsecase) ListWarehouseStaff(ctx context.Context, actor Actor, warehouseID int) ([]int, error) {
	if err := requireAdmin(actor); err != nil {
		return nil, err
	}
	if !validID(warehouseID) {
		return nil, apperror.ErrInvalidRequest
	}
	if _, err := uc.warehouses.GetWarehouseByID(ctx, warehouseID); err != nil {
		return nil, err
	}
	ids, err := uc.warehouses.ListWarehouseStaff(ctx, warehouseID)
	if err != nil {
		return nil, err
	}
	if ids == nil {
		return []int{}, nil
	}
	return ids, nil
}

func (uc *WarehouseUsecase) AssignStaff(ctx context.Context, actor Actor, warehouseID int, req dto.AssignStaffReq) error {
	if err := requireAdmin(actor); err != nil {
		return err
	}
	if !validID(warehouseID) || !validID(req.UserID) {
		return apperror.ErrInvalidRequest
	}
	return uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		if _, err := uc.warehouses.GetWarehouseByID(ctx, warehouseID); err != nil {
			return err
		}
		exists, err := uc.warehouses.StaffUserExists(ctx, req.UserID)
		if err != nil {
			return err
		}
		if !exists {
			return apperror.ErrResourceNotFound
		}
		return uc.warehouses.AssignStaff(ctx, domain.WarehouseStaff{WarehouseID: warehouseID, UserID: req.UserID})
	})
}

func (uc *WarehouseUsecase) RemoveStaff(ctx context.Context, actor Actor, warehouseID, userID int) error {
	if err := requireAdmin(actor); err != nil {
		return err
	}
	if !validID(warehouseID) || !validID(userID) {
		return apperror.ErrInvalidRequest
	}
	if _, err := uc.warehouses.GetWarehouseByID(ctx, warehouseID); err != nil {
		return err
	}
	return uc.warehouses.RemoveStaff(ctx, domain.WarehouseStaff{WarehouseID: warehouseID, UserID: userID})
}

// accessibleWarehouse checks the target assignment before looking up the
// warehouse so an unassigned staff member cannot discover its existence.
func (uc *WarehouseUsecase) accessibleWarehouse(ctx context.Context, actor Actor, warehouseID int) (*domain.Warehouse, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, err
	}
	if !validID(warehouseID) {
		return nil, apperror.ErrInvalidRequest
	}
	if actor.Role == RoleStaff {
		assigned, err := uc.warehouses.HasStaff(ctx, warehouseID, actor.UserID)
		if err != nil {
			return nil, err
		}
		if !assigned {
			return nil, apperror.ErrWarehouseAccessDenied
		}
	}
	return uc.warehouses.GetWarehouseByID(ctx, warehouseID)
}

func validCatalogText(value string) bool {
	return value != "" && utf8.ValidString(value) && utf8.RuneCountInString(value) <= 255 && !strings.ContainsRune(value, 0)
}
