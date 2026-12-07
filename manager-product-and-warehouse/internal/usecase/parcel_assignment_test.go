package usecase

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"encoding/json"
	"errors"
	"strings"
	"testing"
)

type assignmentStore struct{ parcelStore }

func (s *assignmentStore) GetPublicTracking(ctx context.Context, code string) (domain.PublicShipmentTracking, error) {
	row, err := s.GetByTrackingCode(ctx, code)
	if err != nil {
		return domain.PublicShipmentTracking{}, err
	}
	status, err := s.GetStatusByID(ctx, row.StatusID)
	if err != nil {
		return domain.PublicShipmentTracking{}, err
	}
	return domain.PublicShipmentTracking{TrackingCode: code, CurrentStatus: status.Code}, nil
}

func TestParcelAssignmentAndPrivateTracking(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	owner := int64(9000000000)
	store := &assignmentStore{parcelStore: parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 1, TrackingCode: "CP-42", SourceType: domain.ShipmentSourceCustomerParcel, ExternalCustomerID: &owner, StatusID: 2}}}}
	uc := NewShipmentUsecase(store, nil, nil, nil, tx)
	for _, id := range []int{7, 7, 8} {
		got, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: id})
		if err != nil || got.ShipperUserID == nil || *got.ShipperUserID != id || got.ExternalCustomerID == nil || *got.ExternalCustomerID != owner || !store.locked {
			t.Fatalf("assignment %+v %v", got, err)
		}
	}
	if len(store.events) != 0 || store.shipment.StatusID != 2 {
		t.Fatal("assignment changed business state")
	}
	private, err := uc.GetInternalTracking(t.Context(), "CP-42")
	if err != nil || private.ShipperUserID == nil || *private.ShipperUserID != 8 {
		t.Fatalf("private %+v %v", private, err)
	}
	public, err := uc.GetPublicTracking(t.Context(), "CP-42")
	body, _ := json.Marshal(public)
	if err != nil || strings.Contains(string(body), "shipper") || strings.Contains(string(body), "customer_id") {
		t.Fatalf("public leaks: %s %v", body, err)
	}
	for _, id := range []int{0, -1, 2147483648} {
		if _, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: id}); !errors.Is(err, apperror.ErrInvalidRequest) {
			t.Fatalf("invalid ID %d: %v", id, err)
		}
	}
	for _, status := range []int{4, 5, 7} {
		store.shipment.StatusID = status
		if _, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 9}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
			t.Fatalf("terminal %d: %v", status, err)
		}
	}
	store.shipment.SourceType = domain.ShipmentSourceOrder
	if _, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 9}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatalf("ORDER: %v", err)
	}
	if _, err := uc.AssignCustomerParcelShipper(t.Context(), "missing", dto.AssignCustomerParcelShipperReq{ShipperUserID: 9}); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("missing: %v", err)
	}
}
