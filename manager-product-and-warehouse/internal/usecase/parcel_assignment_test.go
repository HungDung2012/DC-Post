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
	tracking := domain.PublicShipmentTracking{TrackingCode: code, CurrentStatus: status.Code}
	for _, event := range s.events {
		status, err := s.GetStatusByID(ctx, event.StatusID)
		if err != nil {
			return domain.PublicShipmentTracking{}, err
		}
		tracking.Events = append(tracking.Events, domain.PublicTrackingEvent{
			StatusCode: status.Code, OccurredAt: event.ScannedAt,
			AssignmentOnly: event.AssignedShipperID != nil && event.ScannedBy == 0,
		})
	}
	return tracking, nil
}

func TestPublicTrackingOmitsAssignmentWithoutHidingStatusScans(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &assignmentStore{}
	uc := NewShipmentUsecase(store, nil, tx)
	attachOwners(t, uc)
	request := parcelRequest()
	request.TrackingCode = "CP-42"
	if _, err := uc.SubmitCustomerParcel(t.Context(), "submit-42", request); err != nil {
		t.Fatal(err)
	}
	if _, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 7}); err != nil {
		t.Fatal(err)
	}
	public, err := uc.GetPublicTracking(t.Context(), "CP-42")
	if err != nil || len(public.Events) != 1 || public.Events[0].StatusCode != "CREATED" || len(store.events) != 2 {
		t.Fatalf("want one public CREATED event and two stored events, got %+v (%v), stored %+v", public.Events, err, store.events)
	}
	for _, key := range []string{"scan-1", "scan-2"} {
		if _, err := uc.ScanTrackingEvent(t.Context(), Actor{UserID: 1, Role: RoleAdmin}, store.shipment.ID, dto.ScanTrackingEventReq{StatusCode: "IN_TRANSIT", RequestKey: key}); err != nil {
			t.Fatal(err)
		}
	}
	public, err = uc.GetPublicTracking(t.Context(), "CP-42")
	if err != nil || len(public.Events) != 3 || public.Events[1].StatusCode != "IN_TRANSIT" || public.Events[2].StatusCode != "IN_TRANSIT" {
		t.Fatalf("want both public scans, got %+v (%v)", public.Events, err)
	}
}

func TestParcelAssignmentAndPrivateTracking(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	owner := int64(9000000000)
	store := &assignmentStore{parcelStore: parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 1, TrackingCode: "CP-42", SourceType: domain.ShipmentSourceCustomerParcel, StatusID: 2}}}}
	uc := NewShipmentUsecase(store, nil, tx)
	attachOwners(t, uc)
	for _, id := range []int{7, 7, 8} {
		got, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: id})
		if err != nil || got.ShipperUserID == nil || *got.ShipperUserID != id || got.ExternalCustomerID == nil || *got.ExternalCustomerID != owner || !store.locked {
			t.Fatalf("assignment %+v %v", got, err)
		}
	}
	if len(store.events) != 2 || store.shipment.StatusID != 2 {
		t.Fatal("assignment must preserve status and retain history")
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
	store.shipment.SourceType = "LEGACY"
	if _, err := uc.AssignCustomerParcelShipper(t.Context(), "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 9}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatalf("ORDER: %v", err)
	}
	if _, err := uc.AssignCustomerParcelShipper(t.Context(), "missing", dto.AssignCustomerParcelShipperReq{ShipperUserID: 9}); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("missing: %v", err)
	}
}
