package usecase

import (
	"context"
	"errors"
	"strconv"
	"strings"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type ShipmentStore interface {
	domain.ShipmentRepository
	GetByID(ctx context.Context, id int) (*domain.Shipment, error)
}

type ShipmentUsecase struct {
	customer   *owner.Customer
	staff      *owner.StaffClient
	shipments  ShipmentStore
	warehouses WarehouseIdentityStore
	tx         domain.TxManager
}

func NewShipmentUsecase(shipments ShipmentStore, warehouses WarehouseIdentityStore, tx domain.TxManager) *ShipmentUsecase {
	return &ShipmentUsecase{shipments: shipments, warehouses: warehouses, tx: tx}
}

func (uc *ShipmentUsecase) ScanTrackingEvent(ctx context.Context, actor Actor, id int, req dto.ScanTrackingEventReq) (dto.TrackingEventResponse, error) {
	var result dto.TrackingEventResponse
	if err := requireWarehouseRole(actor); err != nil {
		return result, err
	}
	if !validID(id) || !validParcelKey(req.RequestKey) || !validStatus(req.StatusCode) || req.StatusCode == "CANCELLED" || (req.StatusCode == "DELIVERY_FAILED" && strings.TrimSpace(req.Note) == "") {
		return result, apperror.ErrInvalidRequest
	}
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		shipment, err := uc.shipments.GetByIDForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if actor.Role == RoleStaff {
			if shipment.CurrentWarehouseID == nil {
				return apperror.ErrWarehouseAccessDenied
			}
			if err = checkStaffWarehouse(ctx, uc.warehouses, actor, *shipment.CurrentWarehouseID); err != nil {
				return err
			}
		}
		for _, id := range []*int{req.WarehouseID, req.FromWarehouseID} {
			if id != nil {
				if !validID(*id) {
					return apperror.ErrInvalidRequest
				}
				if _, err = uc.warehouses.GetWarehouseByID(ctx, *id); err != nil {
					return err
				}
				if err = checkStaffWarehouse(ctx, uc.warehouses, actor, *id); err != nil {
					return err
				}
			}
		}
		hash, _ := parcelPayloadHash(struct {
			Actor   int
			Request dto.ScanTrackingEventReq
		}{actor.UserID, req})
		record, err := uc.shipments.GetIdempotencyRecord(ctx, "SCAN", shipment.TrackingCode, req.RequestKey)
		if err == nil {
			if record.PayloadHash != hash {
				return apperror.ErrDuplicateCode
			}
			events, err := uc.shipments.ListTrackingEvents(ctx, id)
			if err != nil {
				return err
			}
			for _, event := range events {
				if event.ID == 0 {
					continue
				}
				status, err := uc.shipments.GetStatusByID(ctx, event.StatusID)
				if err != nil {
					return err
				}
				if strconv.Itoa(event.ID) == record.Reason {
					result = trackingEventResponse(event, *status)
					return nil
				}
			}
			return apperror.ErrInvalidStatusTransition
		}
		if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}
		if routeBlocksStatus(shipment, req.StatusCode) || (shipment.DestinationWarehouseID != nil && req.WarehouseID != nil &&
			(shipment.CurrentWarehouseID == nil || *shipment.CurrentWarehouseID != *req.WarehouseID)) {
			return apperror.ErrInvalidStatusTransition
		}
		current, err := uc.shipments.GetStatusByID(ctx, shipment.StatusID)
		if err != nil {
			return err
		}
		if !allowedTransition(current.Code, req.StatusCode) && !(current.Code == "IN_TRANSIT" && req.StatusCode == "IN_TRANSIT") {
			return apperror.ErrInvalidStatusTransition
		}
		next, err := uc.shipments.GetStatusByCode(ctx, req.StatusCode)
		if err != nil {
			return err
		}
		event := domain.ShipmentTrackingEvent{ShipmentID: id, StatusID: next.ID, WarehouseID: req.WarehouseID, FromWarehouseID: req.FromWarehouseID, ScannedBy: actor.UserID, Note: req.Note, AssignedShipperID: shipment.ShipperID}
		if err = uc.shipments.CreateTrackingEvent(ctx, &event); err != nil {
			return err
		}
		shipment.StatusID = next.ID
		if req.WarehouseID != nil {
			shipment.CurrentWarehouseID = req.WarehouseID
		}
		if req.StatusCode == "DELIVERED" {
			shipment.DeliveredAt = &event.ScannedAt
		}
		if terminal(next.Code) {
			if err := uc.closePendingAssignment(ctx, shipment); err != nil {
				return err
			}
		}
		if err = uc.shipments.Update(ctx, shipment); err != nil {
			return err
		}
		if err = uc.shipments.CreateIdempotencyRecord(ctx, &domain.ShipmentIdempotencyRecord{OperationType: "SCAN", TrackingCode: shipment.TrackingCode, IdempotencyKey: req.RequestKey, PayloadHash: hash, Outcome: domain.OutcomeConfirmed, Reason: strconv.Itoa(event.ID)}); err != nil {
			return err
		}
		result = trackingEventResponse(event, *next)
		return nil
	})
	return result, err
}

func (uc *ShipmentUsecase) GetPublicTracking(ctx context.Context, code string) (dto.PublicShipmentTrackingResponse, error) {
	code = strings.TrimSpace(code)
	if !validCatalogText(code) {
		return dto.PublicShipmentTrackingResponse{}, apperror.ErrInvalidRequest
	}
	tracking, err := uc.shipments.GetPublicTracking(ctx, code)
	if err != nil {
		return dto.PublicShipmentTrackingResponse{}, err
	}
	result := dto.PublicShipmentTrackingResponse{
		TrackingCode: tracking.TrackingCode, CurrentStatus: tracking.CurrentStatus,
		CurrentStatusName: tracking.CurrentStatusName, UpdatedAt: tracking.UpdatedAt, DeliveredAt: tracking.DeliveredAt,
		Events: make([]dto.PublicTrackingEventResponse, 0, len(tracking.Events)),
	}
	if warehouse := tracking.CurrentWarehouse; warehouse != nil {
		result.CurrentWarehouse = &dto.PublicWarehouseLocation{WarehouseName: warehouse.Name, Address: warehouse.Address}
	}
	for _, event := range tracking.Events {
		if event.AssignmentOnly {
			continue
		}
		var area string
		if warehouse := event.Warehouse; warehouse != nil {
			area = warehouse.Name + ", " + warehouse.Address
		}
		result.Events = append(result.Events, dto.PublicTrackingEventResponse{
			StatusCode: event.StatusCode, StatusName: event.StatusName, Area: area, OccurredAt: event.OccurredAt,
		})
	}
	return result, nil
}

func (uc *ShipmentUsecase) GetShipmentByTrackingCode(ctx context.Context, actor Actor, code string) (dto.ShipmentTrackingResponse, error) {
	var result dto.ShipmentTrackingResponse
	if err := requireWarehouseRole(actor); err != nil {
		return result, err
	}
	code = strings.TrimSpace(code)
	if code == "" {
		return result, apperror.ErrInvalidRequest
	}
	shipment, err := uc.shipments.GetByTrackingCode(ctx, code)
	if err != nil {
		return result, err
	}
	status, err := uc.shipments.GetStatusByID(ctx, shipment.StatusID)
	if err != nil {
		return result, err
	}
	result = dto.ShipmentTrackingResponse{ShipmentID: shipment.ID, TrackingCode: shipment.TrackingCode, CurrentStatus: status.Code, DeliveredAt: shipment.DeliveredAt}
	result.ShipmentRouteResponse, err = uc.shipmentRoute(ctx, shipment)
	if err != nil {
		return dto.ShipmentTrackingResponse{}, err
	}
	if shipment.CurrentWarehouseID != nil {
		warehouse, err := uc.warehouses.GetWarehouseByID(ctx, *shipment.CurrentWarehouseID)
		if err != nil {
			return dto.ShipmentTrackingResponse{}, err
		}
		summary := warehouseSummary(*warehouse)
		result.CurrentWarehouse = &summary
	}
	events, err := uc.shipments.ListTrackingEvents(ctx, shipment.ID)
	if err != nil {
		return dto.ShipmentTrackingResponse{}, err
	}
	result.Events = make([]dto.TrackingEventResponse, 0, len(events))
	statuses := map[int]*domain.ShipmentStatus{status.ID: status}
	for _, event := range events {
		status := statuses[event.StatusID]
		if status == nil {
			status, err = uc.shipments.GetStatusByID(ctx, event.StatusID)
			if err != nil {
				return dto.ShipmentTrackingResponse{}, err
			}
			statuses[event.StatusID] = status
		}
		result.Events = append(result.Events, trackingEventResponse(event, *status))
	}
	return result, nil
}

func trackingEventResponse(e domain.ShipmentTrackingEvent, s domain.ShipmentStatus) dto.TrackingEventResponse {
	return dto.TrackingEventResponse{EventID: e.ID, StatusCode: s.Code, StatusName: s.Name, FromWarehouseID: e.FromWarehouseID,
		WarehouseID: e.WarehouseID, ScannedBy: e.ScannedBy, ScannedAt: e.ScannedAt, Note: e.Note}
}
