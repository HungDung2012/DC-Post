package usecase

import (
	"context"
	"strings"
	"unicode/utf8"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func (uc *ShipmentUsecase) AutoAssignCustomerParcel(ctx context.Context, actor Actor, code string) (*Operation, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, err
	}
	code = strings.TrimSpace(code)
	if !validParcelTrackingCode(code) {
		return nil, apperror.ErrInvalidRequest
	}
	store, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if !ok {
		return nil, owner.ErrUnavailable
	}
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
		if err != nil {
			return err
		}
		current, err := uc.assignableStatus(ctx, s)
		if err != nil {
			return err
		}
		if s.AssignmentStatus != domain.AssignmentPending {
			s.ShipperID = nil
			if err := uc.offerNextShipper(ctx, store, s, current); err != nil {
				return err
			}
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}

func (uc *ShipmentUsecase) autoAssignOnSubmission(ctx context.Context, code string) {
	if uc.staff == nil || uc.customer == nil {
		return
	}
	store, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if !ok {
		return
	}
	_ = uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
		if err != nil {
			return err
		}
		current, err := uc.assignableStatus(ctx, s)
		if err != nil {
			return err
		}
		if (s.AssignmentStatus != "" && s.AssignmentStatus != domain.AssignmentUnassigned) || s.ShipperID != nil {
			return nil
		}
		return uc.offerNextShipper(ctx, store, s, current)
	})
}

func (uc *ShipmentUsecase) offerNextShipper(ctx context.Context, store domain.ShipmentAssignmentRepository, s *domain.Shipment, status string) error {
	if uc.staff == nil || uc.customer == nil {
		return owner.ErrUnavailable
	}
	candidates, err := uc.staff.ListShipperCandidates(ctx)
	if err != nil {
		return err
	}
	declinedIDs, err := store.ListDeclinedShipperIDs(ctx, s.ID)
	if err != nil {
		return err
	}
	declined := make(map[int]bool, len(declinedIDs))
	for _, id := range declinedIDs {
		declined[id] = true
	}
	eligible := false
	for _, candidate := range candidates {
		if !declined[candidate.UserID] {
			eligible = true
			break
		}
	}
	if !eligible {
		s.AssignmentStatus = domain.AssignmentManual
		s.OfferedShipperID, s.OfferedAt = nil, nil
		return uc.shipments.Update(ctx, s)
	}

	parcel, err := uc.customer.Get(ctx, s.TrackingCode)
	if err != nil {
		return err
	}
	contact := parcel.Shipment.Recipient
	if status == domain.ShipmentStatusCreated && parcel.Shipment.PickupMethod == domain.PickupMethodHomePickup {
		contact = parcel.Shipment.Sender
	}
	loads, err := store.CountActiveShipperLoads(ctx)
	if err != nil {
		return err
	}
	ranked := RankShipperCandidates(MatchTarget{Lat: contact.Lat, Lng: contact.Lng, Address: contact.Address}, candidates, loads, declined)
	offer := domain.ShipmentAssignmentOffer{ShipmentID: s.ID, ShipperID: ranked[0].UserID, Status: domain.OfferPending}
	if err := store.CreateAssignmentOffer(ctx, &offer); err != nil {
		return err
	}
	s.AssignmentStatus = domain.AssignmentPending
	s.OfferedShipperID, s.OfferedAt = &offer.ShipperID, &offer.OfferedAt
	return uc.shipments.Update(ctx, s)
}

func (uc *ShipmentUsecase) ManualAssignCustomerParcel(ctx context.Context, actor Actor, code string, req dto.AssignCustomerParcelShipperReq) (*Operation, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return nil, err
	}
	code = strings.TrimSpace(code)
	if err := uc.validateManualAssignment(ctx, code, req.ShipperUserID); err != nil {
		return nil, err
	}
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.assignManually(ctx, code, req.ShipperUserID)
		if err != nil {
			return err
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}

func (uc *ShipmentUsecase) validateManualAssignment(ctx context.Context, code string, shipperID int) error {
	if !validParcelTrackingCode(code) || !validID(shipperID) {
		return apperror.ErrInvalidRequest
	}
	if err := uc.requireShipper(ctx, shipperID); err != nil {
		return err
	}
	return nil
}

func (uc *ShipmentUsecase) assignManually(ctx context.Context, code string, shipperID int) (*domain.Shipment, error) {
	s, err := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
	if err != nil {
		return nil, err
	}
	if _, err := uc.assignableStatus(ctx, s); err != nil {
		return nil, err
	}
	store, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if ok {
		if err := store.CancelPendingOffersForShipment(ctx, s.ID); err != nil {
			return nil, err
		}
	} else if s.AssignmentStatus == domain.AssignmentPending {
		return nil, owner.ErrUnavailable
	}
	if s.AssignmentStatus == domain.AssignmentAccepted && s.ShipperID != nil && *s.ShipperID == shipperID && s.OfferedShipperID == nil && s.OfferedAt == nil {
		return s, nil
	}
	return s, uc.setAcceptedShipper(ctx, s, shipperID, "Assigned shipper")
}

func (uc *ShipmentUsecase) assignableStatus(ctx context.Context, s *domain.Shipment) (string, error) {
	if s.SourceType != domain.ShipmentSourceCustomerParcel {
		return "", apperror.ErrInvalidStatusTransition
	}
	status, err := uc.shipments.GetStatusByID(ctx, s.StatusID)
	if err != nil {
		return "", err
	}
	if terminal(status.Code) || s.PendingReceiveWarehouseID != nil {
		return "", apperror.ErrInvalidStatusTransition
	}
	return status.Code, nil
}

func (uc *ShipmentUsecase) setAcceptedShipper(ctx context.Context, s *domain.Shipment, shipperID int, note string) error {
	s.ShipperID = &shipperID
	s.AssignmentStatus = domain.AssignmentAccepted
	s.OfferedShipperID, s.OfferedAt = nil, nil
	if err := uc.shipments.Update(ctx, s); err != nil {
		return err
	}
	event := domain.ShipmentTrackingEvent{ShipmentID: s.ID, StatusID: s.StatusID, WarehouseID: s.CurrentWarehouseID, AssignedShipperID: s.ShipperID, Note: note}
	return uc.shipments.CreateTrackingEvent(ctx, &event)
}

func (uc *ShipmentUsecase) AcceptShipperOffer(ctx context.Context, staffID, shipmentID int) (*Operation, error) {
	return uc.respondToShipperOffer(ctx, staffID, shipmentID, domain.OfferAccepted, "")
}

func (uc *ShipmentUsecase) DeclineShipperOffer(ctx context.Context, staffID, shipmentID int, reason string) (*Operation, error) {
	if utf8.RuneCountInString(reason) > 500 {
		return nil, apperror.ErrInvalidRequest
	}
	return uc.respondToShipperOffer(ctx, staffID, shipmentID, domain.OfferDeclined, strings.TrimSpace(reason))
}

func (uc *ShipmentUsecase) respondToShipperOffer(ctx context.Context, staffID, shipmentID int, response, reason string) (*Operation, error) {
	if !validID(staffID) || !validID(shipmentID) {
		return nil, apperror.ErrInvalidRequest
	}
	if err := uc.requireShipper(ctx, staffID); err != nil {
		return nil, err
	}
	store, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if !ok {
		return nil, owner.ErrUnavailable
	}
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.shipments.GetByIDForUpdate(ctx, shipmentID)
		if err != nil {
			return err
		}
		if s.AssignmentStatus != domain.AssignmentPending || s.OfferedShipperID == nil || *s.OfferedShipperID != staffID {
			return apperror.ErrResourceNotFound
		}
		current, err := uc.assignableStatus(ctx, s)
		if err != nil {
			return err
		}
		offer, err := store.GetPendingOfferByShipmentAndShipper(ctx, shipmentID, staffID)
		if err != nil {
			return err
		}
		offer.Status, offer.DeclineReason = response, reason
		if err := store.UpdateAssignmentOffer(ctx, offer); err != nil {
			return err
		}
		if response == domain.OfferAccepted {
			err = uc.setAcceptedShipper(ctx, s, staffID, "Assigned shipper (accepted)")
		} else {
			err = uc.offerNextShipper(ctx, store, s, current)
		}
		if err != nil {
			return err
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}

func (uc *ShipmentUsecase) closePendingAssignment(ctx context.Context, s *domain.Shipment) error {
	if s.AssignmentStatus != domain.AssignmentPending {
		return nil
	}
	store, ok := uc.shipments.(domain.ShipmentAssignmentRepository)
	if !ok {
		return owner.ErrUnavailable
	}
	if err := store.CancelPendingOffersForShipment(ctx, s.ID); err != nil {
		return err
	}
	s.AssignmentStatus = domain.AssignmentUnassigned
	if s.ShipperID != nil {
		s.AssignmentStatus = domain.AssignmentAccepted
	}
	s.OfferedShipperID, s.OfferedAt = nil, nil
	return nil
}
