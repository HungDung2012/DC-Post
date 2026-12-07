package usecase

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"strings"
	"unicode/utf8"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func (uc *ShipmentUsecase) SubmitCustomerParcel(ctx context.Context, key string, req dto.CustomerParcelSubmitReq) (dto.CustomerParcelOperationResp, error) {
	req.TrackingCode = strings.TrimSpace(req.TrackingCode)
	key = strings.TrimSpace(key)
	if !validParcelTrackingCode(req.TrackingCode) || !validParcelKey(key) {
		return dto.CustomerParcelOperationResp{}, apperror.ErrInvalidRequest
	}
	if req.CreationChannel == "" {
		req.CreationChannel = "ONLINE"
	}
	if (req.CreationChannel != "ONLINE" && req.CreationChannel != "COUNTER") || req.ExternalCustomerID < 0 ||
		(req.CreationChannel == "ONLINE" && req.ExternalCustomerID == 0) {
		return dto.CustomerParcelOperationResp{}, apperror.ErrInvalidRequest
	}
	items, err := normalizeParcelItems(req.Items)
	if err != nil {
		return dto.CustomerParcelOperationResp{}, err
	}
	req.Items = items
	hashRequest := req
	if hashRequest.CreationChannel == "ONLINE" {
		// Preserve hashes recorded before the optional channel field existed.
		hashRequest.CreationChannel = ""
	}
	hash, err := parcelPayloadHash(hashRequest)
	if err != nil {
		return dto.CustomerParcelOperationResp{}, apperror.ErrInvalidRequest
	}
	record := domain.ShipmentIdempotencyRecord{
		OperationType: domain.OperationSubmit, TrackingCode: req.TrackingCode, IdempotencyKey: key,
		PayloadHash: hash, Outcome: domain.OutcomeConfirmed,
	}
	err = uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		existing, err := uc.shipments.GetSubmissionByKeyForUpdate(ctx, key)
		if err == nil {
			if existing.TrackingCode != req.TrackingCode || existing.PayloadHash != hash {
				return apperror.ErrDuplicateCode
			}
			record = *existing
			return nil
		}
		if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}
		// The tracking code is also unique across different keys and shipment sources.
		if _, err = uc.shipments.GetByTrackingCode(ctx, req.TrackingCode); err == nil {
			return apperror.ErrDuplicateCode
		} else if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}

		if err := uc.validateParcelSubmission(ctx, req); err != nil {
			return err
		}
		status, err := uc.shipments.GetStatusByCode(ctx, domain.ShipmentStatusCreated)
		if err != nil {
			return err
		}
		shipment := domain.Shipment{
			TrackingCode: req.TrackingCode, SourceType: domain.ShipmentSourceCustomerParcel,
			PickupMethod:       req.PickupMethod,
			DropOffWarehouseID: req.DropOffWarehouseID, CurrentWarehouseID: req.DropOffWarehouseID, StatusID: status.ID,
		}
		if req.ExternalCustomerID > 0 {
			shipment.ExternalCustomerID = &req.ExternalCustomerID
		}
		if err := uc.shipments.Create(ctx, &shipment); err != nil {
			return err
		}
		itemsJSON, err := json.Marshal(items)
		if err != nil {
			return err
		}
		detail := domain.CustomerParcelDetail{
			ShipmentID: shipment.ID,
			SenderName: req.SenderName, SenderPhone: req.SenderPhone, SenderAddress: req.SenderAddress,
			RecipientName: req.RecipientName, RecipientPhone: req.RecipientPhone, RecipientAddress: req.RecipientAddress,
			WeightKg: req.WeightKg, LengthCm: req.LengthCm, WidthCm: req.WidthCm, HeightCm: req.HeightCm,
			Note: req.Note, ItemsJSON: itemsJSON,
		}
		if err := uc.shipments.CreateParcelDetail(ctx, &detail); err != nil {
			return err
		}
		event := domain.ShipmentTrackingEvent{ShipmentID: shipment.ID, StatusID: status.ID, WarehouseID: shipment.CurrentWarehouseID}
		if err := uc.shipments.CreateTrackingEvent(ctx, &event); err != nil {
			return err
		}
		return uc.shipments.CreateIdempotencyRecord(ctx, &record)
	})
	if err != nil {
		return dto.CustomerParcelOperationResp{}, err
	}
	return parcelOperationResponse(record), nil
}

func (uc *ShipmentUsecase) validateParcelSubmission(ctx context.Context, req dto.CustomerParcelSubmitReq) error {
	if !validParcelContact(req.SenderName, 255) ||
		!validParcelContact(req.RecipientName, 255) ||
		!validParcelContact(req.SenderPhone, 50) || !validParcelContact(req.RecipientPhone, 50) ||
		!validParcelText(req.SenderAddress) || strings.TrimSpace(req.SenderAddress) == "" ||
		!validParcelText(req.RecipientAddress) || strings.TrimSpace(req.RecipientAddress) == "" ||
		!validParcelText(req.Note) || req.WeightKg < 0 || req.WeightKg > 9999999.999 ||
		req.LengthCm < 0 || req.LengthCm > 99999999.99 || req.WidthCm < 0 || req.WidthCm > 99999999.99 ||
		req.HeightCm < 0 || req.HeightCm > 99999999.99 {
		return apperror.ErrInvalidRequest
	}
	switch req.PickupMethod {
	case domain.PickupMethodHomePickup:
		if req.DropOffWarehouseID != nil {
			return apperror.ErrInvalidRequest
		}
	case domain.PickupMethodDropOff:
		if req.DropOffWarehouseID == nil || !validID(*req.DropOffWarehouseID) {
			return apperror.ErrInvalidRequest
		}
		warehouse, err := uc.warehouses.GetWarehouseByID(ctx, *req.DropOffWarehouseID)
		if errors.Is(err, apperror.ErrResourceNotFound) {
			return apperror.ErrInvalidRequest
		}
		if err != nil {
			return err
		}
		if !warehouse.IsDropOff {
			return apperror.ErrInvalidRequest
		}
	default:
		return apperror.ErrInvalidRequest
	}
	return nil
}

func (uc *ShipmentUsecase) LookupCustomerParcel(ctx context.Context, code string) (dto.CustomerParcelLookupResp, error) {
	code = strings.TrimSpace(code)
	if !validParcelTrackingCode(code) {
		return dto.CustomerParcelLookupResp{}, apperror.ErrInvalidRequest
	}
	shipment, err := uc.shipments.GetByTrackingCode(ctx, code)
	if errors.Is(err, apperror.ErrResourceNotFound) {
		return dto.CustomerParcelLookupResp{Status: "NOT_FOUND", TrackingCode: code}, nil
	}
	if err != nil {
		return dto.CustomerParcelLookupResp{}, err
	}
	if shipment.SourceType != domain.ShipmentSourceCustomerParcel {
		return dto.CustomerParcelLookupResp{Status: "NOT_FOUND", TrackingCode: code}, nil
	}
	status, err := uc.shipments.GetStatusByID(ctx, shipment.StatusID)
	if err != nil {
		return dto.CustomerParcelLookupResp{}, err
	}
	return dto.CustomerParcelLookupResp{
		Status: "FOUND", TrackingCode: code, ShipmentID: shipment.ID, CurrentStatus: status.Code, UpdatedAt: &shipment.UpdatedAt,
	}, nil
}

func (uc *ShipmentUsecase) CancelCustomerParcel(ctx context.Context, code, key string, req dto.CustomerParcelCancelReq) (dto.CustomerParcelOperationResp, error) {
	code, key = strings.TrimSpace(code), strings.TrimSpace(key)
	if !validParcelTrackingCode(code) || !validParcelKey(key) || !validParcelText(req.Reason) {
		return dto.CustomerParcelOperationResp{}, apperror.ErrInvalidRequest
	}
	hash, err := parcelPayloadHash(req)
	if err != nil {
		return dto.CustomerParcelOperationResp{}, apperror.ErrInvalidRequest
	}
	record := domain.ShipmentIdempotencyRecord{
		OperationType: domain.OperationCancel, TrackingCode: code, IdempotencyKey: key, PayloadHash: hash,
		Outcome: domain.OutcomeRejected,
	}
	err = uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		shipment, lockErr := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
		if lockErr != nil && !errors.Is(lockErr, apperror.ErrResourceNotFound) {
			return lockErr
		}
		existing, err := uc.shipments.GetIdempotencyRecord(ctx, domain.OperationCancel, code, key)
		if err == nil {
			if existing.PayloadHash != hash {
				return apperror.ErrDuplicateCode
			}
			record = *existing
			return nil
		}
		if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}
		switch {
		case shipment == nil || shipment.SourceType != domain.ShipmentSourceCustomerParcel:
			record.Reason = "PARCEL_NOT_FOUND"
		default:
			current, err := uc.shipments.GetStatusByID(ctx, shipment.StatusID)
			if err != nil {
				return err
			}
			if current.Code != domain.ShipmentStatusCreated {
				record.Reason = "SHIPMENT_NOT_CREATED"
				break
			}
			cancelled, err := uc.shipments.GetStatusByCode(ctx, domain.ShipmentStatusCancelled)
			if err != nil {
				return err
			}
			shipment.StatusID = cancelled.ID
			if err := uc.shipments.Update(ctx, shipment); err != nil {
				return err
			}
			event := domain.ShipmentTrackingEvent{ShipmentID: shipment.ID, StatusID: cancelled.ID, WarehouseID: shipment.CurrentWarehouseID}
			if err := uc.shipments.CreateTrackingEvent(ctx, &event); err != nil {
				return err
			}
			record.Outcome = domain.OutcomeConfirmed
		}
		return uc.shipments.CreateIdempotencyRecord(ctx, &record)
	})
	// Missing parcels have no row to lock. Resolve concurrent inserts of the
	// same cancellation request after the losing transaction rolls back.
	if errors.Is(err, apperror.ErrDuplicateCode) {
		existing, lookupErr := uc.shipments.GetIdempotencyRecord(ctx, domain.OperationCancel, code, key)
		if lookupErr == nil && existing.PayloadHash == hash {
			return parcelOperationResponse(*existing), nil
		}
		if lookupErr != nil && !errors.Is(lookupErr, apperror.ErrResourceNotFound) {
			return dto.CustomerParcelOperationResp{}, lookupErr
		}
	}
	if err != nil {
		return dto.CustomerParcelOperationResp{}, err
	}
	return parcelOperationResponse(record), nil
}

func (uc *ShipmentUsecase) LookupCancellation(ctx context.Context, code, key string) (dto.CancellationLookupResp, error) {
	code, key = strings.TrimSpace(code), strings.TrimSpace(key)
	if !validParcelTrackingCode(code) || !validParcelKey(key) {
		return dto.CancellationLookupResp{}, apperror.ErrInvalidRequest
	}
	record, err := uc.shipments.GetIdempotencyRecord(ctx, domain.OperationCancel, code, key)
	if errors.Is(err, apperror.ErrResourceNotFound) {
		return dto.CancellationLookupResp{Status: "NOT_FOUND", TrackingCode: code, RequestKey: key}, nil
	}
	if err != nil {
		return dto.CancellationLookupResp{}, err
	}
	return dto.CancellationLookupResp(parcelOperationResponse(*record)), nil
}

func (uc *ShipmentUsecase) GetInternalTracking(ctx context.Context, code string) (dto.InternalShipmentTrackingResponse, error) {
	var result dto.InternalShipmentTrackingResponse
	code = strings.TrimSpace(code)
	if code == "" {
		return result, apperror.ErrInvalidRequest
	}
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		shipment, err := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
		if err != nil {
			return err
		}
		result, err = uc.internalTracking(ctx, shipment)
		return err
	})
	return result, err
}

func (uc *ShipmentUsecase) internalTracking(ctx context.Context, shipment *domain.Shipment) (dto.InternalShipmentTrackingResponse, error) {
	public, err := uc.GetPublicTracking(ctx, shipment.TrackingCode)
	result := dto.InternalShipmentTrackingResponse{PublicShipmentTrackingResponse: public, SourceType: shipment.SourceType}
	if shipment.SourceType == domain.ShipmentSourceCustomerParcel {
		result.ExternalCustomerID = shipment.ExternalCustomerID
		result.ShipperUserID = shipment.ShipperID
	}
	return result, err
}

// The authenticated Admin bridge validates the foreign active shipper identity.
// CUSTOMER_PARCEL shipper IDs belong to Admin; ORDER keeps its local user checks.
func (uc *ShipmentUsecase) AssignCustomerParcelShipper(ctx context.Context, code string, req dto.AssignCustomerParcelShipperReq) (dto.InternalShipmentTrackingResponse, error) {
	var result dto.InternalShipmentTrackingResponse
	code = strings.TrimSpace(code)
	if code == "" || !validID(req.ShipperUserID) {
		return result, apperror.ErrInvalidRequest
	}
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		shipment, err := uc.shipments.GetByTrackingCodeForUpdate(ctx, code)
		if err != nil {
			return err
		}
		if shipment.SourceType != domain.ShipmentSourceCustomerParcel {
			return apperror.ErrInvalidStatusTransition
		}
		status, err := uc.shipments.GetStatusByID(ctx, shipment.StatusID)
		if err != nil {
			return err
		}
		switch status.Code {
		case "DELIVERED", "RETURNED", "CANCELLED":
			return apperror.ErrInvalidStatusTransition
		}
		if shipment.ShipperID == nil || *shipment.ShipperID != req.ShipperUserID {
			shipment.ShipperID = &req.ShipperUserID
			if err := uc.shipments.Update(ctx, shipment); err != nil {
				return err
			}
		}
		result, err = uc.internalTracking(ctx, shipment)
		return err
	})
	return result, err
}

func parcelOperationResponse(record domain.ShipmentIdempotencyRecord) dto.CustomerParcelOperationResp {
	return dto.CustomerParcelOperationResp{Status: record.Outcome, TrackingCode: record.TrackingCode, RequestKey: record.IdempotencyKey, Reason: record.Reason}
}

func parcelPayloadHash(payload any) (string, error) {
	data, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}
	hash := sha256.Sum256(data)
	return hex.EncodeToString(hash[:]), nil
}

func normalizeParcelItems(items []json.RawMessage) ([]json.RawMessage, error) {
	normalized := make([]json.RawMessage, 0, len(items))
	for _, item := range items {
		decoder := json.NewDecoder(bytes.NewReader(item))
		decoder.UseNumber()
		var object map[string]any
		if !json.Valid(item) || decoder.Decode(&object) != nil || object == nil {
			return nil, apperror.ErrInvalidRequest
		}
		data, err := json.Marshal(object)
		if err != nil {
			return nil, apperror.ErrInvalidRequest
		}
		normalized = append(normalized, data)
	}
	return normalized, nil
}

func validParcelText(value string) bool {
	return utf8.ValidString(value) && !strings.ContainsRune(value, 0)
}

func validParcelContact(value string, maxRunes int) bool {
	return validParcelText(value) && strings.TrimSpace(value) != "" && utf8.RuneCountInString(value) <= maxRunes
}

func validParcelTrackingCode(code string) bool {
	return validCatalogText(code) && validParcelPathSegment(code)
}

func validParcelKey(key string) bool {
	return key != "" && validParcelText(key) && utf8.RuneCountInString(key) <= 128 && validParcelPathSegment(key)
}

func validParcelPathSegment(value string) bool {
	return value != "." && value != ".." && !strings.ContainsAny(value, "/\\")
}
