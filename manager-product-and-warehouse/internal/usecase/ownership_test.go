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
	"reflect"
	"testing"
)

func TestSubmissionPersistsOnlyOperationalFacts(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{}
	uc := NewShipmentUsecase(store, nil, tx)
	req := parcelRequest()
	if _, err := uc.SubmitCustomerParcel(t.Context(), "owner-only", req); err != nil {
		t.Fatal(err)
	}
	if store.shipment.ID == 0 || len(store.events) != 1 {
		t.Fatal("missing operational facts")
	}

	replay, err := uc.SubmitCustomerParcel(t.Context(), "owner-only", req)
	if err != nil || replay.Status != "CONFIRMED" || len(store.events) != 1 {
		t.Fatalf("replay=%+v %v events=%d", replay, err, len(store.events))
	}
}

func TestOperationalModelCannotRepresentCanonicalCustomerReplicas(t *testing.T) {
	model := reflect.TypeOf(domain.Shipment{})
	for _, name := range []string{"ExternalCustomerID", "PickupMethod", "DropOffWarehouseID", "CODAmount", "OrderID", "ItemsJSON", "SenderName"} {
		if _, exists := model.FieldByName(name); exists {
			t.Errorf("canonical/retired field remains: %s", name)
		}
	}
}
func TestGPSIdentityUsesLiveCanonicalOwnerAndFailsClosed(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	shipper := 45
	store := &assignmentStore{parcelStore: parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 70, TrackingCode: "CP-42", SourceType: domain.ShipmentSourceCustomerParcel, StatusID: 2, ShipperID: &shipper}}}}
	uc := NewShipmentUsecase(store, nil, tx)
	if _, err := uc.GetInternalTracking(t.Context(), "CP-42"); !errors.Is(err, owner.ErrUnavailable) {
		t.Fatalf("missing owner must block identity: %v", err)
	}
	attachOwners(t, uc)
	got, err := uc.GetInternalTracking(t.Context(), "CP-42")
	if err != nil || got.ExternalCustomerID == nil || *got.ExternalCustomerID != 9000000000 || got.ShipperUserID == nil || *got.ShipperUserID != shipper {
		t.Fatalf("GPS owner projection: %+v %v", got, err)
	}
}
func TestAssignmentStatusChecksActorTransitionAndReplay(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	shipper := 45
	store := &parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 70, TrackingCode: "CP-42", StatusID: 3, SourceType: domain.ShipmentSourceCustomerParcel, ShipperID: &shipper}}}
	uc := NewShipmentUsecase(store, nil, tx)
	attachOwners(t, uc)
	request := AssignmentStatusRequest{Status: "DELIVERY_FAILED", Note: "Recipient unavailable", RequestKey: "attempt-1"}
	if _, err := uc.UpdateAssignmentStatus(t.Context(), 46, 70, request); !errors.Is(err, apperror.ErrForbidden) {
		t.Fatalf("foreign actor: %v", err)
	}
	noReason := request
	noReason.Note = " "
	if _, err := uc.UpdateAssignmentStatus(t.Context(), shipper, 70, noReason); !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("reason required: %v", err)
	}
	got, err := uc.UpdateAssignmentStatus(t.Context(), shipper, 70, request)
	if err != nil || got.CurrentStatus != "DELIVERY_FAILED" || len(store.events) != 1 || store.events[0].Note != request.Note {
		t.Fatalf("status=%+v %v events=%+v", got, err, store.events)
	}
	if _, err = uc.UpdateAssignmentStatus(t.Context(), shipper, 70, request); err != nil || len(store.events) != 1 {
		t.Fatalf("replay appended event: %v", err)
	}
	request.Note = "Changed"
	if _, err = uc.UpdateAssignmentStatus(t.Context(), shipper, 70, request); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("key reused payload: %v", err)
	}
	request.RequestKey = "bad-transition"
	request.Status = "DELIVERED"
	if _, err = uc.UpdateAssignmentStatus(t.Context(), shipper, 70, request); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatal(err)
	}
}
func TestScanReplayReturnsOriginalEventAmongRepeatedStatusScans(t *testing.T) {
	_, _, stock, _, tx := setupUC01()
	stock.assigned = true
	warehouse := 3
	store := &parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 70, TrackingCode: "CP-42", StatusID: 2, CurrentWarehouseID: &warehouse}}}
	uc := NewShipmentUsecase(store, stock, tx)
	first, second, third := 3, 4, 5
	req := dto.ScanTrackingEventReq{StatusCode: "IN_TRANSIT", WarehouseID: &first, RequestKey: "scan-first"}
	if _, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req); err != nil {
		t.Fatal(err)
	}
	req.WarehouseID = &second
	req.RequestKey = "scan-second"
	original, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req)
	if err != nil {
		t.Fatal(err)
	}
	later := req
	later.WarehouseID = &third
	later.RequestKey = "scan-third"
	if _, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, later); err != nil {
		t.Fatal(err)
	}
	replay, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req)
	if err != nil || replay.EventID != original.EventID || !replay.ScannedAt.Equal(original.ScannedAt) || replay.WarehouseID == nil || *replay.WarehouseID != second || len(store.events) != 3 {
		t.Fatalf("original=%+v replay=%+v err=%v", original, replay, err)
	}
}

type assignmentListStore struct {
	parcelStore
	rows []domain.Shipment
}

func (s *assignmentListStore) ListOperations(_ context.Context, _ *int) ([]domain.Shipment, error) {
	return s.rows, nil
}
func (s *assignmentListStore) ShipperHasHistory(context.Context, int) (bool, error) {
	return len(s.rows) > 0, nil
}
func TestAssignmentListHandlesEmptyAndMoreThan100HistoricalParcels(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == "GET" {
			fmt.Fprint(w, `{"user_id":45,"active":true,"roles":["Shipper"]}`)
			return
		}
		calls++
		var req struct {
			Codes []string `json:"trackingCodes"`
		}
		json.NewDecoder(r.Body).Decode(&req)
		if len(req.Codes) == 0 || len(req.Codes) > 100 {
			t.Errorf("invalid owner batch size %d", len(req.Codes))
			w.WriteHeader(400)
			return
		}
		items := []any{}
		for _, code := range req.Codes {
			items = append(items, map[string]any{"customerId": 7, "shipment": map[string]any{"trackingCode": code}})
		}
		json.NewEncoder(w).Encode(map[string]any{"items": items})
	}))
	defer server.Close()
	store := &assignmentListStore{}
	uc := NewShipmentUsecase(store, nil, nil)
	uc.SetOwners(owner.NewCustomer(server.URL, "secret", server.Client()), owner.NewStaff(server.URL, "secret", server.Client()))
	empty, err := uc.ListAssignments(t.Context(), 45, 1, 10, "", "")
	if err != nil || empty.Pagination.Total != 0 || len(empty.Items) != 0 || calls != 0 {
		t.Fatalf("empty=%+v %v calls=%d", empty, err, calls)
	}
	for i := 0; i < 101; i++ {
		store.rows = append(store.rows, domain.Shipment{ID: i + 1, TrackingCode: fmt.Sprintf("CP-%03d", i), StatusID: 2})
	}
	page, err := uc.ListAssignments(t.Context(), 45, 1, 10, "", "")
	if err != nil || page.Pagination.Total != 101 || len(page.Items) != 10 || calls != 2 || page.Summary["IN_TRANSIT"] != 101 {
		t.Fatalf("page=%+v %v calls=%d", page, err, calls)
	}
}

func TestCanonicalFinancialFieldsPassThroughParcelAndAssignmentResponses(t *testing.T) {
	const canonical = `{"customerId":7,"shipment":{"trackingCode":"CP-001","shippingFee":25000,"shippingPayer":"RECIPIENT","codAmount":150000,"recipientCollectAmount":175000}}`
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/internal/staff/45":
			fmt.Fprint(w, `{"user_id":45,"active":true,"roles":["Shipper"]}`)
		case "/api/v1/internal/shipments/by-tracking/CP-001":
			fmt.Fprint(w, canonical)
		case "/api/v1/internal/shipments":
			fmt.Fprintf(w, `{"items":[%s],"totalElements":1,"totalPages":1,"page":0,"size":10}`, canonical)
		case "/api/v1/internal/shipments/batch":
			fmt.Fprintf(w, `{"items":[%s]}`, canonical)
		default:
			t.Errorf("unexpected owner request %s", r.URL)
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer server.Close()
	shipment := domain.Shipment{ID: 51, TrackingCode: "CP-001", StatusID: 2}
	store := &assignmentListStore{rows: []domain.Shipment{shipment}}
	store.shipment = shipment
	uc := NewShipmentUsecase(store, nil, nil)
	uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", server.Client()), owner.NewStaff(server.URL, "staff-key", server.Client()))

	detail, err := uc.GetCustomerParcel(t.Context(), uc01Admin, "CP-001")
	if err != nil {
		t.Fatal(err)
	}
	parcels, err := uc.ListCustomerParcels(t.Context(), uc01Admin, 1, 10, "")
	if err != nil || len(parcels.Items) != 1 {
		t.Fatalf("parcel list: %+v, %v", parcels, err)
	}
	assignments, err := uc.ListAssignments(t.Context(), 45, 1, 10, "", "")
	if err != nil || len(assignments.Items) != 1 {
		t.Fatalf("assignment list: %+v, %v", assignments, err)
	}
	for name, parcel := range map[string]ComposedParcel{"detail": detail, "parcel list": parcels.Items[0], "assignments": assignments.Items[0]} {
		t.Run(name, func(t *testing.T) {
			body, err := json.Marshal(parcel)
			if err != nil {
				t.Fatal(err)
			}
			var response struct {
				Customer json.RawMessage `json:"customer"`
			}
			if err := json.Unmarshal(body, &response); err != nil {
				t.Fatal(err)
			}
			if string(response.Customer) != canonical {
				t.Fatalf("canonical Customer snapshot changed: %s", response.Customer)
			}
		})
	}
}
