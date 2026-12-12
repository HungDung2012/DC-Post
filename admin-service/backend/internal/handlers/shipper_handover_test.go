package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestShipperHandoverProxiesAuthenticatedAssignmentAndRequestKey(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.Method != http.MethodPost || r.URL.Path != "/api/v1/internal/shippers/7/assignments/51/handover-warehouse" ||
			r.Header.Get("X-API-Key") != "warehouse-key" {
			t.Errorf("unexpected owner request: %s %s", r.Method, r.URL)
		}
		var payload struct {
			WarehouseID int    `json:"warehouse_id"`
			Note        string `json:"note"`
			RequestKey  string `json:"request_key"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil || payload.WarehouseID != 12 ||
			payload.Note != "Kiện nguyên vẹn" || payload.RequestKey != "handover-51" {
			t.Errorf("owner payload: %+v, %v", payload, err)
		}
		fmt.Fprint(w, `{"success":true,"data":{"shipment_id":51,"current_status":"IN_TRANSIT","pending_receive_warehouse_id":12}}`)
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	const route = "/shipper/orders/:id/handover-warehouse"
	good := ownerRequest(HandoverShipperOrderToWarehouse, "POST", route, `{"warehouse_id":12,"note":"Kiện nguyên vẹn","request_key":"handover-51","user_id":99}`)
	if good.Code != 200 || !strings.Contains(good.Body.String(), `"pending_receive_warehouse_id":12`) {
		t.Fatalf("status=%d body=%s", good.Code, good.Body)
	}
	bad := ownerRequest(HandoverShipperOrderToWarehouse, "POST", route, `{"warehouse_id":12}`)
	if bad.Code != 400 || calls != 1 {
		t.Fatalf("missing request key: status=%d owner calls=%d", bad.Code, calls)
	}
}

func TestShipperWarehousesIncludesNonDropOffHubs(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.Path != "/api/v1/internal/warehouses" || r.Header.Get("X-API-Key") != "warehouse-key" {
			t.Errorf("unexpected owner request: %s %s", r.Method, r.URL)
		}
		fmt.Fprint(w, `{"success":true,"data":[{"warehouse_id":12,"warehouse_name":"Kho trung chuyển","address":"Hà Nội","warehouse_type":"HUB"}]}`)
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	got := ownerRequest(ShipperWarehouses, "GET", "/shipper/warehouses", "")
	if got.Code != 200 || !strings.Contains(got.Body.String(), "Kho trung chuyển") {
		t.Fatalf("status=%d body=%s", got.Code, got.Body)
	}
}

func TestShipperHandoverPreservesWarehouseTransitionConflict(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusUnprocessableEntity)
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	got := ownerRequest(HandoverShipperOrderToWarehouse, "POST", "/shipper/orders/:id/handover-warehouse", `{"request_key":"handover-51"}`)
	if got.Code != http.StatusUnprocessableEntity {
		t.Fatalf("status=%d body=%s", got.Code, got.Body)
	}
}

func TestShipperOrdersIncludesTransferRoute(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, `{"success":true,"data":{"pagination":{},"summary":{},"items":[{
			"customer":{"shipment":{"trackingCode":"DC51"}},
			"operation":{"shipment_id":51,"tracking_code":"DC51","current_status":"IN_TRANSIT",
				"current_warehouse_id":1,"next_warehouse_id":12,"pending_receive_warehouse_id":12,
				"next_warehouse":{"warehouse_id":12,"warehouse_name":"Kho trung chuyển","address":"Hà Nội"},
				"pending_receive_warehouse":{"warehouse_id":12,"warehouse_name":"Kho trung chuyển"},
				"transfer_legs":[{"leg_id":5,"to_warehouse_name":"Kho trung chuyển","status":"IN_PROGRESS"}]}
		}]}}`)
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	got := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
	if got.Code != 200 {
		t.Fatalf("status=%d body=%s", got.Code, got.Body)
	}
	for _, field := range []string{
		`"current_warehouse_id":1`, `"next_warehouse_id":12`, `"next_warehouse_name":"Kho trung chuyển"`,
		`"next_warehouse_address":"Hà Nội"`, `"pending_receive_warehouse_id":12`,
		`"pending_receive_warehouse_name":"Kho trung chuyển"`, `"transfer_legs":[`, `"to_warehouse_name":"Kho trung chuyển"`,
	} {
		if !strings.Contains(got.Body.String(), field) {
			t.Errorf("missing %s in %s", field, got.Body)
		}
	}
}
