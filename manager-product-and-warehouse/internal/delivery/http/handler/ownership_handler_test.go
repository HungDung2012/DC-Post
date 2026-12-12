package handler_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	delivery "dc-post/manager-product-and-warehouse/internal/delivery/http"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/internal/usecase"
)

type emptyAssignmentStore struct{ usecase.ShipmentStore }

func (emptyAssignmentStore) ListOperations(context.Context, *int) ([]domain.Shipment, error) {
	return nil, nil
}

func (emptyAssignmentStore) ShipperHasHistory(context.Context, int) (bool, error) { return false, nil }

func TestEmptyShipperAssignmentsIncludeJSONSummary(t *testing.T) {
	owners := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/internal/staff/7" {
			t.Errorf("unexpected owner request %s", r.URL)
			w.WriteHeader(http.StatusNotFound)
			return
		}
		fmt.Fprint(w, `{"user_id":7,"active":true,"roles":["Shipper"]}`)
	}))
	defer owners.Close()
	service := usecase.NewShipmentUsecase(emptyAssignmentStore{}, nil, nil)
	service.SetOwners(owner.NewCustomer(owners.URL, "customer-key", owners.Client()), owner.NewStaff(owners.URL, "staff-key", owners.Client()))
	router := delivery.NewRouter(jwtSecret, "internal-secret", handler.NewProductHandler(nil), handler.NewWarehouseHandler(nil), handler.NewShipmentHandler(service))
	req := httptest.NewRequest(http.MethodGet, "/api/v1/internal/shippers/7/assignments", nil)
	req.Header.Set("X-API-Key", "internal-secret")
	w := httptest.NewRecorder()
	router.ServeHTTP(w, req)
	var response struct {
		Data struct {
			Items      json.RawMessage    `json:"items"`
			Pagination usecase.Pagination `json:"pagination"`
			Summary    json.RawMessage    `json:"summary"`
		} `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK ||
		string(response.Data.Items) != "[]" || response.Data.Pagination.Total != 0 || string(response.Data.Summary) != "{}" {
		t.Fatalf("want empty assignments with summary object, got %d %s (%v)", w.Code, w.Body, err)
	}
}

func TestOwnershipRoutesRetireSKUAndFailClosedWithoutCanonicalOwner(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "internal-secret", handler.NewProductHandler(nil), handler.NewWarehouseHandler(nil), handler.NewShipmentHandler(usecase.NewShipmentUsecase(nil, nil, nil)))
	expectResponse(t, request(t, router, "GET", "/api/v1/customer-parcels", "", ""), 401, "ERR_UNAUTHORIZED")
	expectResponse(t, request(t, router, "GET", "/api/v1/customer-parcels", "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	expectResponse(t, request(t, router, "GET", "/api/v1/customer-parcels", "STAFF", ""), 503, "ERR_OWNER_UNAVAILABLE")
	expectResponse(t, request(t, router, "GET", "/api/v1/customer-parcels/CP-1", "ADMIN", ""), 503, "ERR_OWNER_UNAVAILABLE")
	for _, path := range []string{"/api/v1/orders", "/api/v1/shipments", "/api/v1/orders/1/payment/confirm", "/api/v1/refunds/1/status"} {
		expectResponse(t, request(t, router, "POST", path, "ADMIN", `{}`), 404, "ERR_RESOURCE_NOT_FOUND")
	}
}
