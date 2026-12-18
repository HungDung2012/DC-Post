package usecase

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func (uc *ShipmentUsecase) ListTransferWarehouses(ctx context.Context) ([]dto.WarehouseSummary, error) {
	warehouses, err := uc.transferWarehouses(ctx)
	if err != nil {
		return nil, err
	}
	result := make([]dto.WarehouseSummary, 0, len(warehouses))
	for _, wh := range warehouses {
		result = append(result, transferWarehouseSummary(wh))
	}
	return result, nil
}

func (uc *ShipmentUsecase) transferWarehouses(ctx context.Context) ([]domain.Warehouse, error) {
	if uc.warehouses == nil {
		return nil, owner.ErrUnavailable
	}
	var warehouses []domain.Warehouse
	for {
		rows, total, err := uc.warehouses.ListWarehouses(ctx, domain.Page{Limit: 100, Offset: len(warehouses)})
		if err != nil {
			return nil, err
		}
		warehouses = append(warehouses, rows...)
		if len(rows) == 0 || len(warehouses) >= total {
			return warehouses, nil
		}
	}
}

func (uc *ShipmentUsecase) PlanShipmentRoute(ctx context.Context, actor Actor, shipmentID int) (*Operation, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, err
	}
	if !validID(shipmentID) {
		return nil, apperror.ErrInvalidRequest
	}
	store, ok := uc.shipments.(domain.ShipmentTransferRepository)
	if !ok {
		return nil, owner.ErrUnavailable
	}
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.shipments.GetByIDForUpdate(ctx, shipmentID)
		if err != nil {
			return err
		}
		status, err := uc.shipments.GetStatusByID(ctx, s.StatusID)
		if err != nil {
			return err
		}
		if (status.Code != domain.ShipmentStatusCreated && status.Code != domain.ShipmentStatusInTransit) ||
			s.PendingReceiveWarehouseID != nil || atDestinationWarehouse(s) {
			return apperror.ErrInvalidStatusTransition
		}
		if err := uc.planShipmentRoute(ctx, store, s, nil); err != nil {
			return err
		}
		if err := uc.shipments.Update(ctx, s); err != nil {
			return err
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}

func atDestinationWarehouse(s *domain.Shipment) bool {
	return s.NextWarehouseID == nil && s.CurrentWarehouseID != nil && s.DestinationWarehouseID != nil &&
		*s.CurrentWarehouseID == *s.DestinationWarehouseID
}

func (uc *ShipmentUsecase) planShipmentRoute(ctx context.Context, store domain.ShipmentTransferRepository, s *domain.Shipment, customer *owner.Snapshot) error {
	if customer == nil {
		if uc.customer == nil {
			return owner.ErrUnavailable
		}
		parcel, err := uc.customer.Get(ctx, s.TrackingCode)
		if err != nil {
			return err
		}
		customer = &parcel.Shipment
	}
	warehouses, err := uc.transferWarehouses(ctx)
	if err != nil {
		return err
	}
	origin := s.CurrentWarehouseID
	if origin == nil && customer.PickupMethod == domain.PickupMethodDropOff {
		origin = customer.DropOffWarehouseID
	}
	if origin == nil {
		if wh := SelectNearestWarehouse(warehouses, customer.Sender.Lat, customer.Sender.Lng, customer.Sender.Address); wh != nil {
			origin = &wh.ID
		}
	}
	dest := SelectNearestWarehouse(warehouses, customer.Recipient.Lat, customer.Recipient.Lng, customer.Recipient.Address)
	if origin == nil || dest == nil {
		return apperror.ErrResourceNotFound
	}
	path, err := PlanTransferRoute(warehouses, *origin, dest.ID)
	if err != nil {
		return err
	}
	legs, err := store.ListTransferLegs(ctx, s.ID)
	if err != nil {
		return err
	}
	planned := BuildTransferLegs(s.ID, path, s.CurrentWarehouseID)
	if err := replaceOpenTransferLegs(ctx, store, s.ID, legs, planned); err != nil {
		return err
	}
	s.DestinationWarehouseID = &dest.ID
	s.NextWarehouseID = nil
	if s.CurrentWarehouseID == nil {
		s.NextWarehouseID = origin
	} else if len(path) > 1 {
		s.NextWarehouseID = &path[1]
	}
	return nil
}

func replaceOpenTransferLegs(ctx context.Context, store domain.ShipmentTransferRepository, shipmentID int, existing, tail []domain.ShipmentTransferLeg) error {
	var legs []domain.ShipmentTransferLeg
	sequence := 0
	for _, leg := range existing {
		if leg.Status == domain.LegCompleted {
			legs = append(legs, leg)
			sequence = leg.SequenceNo
		}
	}
	for _, leg := range tail {
		sequence++
		leg.SequenceNo = sequence
		legs = append(legs, leg)
	}
	return store.ReplaceTransferLegs(ctx, shipmentID, legs)
}

func (uc *ShipmentUsecase) HandoverAssignmentToWarehouse(ctx context.Context, staffID, shipmentID int, req dto.WarehouseTransferRequest) (*Operation, error) {
	if !validID(staffID) || !validID(shipmentID) || (req.WarehouseID != 0 && !validID(req.WarehouseID)) || !validTransferRequest(req) {
		return nil, apperror.ErrInvalidRequest
	}
	if err := uc.requireShipper(ctx, staffID); err != nil {
		return nil, err
	}
	return uc.applyWarehouseMovement(ctx, domain.OperationHandover, Actor{UserID: staffID}, shipmentID, req,
		func(ctx context.Context, store domain.ShipmentTransferRepository, s *domain.Shipment, status string, event *domain.ShipmentTrackingEvent) error {
			if s.PendingReceiveWarehouseID != nil {
				return apperror.ErrInvalidStatusTransition
			}
			target := req.WarehouseID
			if s.NextWarehouseID != nil {
				if target == 0 {
					target = *s.NextWarehouseID
				}
				if target != *s.NextWarehouseID {
					return apperror.ErrInvalidStatusTransition
				}
			} else if atDestinationWarehouse(s) && status != domain.ShipmentStatusDeliveryFailed {
				return apperror.ErrInvalidStatusTransition
			}
			if status == domain.ShipmentStatusInTransit && s.CurrentWarehouseID != nil && target == *s.CurrentWarehouseID {
				return apperror.ErrInvalidStatusTransition
			}
			if !validID(target) {
				return apperror.ErrInvalidRequest
			}
			wh, err := uc.warehouses.GetWarehouseByID(ctx, target)
			if err != nil {
				return err
			}
			if s.DestinationWarehouseID != nil {
				legs, err := store.ListTransferLegs(ctx, s.ID)
				if err != nil {
					return err
				}
				if leg := matchingTransferLeg(legs, s.CurrentWarehouseID, target); leg != nil {
					leg.Status, leg.ShipperID = domain.LegInProgress, &staffID
					if err := store.UpdateTransferLeg(ctx, leg); err != nil {
						return err
					}
				}
			}
			s.PendingReceiveWarehouseID = &target
			event.WarehouseID = &target
			event.Note = "Shipper bàn giao đến kho " + wh.Name + " — chờ kho tiếp nhận"
			return nil
		})
}

func (uc *ShipmentUsecase) ReceiveShipmentAtWarehouse(ctx context.Context, actor Actor, shipmentID int, req dto.WarehouseTransferRequest) (*Operation, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, err
	}
	if !validID(shipmentID) || !validID(req.WarehouseID) || !validTransferRequest(req) {
		return nil, apperror.ErrInvalidRequest
	}
	return uc.applyWarehouseMovement(ctx, domain.OperationReceive, actor, shipmentID, req,
		func(ctx context.Context, store domain.ShipmentTransferRepository, s *domain.Shipment, status string, event *domain.ShipmentTrackingEvent) error {
			target := req.WarehouseID
			var customer *owner.Snapshot
			if s.PendingReceiveWarehouseID == nil {
				if status != domain.ShipmentStatusCreated {
					return apperror.ErrInvalidStatusTransition
				}
				if uc.customer == nil {
					return owner.ErrUnavailable
				}
				parcel, err := uc.customer.Get(ctx, s.TrackingCode)
				if err != nil {
					return err
				}
				customer = &parcel.Shipment
				expected := customer.DropOffWarehouseID
				if expected == nil {
					expected = s.CurrentWarehouseID
				}
				if customer.PickupMethod != domain.PickupMethodDropOff || expected == nil || target != *expected {
					return apperror.ErrInvalidStatusTransition
				}
			} else if *s.PendingReceiveWarehouseID != target {
				return apperror.ErrInvalidStatusTransition
			}
			wh, err := uc.warehouses.GetWarehouseByID(ctx, target)
			if err != nil {
				return err
			}
			if s.DestinationWarehouseID == nil {
				if err := uc.planShipmentRoute(ctx, store, s, customer); err != nil {
					return err
				}
			}
			event.WarehouseID = &target
			event.Note = "Đã tiếp nhận tại kho " + wh.Name
			return nil
		})
}

type warehouseMovement func(context.Context, domain.ShipmentTransferRepository, *domain.Shipment, string, *domain.ShipmentTrackingEvent) error

func routeBlocksStatus(s *domain.Shipment, status string) bool {
	if s.PendingReceiveWarehouseID != nil {
		return true
	}
	return s.NextWarehouseID != nil && (status == domain.ShipmentStatusOutForDelivery ||
		status == domain.ShipmentStatusDelivered || status == domain.ShipmentStatusDeliveryFailed)
}

func (uc *ShipmentUsecase) applyWarehouseMovement(ctx context.Context, operation string, actor Actor, shipmentID int, req dto.WarehouseTransferRequest, move warehouseMovement) (*Operation, error) {
	store, ok := uc.shipments.(domain.ShipmentTransferRepository)
	if !ok || uc.warehouses == nil {
		return nil, owner.ErrUnavailable
	}
	actorKey := strconv.Itoa(actor.UserID)
	hash, _ := parcelPayloadHash(struct {
		Actor   int
		Request dto.WarehouseTransferRequest
	}{actor.UserID, req})
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		if operation == domain.OperationReceive {
			if err := checkStaffWarehouse(ctx, uc.warehouses, actor, req.WarehouseID); err != nil {
				return err
			}
		}
		s, err := uc.shipments.GetByIDForUpdate(ctx, shipmentID)
		if err != nil {
			return err
		}
		record, err := uc.shipments.GetIdempotencyRecord(ctx, operation, s.TrackingCode, req.RequestKey)
		if err == nil {
			if operation == domain.OperationHandover && record.Reason != actorKey && (s.ShipperID == nil || *s.ShipperID != actor.UserID) {
				return apperror.ErrForbidden
			}
			if record.PayloadHash != hash {
				return apperror.ErrDuplicateCode
			}
			result, err = uc.operation(ctx, s)
			return err
		}
		if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}
		if operation == domain.OperationHandover && (s.ShipperID == nil || *s.ShipperID != actor.UserID) {
			return apperror.ErrForbidden
		}
		current, err := uc.shipments.GetStatusByID(ctx, s.StatusID)
		if err != nil {
			return err
		}
		if terminal(current.Code) || current.Code == domain.ShipmentStatusOutForDelivery {
			return apperror.ErrInvalidStatusTransition
		}
		transit, err := uc.shipments.GetStatusByCode(ctx, domain.ShipmentStatusInTransit)
		if err != nil {
			return err
		}
		event := domain.ShipmentTrackingEvent{
			ShipmentID: s.ID, StatusID: transit.ID, ScannedBy: actor.UserID,
			FromWarehouseID: s.CurrentWarehouseID, AssignedShipperID: s.ShipperID,
		}
		if err := move(ctx, store, s, current.Code, &event); err != nil {
			return err
		}
		if note := strings.TrimSpace(req.Note); note != "" {
			event.Note += " — " + note
		}
		if err := uc.shipments.CreateTrackingEvent(ctx, &event); err != nil {
			return err
		}
		if operation == domain.OperationReceive {
			if err := uc.finishWarehouseReceipt(ctx, store, s, event); err != nil {
				return err
			}
		}
		s.StatusID = transit.ID
		if err := uc.shipments.Update(ctx, s); err != nil {
			return err
		}
		record = &domain.ShipmentIdempotencyRecord{
			OperationType: operation, TrackingCode: s.TrackingCode, IdempotencyKey: req.RequestKey,
			PayloadHash: hash, Outcome: domain.OutcomeConfirmed, Reason: actorKey,
		}
		if err := uc.shipments.CreateIdempotencyRecord(ctx, record); err != nil {
			return err
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}

func validTransferRequest(req dto.WarehouseTransferRequest) bool {
	return validParcelKey(req.RequestKey) && utf8.ValidString(req.Note) &&
		!strings.ContainsRune(req.Note, 0) && utf8.RuneCountInString(req.Note) <= 500
}

func matchingTransferLeg(legs []domain.ShipmentTransferLeg, from *int, to int) *domain.ShipmentTransferLeg {
	if from == nil {
		return nil
	}
	for i := range legs {
		leg := &legs[i]
		if leg.Status != domain.LegCompleted && leg.FromWarehouseID != nil && *leg.FromWarehouseID == *from &&
			leg.ToWarehouseID != nil && *leg.ToWarehouseID == to {
			return leg
		}
	}
	return nil
}

func (uc *ShipmentUsecase) finishWarehouseReceipt(ctx context.Context, store domain.ShipmentTransferRepository, s *domain.Shipment, event domain.ShipmentTrackingEvent) error {
	target := *event.WarehouseID
	legs, err := store.ListTransferLegs(ctx, s.ID)
	if err != nil {
		return err
	}
	if leg := matchingTransferLeg(legs, s.CurrentWarehouseID, target); leg != nil {
		leg.Status, leg.CompletedAt, leg.ShipperID = domain.LegCompleted, &event.ScannedAt, s.ShipperID
		if err := store.UpdateTransferLeg(ctx, leg); err != nil {
			return err
		}
	} else if s.NextWarehouseID != nil && *s.NextWarehouseID != target && (s.CurrentWarehouseID == nil || *s.CurrentWarehouseID != target) ||
		s.NextWarehouseID == nil && *s.DestinationWarehouseID != target {
		warehouses, err := uc.transferWarehouses(ctx)
		if err != nil {
			return err
		}
		path, err := PlanTransferRoute(warehouses, target, *s.DestinationWarehouseID)
		if err != nil {
			return err
		}
		tail := BuildTransferLegs(s.ID, path, &target)
		if s.CurrentWarehouseID != nil && *s.CurrentWarehouseID != target {
			actual := domain.ShipmentTransferLeg{
				ShipmentID: s.ID, LegType: domain.LegWarehouseTransfer, FromWarehouseID: s.CurrentWarehouseID,
				ToWarehouseID: &target, Status: domain.LegCompleted, ShipperID: s.ShipperID, CompletedAt: &event.ScannedAt,
			}
			tail = append([]domain.ShipmentTransferLeg{actual}, tail...)
		}
		if err := replaceOpenTransferLegs(ctx, store, s.ID, legs, tail); err != nil {
			return err
		}
		legs = tail
	}

	s.CurrentWarehouseID = &target
	s.PendingReceiveWarehouseID, s.NextWarehouseID = nil, nil
	if target != *s.DestinationWarehouseID {
		for _, leg := range legs {
			if leg.Status == domain.LegPlanned && leg.FromWarehouseID != nil && *leg.FromWarehouseID == target {
				s.NextWarehouseID = leg.ToWarehouseID
				break
			}
		}
	}
	assignments, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if !ok {
		return owner.ErrUnavailable
	}
	if err := assignments.CancelPendingOffersForShipment(ctx, s.ID); err != nil {
		return err
	}
	s.ShipperID, s.OfferedShipperID, s.OfferedAt = nil, nil, nil
	s.AssignmentStatus = domain.AssignmentUnassigned
	return nil
}

func transferWarehouseSummary(wh domain.Warehouse) dto.WarehouseSummary {
	summary := warehouseSummary(wh)
	summary.Address = wh.Address
	return summary
}

func (uc *ShipmentUsecase) shipmentRoute(ctx context.Context, s *domain.Shipment) (dto.ShipmentRouteResponse, error) {
	result := dto.ShipmentRouteResponse{
		DestinationWarehouseID: s.DestinationWarehouseID, NextWarehouseID: s.NextWarehouseID,
		PendingReceiveWarehouseID: s.PendingReceiveWarehouseID, TransferLegs: []dto.TransferLegResponse{},
	}
	summaries := make(map[int]*dto.WarehouseSummary)
	warehouse := func(id *int) (*dto.WarehouseSummary, error) {
		if id == nil {
			return nil, nil
		}
		if summary := summaries[*id]; summary != nil {
			return summary, nil
		}
		wh, err := uc.warehouses.GetWarehouseByID(ctx, *id)
		if err != nil {
			return nil, err
		}
		summary := transferWarehouseSummary(*wh)
		summaries[*id] = &summary
		return &summary, nil
	}
	var err error
	if result.NextWarehouse, err = warehouse(s.NextWarehouseID); err != nil {
		return result, err
	}
	if result.PendingReceiveWarehouse, err = warehouse(s.PendingReceiveWarehouseID); err != nil {
		return result, err
	}
	if s.DestinationWarehouseID == nil {
		return result, nil
	}
	store, ok := uc.shipments.(domain.ShipmentTransferRepository)
	if !ok {
		return result, owner.ErrUnavailable
	}
	legs, err := store.ListTransferLegs(ctx, s.ID)
	if err != nil {
		return result, err
	}
	for _, leg := range legs {
		from, err := warehouse(leg.FromWarehouseID)
		if err != nil {
			return result, err
		}
		to, err := warehouse(leg.ToWarehouseID)
		if err != nil {
			return result, err
		}
		response := dto.TransferLegResponse{
			ID: leg.ID, ShipmentID: leg.ShipmentID, SequenceNo: leg.SequenceNo, LegType: leg.LegType,
			FromWarehouseID: leg.FromWarehouseID, ToWarehouseID: leg.ToWarehouseID,
			Status: leg.Status, ShipperID: leg.ShipperID, CreatedAt: leg.CreatedAt, CompletedAt: leg.CompletedAt,
		}
		if from != nil {
			response.FromWarehouseName = from.WarehouseName
		}
		if to != nil {
			response.ToWarehouseName = to.WarehouseName
		}
		result.TransferLegs = append(result.TransferLegs, response)
	}
	return result, nil
}
