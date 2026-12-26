package usecase

import (
	"context"
	"slices"
	"strings"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type WarehouseInventoryParcel struct {
	Customer  owner.Parcel                 `json:"customer"`
	Operation dto.WarehouseParcelOperation `json:"operation"`
}

func (uc *WarehouseUsecase) GetWarehouseInventory(ctx context.Context, actor Actor, warehouseID int, query dto.InventoryListQuery) ([]WarehouseInventoryParcel, int, error) {
	return uc.loadInventory(ctx, query, func(ctx context.Context, pending bool, window *domain.Page) ([]domain.WarehouseParcel, int, error) {
		var rows []domain.WarehouseParcel
		var total int
		var err error
		err = uc.readAccessibleWarehouse(ctx, actor, warehouseID, func(ctx context.Context) error {
			rows, total, err = uc.warehouses.ListWarehouseParcels(ctx, warehouseID, pending, window)
			return err
		})
		return rows, total, err
	})
}

func (uc *WarehouseUsecase) GetAllWarehousesInventory(ctx context.Context, actor Actor, query dto.InventoryListQuery) ([]WarehouseInventoryParcel, int, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, 0, err
	}
	var staffUserID *int
	if actor.Role == RoleStaff {
		id := actor.UserID
		staffUserID = &id
	}
	return uc.loadInventory(ctx, query, func(ctx context.Context, pending bool, window *domain.Page) ([]domain.WarehouseParcel, int, error) {
		return uc.warehouses.ListAccessibleWarehouseParcels(ctx, staffUserID, pending, window)
	})
}

func (uc *WarehouseUsecase) loadInventory(ctx context.Context, query dto.InventoryListQuery, fetch func(context.Context, bool, *domain.Page) ([]domain.WarehouseParcel, int, error)) ([]WarehouseInventoryParcel, int, error) {
	if query.Mode != "" && query.Mode != "stored" && query.Mode != "pending_receive" {
		return nil, 0, apperror.ErrInvalidRequest
	}
	page, err := listPage(query.Page, query.Limit)
	if err != nil {
		return nil, 0, err
	}
	search := strings.ToLower(strings.TrimSpace(query.Search))
	window := &page
	if search != "" {
		// Names come from Customer. Apply the search before paginating its matches.
		window = nil
	}
	rows, total, err := fetch(ctx, query.Mode == "pending_receive", window)
	if err != nil {
		return nil, 0, err
	}
	if len(rows) > 0 && uc.customer == nil {
		return nil, 0, owner.ErrUnavailable
	}
	result := make([]WarehouseInventoryParcel, 0, min(page.Limit, len(rows)))
	matches := 0
	for batch := range slices.Chunk(rows, 100) {
		codes := make([]string, 0, len(batch))
		for _, row := range batch {
			codes = append(codes, row.TrackingCode)
		}
		parcels, err := batchCustomerParcels(ctx, uc.customer, codes)
		if err != nil {
			return nil, 0, err
		}
		for _, row := range batch {
			parcel, ok := parcels[row.TrackingCode]
			if !ok {
				return nil, 0, owner.ErrUnavailable
			}
			if search != "" && !matchesWarehouseParcel(parcel.Shipment, search) {
				continue
			}
			if search == "" || (matches >= page.Offset && len(result) < page.Limit) {
				result = append(result, WarehouseInventoryParcel{Customer: parcel, Operation: dto.WarehouseParcelOperation{
					ShipmentID: row.ID, TrackingCode: row.TrackingCode, CurrentStatus: row.StatusCode,
					CurrentWarehouseID: row.CurrentWarehouseID, CurrentWarehouseName: row.CurrentWarehouseName,
					NextWarehouseID: row.NextWarehouseID, NextWarehouseName: row.NextWarehouseName,
					PendingReceiveWarehouseID: row.PendingReceiveWarehouseID, PendingReceiveWarehouseName: row.PendingReceiveWarehouseName,
					ShipperID: row.ShipperID, AssignmentStatus: row.AssignmentStatus, UpdatedAt: row.UpdatedAt,
				}})
			}
			matches++
		}
	}
	if search != "" {
		total = matches
	}
	return result, total, nil
}

func matchesWarehouseParcel(shipment owner.Snapshot, search string) bool {
	if strings.Contains(strings.ToLower(shipment.TrackingCode), search) || strings.Contains(strings.ToLower(shipment.Recipient.Name), search) {
		return true
	}
	for _, item := range shipment.Items {
		if strings.Contains(strings.ToLower(item.Name), search) {
			return true
		}
	}
	return false
}

func (uc *WarehouseUsecase) ListWarehouseEvents(ctx context.Context, actor Actor, warehouseID int, query dto.WarehouseEventQuery) ([]dto.WarehouseEvent, int, error) {
	filter, err := parseWarehouseEventFilter(query)
	if err != nil {
		return nil, 0, err
	}
	var rows []domain.WarehouseEvent
	var total int
	err = uc.readAccessibleWarehouse(ctx, actor, warehouseID, func(ctx context.Context) error {
		rows, total, err = uc.warehouses.ListWarehouseEvents(ctx, warehouseID, filter)
		return err
	})
	if err != nil {
		return nil, 0, err
	}
	return mapWarehouseEvents(rows), total, nil
}

func (uc *WarehouseUsecase) ListAllWarehouseEvents(ctx context.Context, actor Actor, query dto.WarehouseEventQuery) ([]dto.WarehouseEvent, int, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, 0, err
	}
	filter, err := parseWarehouseEventFilter(query)
	if err != nil {
		return nil, 0, err
	}
	var staffUserID *int
	if actor.Role == RoleStaff {
		id := actor.UserID
		staffUserID = &id
	}
	rows, total, err := uc.warehouses.ListAccessibleWarehouseEvents(ctx, staffUserID, filter)
	if err != nil {
		return nil, 0, err
	}
	return mapWarehouseEvents(rows), total, nil
}

func parseWarehouseEventFilter(query dto.WarehouseEventQuery) (domain.WarehouseEventFilter, error) {
	page, err := listPage(query.Page, query.Limit)
	if err != nil {
		return domain.WarehouseEventFilter{}, err
	}
	filter := domain.WarehouseEventFilter{Page: page, TrackingCode: strings.TrimSpace(query.TrackingCode)}
	if strings.ContainsRune(filter.TrackingCode, 0) {
		return domain.WarehouseEventFilter{}, apperror.ErrInvalidRequest
	}
	// Date filters use the warehouse's Vietnam calendar day.
	vietnam := time.FixedZone("UTC+7", 7*60*60)
	if query.FromDate != "" {
		from, err := time.ParseInLocation(time.DateOnly, query.FromDate, vietnam)
		if err != nil {
			return domain.WarehouseEventFilter{}, apperror.ErrInvalidRequest
		}
		filter.From = &from
	}
	if query.ToDate != "" {
		to, err := time.ParseInLocation(time.DateOnly, query.ToDate, vietnam)
		if err != nil {
			return domain.WarehouseEventFilter{}, apperror.ErrInvalidRequest
		}
		before := to.AddDate(0, 0, 1)
		filter.Before = &before
	}
	if filter.From != nil && filter.Before != nil && !filter.From.Before(*filter.Before) {
		return domain.WarehouseEventFilter{}, apperror.ErrInvalidRequest
	}
	return filter, nil
}

func mapWarehouseEvents(rows []domain.WarehouseEvent) []dto.WarehouseEvent {
	result := make([]dto.WarehouseEvent, 0, len(rows))
	for _, row := range rows {
		result = append(result, dto.WarehouseEvent{
			EventID: row.ID, ShipmentID: row.ShipmentID, TrackingCode: row.TrackingCode,
			WarehouseID: row.WarehouseID, WarehouseName: row.WarehouseName, FromWarehouseID: row.FromWarehouseID,
			StatusCode: row.StatusCode, StatusName: row.StatusName, ScannedBy: row.ScannedBy,
			AssignedShipperID: row.AssignedShipperID, Note: row.Note, ScannedAt: row.ScannedAt,
		})
	}
	return result
}

func (uc *WarehouseUsecase) readAccessibleWarehouse(ctx context.Context, actor Actor, warehouseID int, read func(context.Context) error) error {
	scopedRead := func(ctx context.Context) error {
		if _, err := uc.accessibleWarehouse(ctx, actor, warehouseID); err != nil {
			return err
		}
		return read(ctx)
	}
	if actor.Role == RoleStaff {
		return uc.tx.WithTransaction(ctx, scopedRead)
	}
	return scopedRead(ctx)
}
