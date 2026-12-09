package usecase

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCustomerSummaryUsesCanonicalOwnershipAndHalfOpenCreatedRange(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 70, TrackingCode: "CP-42", StatusID: 2}}}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("customerId") != "9000000000" || r.Header.Get("X-API-Key") != "secret" {
			t.Error("missing canonical owner scope")
		}
		fmt.Fprint(w, `{"items":[{"customerId":9000000000,"shipment":{"trackingCode":"CP-42","createdAt":"2026-12-04T00:00:00.0000001Z"}}],"totalElements":1,"totalPages":1,"page":0,"size":100}`)
	}))
	defer server.Close()
	uc := NewShipmentUsecase(store, nil, tx)
	uc.SetOwners(owner.NewCustomer(server.URL, "secret", server.Client()), nil)
	got, err := uc.GetCustomerShipmentSummary(t.Context(), 9000000000, "2026-12-04T00:00:00.0000001Z", "2026-12-04T00:00:00.0000002Z")
	if err != nil || got.Total != 1 || got.InTransit != 1 {
		t.Fatalf("%+v %v", got, err)
	}
	got, err = uc.GetCustomerShipmentSummary(t.Context(), 9000000000, "2026-12-04T00:00:00Z", "2026-12-04T00:00:00.0000001Z")
	if err != nil || got.Total != 0 {
		t.Fatalf("exclusive before: %+v %v", got, err)
	}
}
func TestCustomerSummaryOwnerFailureCannotReturnLocalCounts(t *testing.T) {
	uc := NewShipmentUsecase(nil, nil, nil)
	if _, err := uc.GetCustomerShipmentSummary(context.Background(), 4, "", ""); !errors.Is(err, owner.ErrUnavailable) {
		t.Fatal(err)
	}
}
func TestCustomerShipmentSummaryRejectsInvalidInput(t *testing.T) {
	uc := NewShipmentUsecase(nil, nil, nil)
	for _, test := range []struct {
		id           int64
		from, before string
	}{{0, "", ""}, {1, "tomorrow", ""}, {1, "2026-12-04T00:00:00Z", "2026-12-04T00:00:00Z"}} {
		if _, err := uc.GetCustomerShipmentSummary(t.Context(), test.id, test.from, test.before); !errors.Is(err, apperror.ErrInvalidRequest) {
			t.Fatal(err)
		}
	}
}
