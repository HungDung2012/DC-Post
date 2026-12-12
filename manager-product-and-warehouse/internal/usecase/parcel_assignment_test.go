package usecase

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

type offerStore struct {
	assignmentStore
	offers []domain.ShipmentAssignmentOffer
}

func (s *offerStore) CreateAssignmentOffer(_ context.Context, offer *domain.ShipmentAssignmentOffer) error {
	offer.ID = len(s.offers) + 1
	s.offers = append(s.offers, *offer)
	return nil
}

func (s *offerStore) GetPendingOfferByShipmentAndShipper(_ context.Context, shipmentID, shipperID int) (*domain.ShipmentAssignmentOffer, error) {
	for _, offer := range s.offers {
		if offer.ShipmentID == shipmentID && offer.ShipperID == shipperID && offer.Status == "PENDING" {
			return &offer, nil
		}
	}
	return nil, apperror.ErrResourceNotFound
}

func (s *offerStore) UpdateAssignmentOffer(_ context.Context, offer *domain.ShipmentAssignmentOffer) error {
	s.offers[offer.ID-1] = *offer
	return nil
}

func (s *offerStore) ListDeclinedShipperIDs(_ context.Context, shipmentID int) ([]int, error) {
	var ids []int
	for _, offer := range s.offers {
		if offer.ShipmentID == shipmentID && offer.Status == "DECLINED" {
			ids = append(ids, offer.ShipperID)
		}
	}
	return ids, nil
}

func (s *offerStore) ListPendingOffersByShipper(_ context.Context, shipperID int) ([]domain.ShipmentAssignmentOffer, error) {
	var offers []domain.ShipmentAssignmentOffer
	for _, offer := range s.offers {
		if offer.ShipperID == shipperID && offer.Status == "PENDING" {
			offers = append(offers, offer)
		}
	}
	return offers, nil
}

func (s *offerStore) CancelPendingOffersForShipment(_ context.Context, shipmentID int) error {
	for i := range s.offers {
		if s.offers[i].ShipmentID == shipmentID && s.offers[i].Status == "PENDING" {
			s.offers[i].Status = "CANCELLED"
		}
	}
	return nil
}

func (s *offerStore) CountActiveShipperLoads(context.Context) (map[int]int, error) {
	return map[int]int{}, nil
}

func TestParcelOfferLifecycle(t *testing.T) {
	for _, outcome := range []string{"accept", "exhaust", "manual"} {
		t.Run(outcome, func(t *testing.T) {
			_, _, _, _, tx := setupUC01()
			store := &offerStore{}
			store.shipment = domain.Shipment{ID: 1, TrackingCode: "CP-42", StatusID: 1, SourceType: domain.ShipmentSourceCustomerParcel}
			uc := NewShipmentUsecase(store, nil, tx)
			canonical := `{"customerId":123,"shipment":{"trackingCode":"CP-42","pickupMethod":"HOME_PICKUP","sender":{"address":"Phường Láng Hạ, Hà Nội"},"recipient":{"address":"Huế"}}}`
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				switch r.URL.Path {
				case "/internal/shippers/candidates":
					if r.Header.Get("X-API-Key") != "staff-key" {
						t.Error("missing staff key")
					}
					fmt.Fprint(w, `{"data":[{"user_id":7,"area":"Phường Láng Hạ"},{"user_id":6,"area":"Huế"},{"user_id":8,"area":"Hà Nội"}]}`)
				case "/api/v1/internal/shipments/by-tracking/CP-42":
					fmt.Fprint(w, canonical)
				case "/api/v1/internal/shipments/batch":
					fmt.Fprintf(w, `{"items":[%s]}`, canonical)
				default:
					fmt.Fprintf(w, `{"user_id":%s,"active":true,"roles":["Shipper"]}`, strings.TrimPrefix(r.URL.Path, "/internal/staff/"))
				}
			}))
			defer server.Close()
			uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", nil), owner.NewStaff(server.URL, "staff-key", nil))
			actor := Actor{UserID: 2, Role: RoleStaff}
			first, err := uc.AutoAssignCustomerParcel(t.Context(), actor, "CP-42")
			if err != nil || first.AssignmentStatus != "PENDING_ACCEPTANCE" || first.OfferedShipperID == nil || *first.OfferedShipperID != 7 || first.ShipperID != nil {
				t.Fatalf("first offer=%+v, err=%v", first, err)
			}
			if _, err := uc.AutoAssignCustomerParcel(t.Context(), actor, "CP-42"); err != nil || len(store.offers) != 1 {
				t.Fatalf("duplicate auto-assign: offers=%+v err=%v", store.offers, err)
			}
			if _, err := uc.AcceptShipperOffer(t.Context(), 8, 1); !errors.Is(err, apperror.ErrResourceNotFound) {
				t.Fatalf("foreign acceptance: %v", err)
			}
			next, err := uc.DeclineShipperOffer(t.Context(), 7, 1, "Ngoài khu vực")
			if err != nil || next.OfferedShipperID == nil || *next.OfferedShipperID != 8 || store.offers[0].Status != "DECLINED" || store.offers[0].DeclineReason != "Ngoài khu vực" {
				t.Fatalf("next=%+v offers=%+v err=%v", next, store.offers, err)
			}
			switch outcome {
			case "accept":
				got, err := uc.AcceptShipperOffer(t.Context(), 8, 1)
				if err != nil || got.AssignmentStatus != "ACCEPTED" || got.ShipperID == nil || *got.ShipperID != 8 || got.OfferedShipperID != nil || store.offers[1].Status != "ACCEPTED" || len(store.events) != 1 || store.events[0].Note != "Assigned shipper (accepted)" {
					t.Fatalf("accept=%+v offers=%+v events=%+v err=%v", got, store.offers, store.events, err)
				}
			case "exhaust":
				got, err := uc.DeclineShipperOffer(t.Context(), 8, 1, "")
				if err != nil || got.OfferedShipperID == nil || *got.OfferedShipperID != 6 {
					t.Fatalf("third offer=%+v err=%v", got, err)
				}
				got, err = uc.DeclineShipperOffer(t.Context(), 6, 1, "")
				if err != nil || got.AssignmentStatus != "MANUAL_REQUIRED" || got.OfferedShipperID != nil || len(store.offers) != 3 {
					t.Fatalf("exhaust=%+v offers=%+v err=%v", got, store.offers, err)
				}
			case "manual":
				got, err := uc.ManualAssignCustomerParcel(t.Context(), actor, "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 7})
				if err != nil || got.AssignmentStatus != "ACCEPTED" || got.ShipperID == nil || *got.ShipperID != 7 || got.OfferedShipperID != nil || store.offers[1].Status != "CANCELLED" || len(store.events) != 1 || store.events[0].Note != "Assigned shipper" {
					t.Fatalf("manual=%+v offers=%+v events=%+v err=%v", got, store.offers, store.events, err)
				}
			}
		})
	}
}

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
	view, err := uc.GetCustomerParcel(t.Context(), Actor{UserID: 1, Role: RoleAdmin}, "CP-42")
	encoded, _ := json.Marshal(view.Operation)
	if err != nil || !strings.Contains(string(encoded), `"assignment_status":"ACCEPTED"`) || !strings.Contains(string(encoded), `"offered_shipper_id":null`) {
		t.Fatalf("manual assignment operation: %s %v", encoded, err)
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

func TestSubmitCustomerParcelAutoAssignsShipper(t *testing.T) {
	canonical := `{"customerId":123,"shipment":{"trackingCode":"CP-AUTO","pickupMethod":"HOME_PICKUP","sender":{"address":"Phường Láng Hạ, Hà Nội"},"recipient":{"address":"Huế"}}}`

	t.Run("offers best shipper automatically on creation and skips replay", func(t *testing.T) {
		_, _, _, _, tx := setupUC01()
		store := &offerStore{}
		uc := NewShipmentUsecase(store, nil, tx)
		candidateCalls := 0
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/internal/shippers/candidates":
				candidateCalls++
				fmt.Fprint(w, `{"data":[{"user_id":7,"area":"Phường Láng Hạ"},{"user_id":8,"area":"Hà Nội"}]}`)
			case "/api/v1/internal/shipments/by-tracking/CP-AUTO":
				fmt.Fprint(w, canonical)
			default:
				http.NotFound(w, r)
			}
		}))
		defer server.Close()
		uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", nil), owner.NewStaff(server.URL, "staff-key", nil))

		req := parcelRequest()
		req.TrackingCode = "CP-AUTO"
		resp, err := uc.SubmitCustomerParcel(t.Context(), "submit-auto-1", req)
		if err != nil || resp.Status != domain.OutcomeConfirmed {
			t.Fatalf("submit failed: resp=%+v err=%v", resp, err)
		}
		if store.shipment.AssignmentStatus != domain.AssignmentPending || store.shipment.OfferedShipperID == nil || *store.shipment.OfferedShipperID != 7 || store.shipment.ShipperID != nil {
			t.Fatalf("expected automatic PENDING_ACCEPTANCE offer to shipper 7, got %+v", store.shipment)
		}
		if len(store.offers) != 1 || store.offers[0].ShipperID != 7 || store.offers[0].Status != domain.OfferPending {
			t.Fatalf("expected 1 pending offer, got %+v", store.offers)
		}

		replay, err := uc.SubmitCustomerParcel(t.Context(), "submit-auto-1", req)
		if err != nil || replay != resp {
			t.Fatalf("replay failed: resp=%+v err=%v", replay, err)
		}
		if candidateCalls != 1 || len(store.offers) != 1 {
			t.Fatalf("replay must not re-run auto-assign: calls=%d offers=%+v", candidateCalls, store.offers)
		}
	})

	t.Run("marks MANUAL_REQUIRED when no shipper candidate exists without failing submission", func(t *testing.T) {
		_, _, _, _, tx := setupUC01()
		store := &offerStore{}
		uc := NewShipmentUsecase(store, nil, tx)
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/internal/shippers/candidates":
				fmt.Fprint(w, `{"data":[]}`)
			case "/api/v1/internal/shipments/by-tracking/CP-AUTO":
				fmt.Fprint(w, canonical)
			default:
				http.NotFound(w, r)
			}
		}))
		defer server.Close()
		uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", nil), owner.NewStaff(server.URL, "staff-key", nil))

		req := parcelRequest()
		req.TrackingCode = "CP-AUTO"
		resp, err := uc.SubmitCustomerParcel(t.Context(), "submit-empty-1", req)
		if err != nil || resp.Status != domain.OutcomeConfirmed {
			t.Fatalf("submit must succeed with 0 shippers: resp=%+v err=%v", resp, err)
		}
		if store.shipment.AssignmentStatus != domain.AssignmentManual || store.shipment.OfferedShipperID != nil {
			t.Fatalf("expected MANUAL_REQUIRED, got %+v", store.shipment)
		}
	})

	t.Run("keeps submission confirmed as UNASSIGNED when staff service is unavailable", func(t *testing.T) {
		_, _, _, _, tx := setupUC01()
		store := &offerStore{}
		uc := NewShipmentUsecase(store, nil, tx)
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			http.Error(w, "unavailable", http.StatusServiceUnavailable)
		}))
		defer server.Close()
		uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", nil), owner.NewStaff(server.URL, "staff-key", nil))

		req := parcelRequest()
		req.TrackingCode = "CP-AUTO"
		resp, err := uc.SubmitCustomerParcel(t.Context(), "submit-down-1", req)
		if err != nil || resp.Status != domain.OutcomeConfirmed {
			t.Fatalf("submit must succeed even if staff service fails: resp=%+v err=%v", resp, err)
		}
		if store.shipment.AssignmentStatus != domain.AssignmentUnassigned || store.shipment.OfferedShipperID != nil || len(store.offers) != 0 {
			t.Fatalf("expected UNASSIGNED fallback, got shipment=%+v offers=%+v", store.shipment, store.offers)
		}
	})
}
