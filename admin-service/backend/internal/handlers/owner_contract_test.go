package handlers

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func ownerRequest(handler gin.HandlerFunc, method, path, body string) *httptest.ResponseRecorder {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	r.Use(func(c *gin.Context) { c.Set("user_id", uint(7)); c.Next() })
	r.Handle(method, path, handler)
	w := httptest.NewRecorder()
	req := httptest.NewRequest(method, strings.ReplaceAll(path, ":id", "51"), strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	r.ServeHTTP(w, req)
	return w
}

func TestAssignmentsUseWarehouseHTTPAndCanonicalContacts(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/v1/internal/shippers/7/assignments" || r.Header.Get("X-API-Key") != "warehouse-key" {
			t.Errorf("unexpected owner request %s key=%q", r.URL, r.Header.Get("X-API-Key"))
		}
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(`{"success":true,"data":{"items":[{"customer":{"customerId":7,"shipment":{"trackingCode":"DC51","sender":{"name":"Sender"},"recipient":{"name":"Canonical receiver"},"parcel":{"weightKg":2.5},"items":[{"name":"Book","quantity":2}],"shippingFee":35000}},"operation":{"shipment_id":51,"tracking_code":"DC51","current_status":"OUT_FOR_DELIVERY"}}],"pagination":{"page":1,"limit":10,"total":1},"summary":{"OUT_FOR_DELIVERY":1}}}`))
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"shipment_id":51`) || !strings.Contains(w.Body.String(), "Canonical receiver") || !strings.Contains(w.Body.String(), `"DELIVERING":1`) || strings.Contains(w.Body.String(), "order_id") {
		t.Fatalf("status=%d body=%s", w.Code, w.Body)
	}
}

func TestShipperOrdersReturnsCanonicalPayerAndCollectionAmounts(t *testing.T) {
	for _, tc := range []struct {
		name, fields, wantPayer string
		wantCOD, wantCollect    float64
	}{
		{"canonical total", `,"shippingPayer":"RECIPIENT","codAmount":150000,"recipientCollectAmount":175000`, "RECIPIENT", 150000, 175000},
		{"canonical zero wins", `,"shippingPayer":"RECIPIENT","codAmount":150000,"recipientCollectAmount":0`, "RECIPIENT", 150000, 0},
		{"derive recipient total", `,"shippingPayer":"RECIPIENT","codAmount":150000`, "RECIPIENT", 150000, 175000},
		{"derive sender total", `,"shippingPayer":"SENDER","codAmount":150000`, "SENDER", 150000, 150000},
		{"legacy response", "", "SENDER", 0, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				fmt.Fprintf(w, `{"success":true,"data":{"items":[{"customer":{"shipment":{"trackingCode":"DC51","shippingFee":25000%s}},"operation":{"shipment_id":51,"tracking_code":"DC51","current_status":"OUT_FOR_DELIVERY"}}],"pagination":{"page":1,"limit":10,"total":1},"summary":{"OUT_FOR_DELIVERY":1}}}`, tc.fields)
			}))
			defer server.Close()
			t.Setenv("WAREHOUSE_BASE_URL", server.URL)
			t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
			w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
			var response struct {
				Data []struct {
					ShippingPayer          string   `json:"shipping_payer"`
					CodAmount              *float64 `json:"cod_amount"`
					RecipientCollectAmount *float64 `json:"recipient_collect_amount"`
				} `json:"data"`
			}
			if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK || len(response.Data) != 1 {
				t.Fatalf("status=%d body=%s error=%v", w.Code, w.Body, err)
			}
			row := response.Data[0]
			if row.ShippingPayer != tc.wantPayer || row.CodAmount == nil || *row.CodAmount != tc.wantCOD ||
				row.RecipientCollectAmount == nil || *row.RecipientCollectAmount != tc.wantCollect {
				t.Fatalf("want payer=%s COD=%v collect=%v, got %s", tc.wantPayer, tc.wantCOD, tc.wantCollect, w.Body)
			}
		})
	}
}

func TestShipperOrdersAcceptsEmptyWarehouseAssignments(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"success":true,"data":{"items":[],"pagination":{"page":1,"limit":10,"total":0},"summary":{}}}`))
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
	var response struct {
		Data       json.RawMessage `json:"data"`
		Pagination struct {
			Total int `json:"total"`
		} `json:"pagination"`
		Summary json.RawMessage `json:"summary"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK ||
		string(response.Data) != "[]" || response.Pagination.Total != 0 || string(response.Summary) != "{}" {
		t.Fatalf("want empty assignment list, got %d %s (%v)", w.Code, w.Body, err)
	}
}

func TestShipperOrdersReturnsCanonicalContactLocations(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		fmt.Fprint(w, `{"success":true,"data":{"items":[{"customer":{"shipment":{"trackingCode":"DC51",
			"sender":{"latitude":0,"longitude":105.8542,"addressNote":"Tầng 2"},
			"recipient":{"latitude":21.0285,"longitude":0,"addressNote":"Cổng bên phải"}}},
			"operation":{"shipment_id":51,"tracking_code":"DC51","current_status":"OUT_FOR_DELIVERY"}}],
			"pagination":{"page":1,"limit":10,"total":1},"summary":{"OUT_FOR_DELIVERY":1}}}`)
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
	var response struct {
		Data []map[string]any `json:"data"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &response); err != nil || w.Code != http.StatusOK || len(response.Data) != 1 {
		t.Fatalf("status=%d body=%s error=%v", w.Code, w.Body, err)
	}
	for key, want := range map[string]any{
		"sender_lat": float64(0), "sender_lng": 105.8542, "sender_address_note": "Tầng 2",
		"recipient_lat": 21.0285, "recipient_lng": float64(0), "recipient_address_note": "Cổng bên phải",
	} {
		if response.Data[0][key] != want {
			t.Errorf("%s = %v, want %v", key, response.Data[0][key], want)
		}
	}
}

func TestStatusCommandIsActorScopedMappedAndIdempotent(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]string
		json.NewDecoder(r.Body).Decode(&body)
		if r.Method != "PATCH" || r.URL.Path != "/api/v1/internal/shippers/7/assignments/51/status" || r.Header.Get("X-API-Key") != "warehouse-key" || body["status"] != "DELIVERY_FAILED" || body["request_key"] != "stable-key" || body["note"] != "Absent" {
			t.Errorf("request=%s %s body=%v", r.Method, r.URL, body)
		}
		w.Write([]byte(`{"success":true,"data":{"shipment_id":51,"current_status":"DELIVERY_FAILED"}}`))
	}))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "warehouse-key")
	w := ownerRequest(UpdateShipperOrderStatus, "PATCH", "/shipper/orders/:id/status", `{"status":"FAILED","note":"Absent","request_key":"stable-key"}`)
	if w.Code != 200 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body)
	}
}

func TestOwnerFailureNeverSucceedsOrFallsBackToOperationalSQL(t *testing.T) {
	for _, key := range []string{"", "warehouse-key"} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(503) }))
		t.Setenv("WAREHOUSE_BASE_URL", server.URL)
		t.Setenv("WAREHOUSE_API_KEY", key)
		for _, action := range []struct {
			handler            gin.HandlerFunc
			method, path, body string
		}{{ShipperOrders, "GET", "/shipper/orders", ""}, {UpdateShipperOrderStatus, "PATCH", "/shipper/orders/:id/status", `{"status":"DELIVERED","request_key":"stable-key"}`}} {
			w := ownerRequest(action.handler, action.method, action.path, action.body)
			if w.Code != 503 {
				t.Errorf("key=%q status=%d body=%s", key, w.Code, w.Body)
			}
		}
		server.Close()
	}
}

func TestInternalStaffMissingOrWrongKeyDeniedBeforeDatabase(t *testing.T) {
	for _, configured := range []string{"", "staff-key"} {
		t.Setenv("INTERNAL_STAFF_API_KEY", configured)
		w := ownerRequest(InternalStaff, "GET", "/internal/staff/:id", "")
		if w.Code != 503 && w.Code != 401 {
			t.Fatalf("configured=%q status=%d", configured, w.Code)
		}
	}
}

func TestInternalStaffReturnsOnlyStaffIdentityNotCredentials(t *testing.T) {
	setupRoleHandlerDB(t, true, false, false)
	t.Setenv("INTERNAL_STAFF_API_KEY", "staff-key")
	r := gin.New()
	r.GET("/internal/staff/:id", InternalStaff)
	req := httptest.NewRequest("GET", "/internal/staff/7", nil)
	req.Header.Set("X-API-Key", "staff-key")
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"user_id":7`) || !strings.Contains(w.Body.String(), `"active":true`) || !strings.Contains(w.Body.String(), `"roles":["Shipper","Admin"]`) || strings.Contains(w.Body.String(), "email") || strings.Contains(w.Body.String(), "password") {
		t.Fatalf("status=%d body=%s", w.Code, w.Body)
	}
}

func TestDeleteShipperFailsClosedWhenOwnerUnavailable(t *testing.T) {
	conn := setupRoleHandlerDB(t, false, false, false)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(503) }))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	w := callShipperHandler(DeleteShipper, 99, "")
	if w.Code == 200 || len(conn.writes) != 0 {
		t.Fatalf("status=%d writes=%v", w.Code, conn.writes)
	}
}

func TestReferencePayloadMissingRequiredCountsFailsClosed(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{"success":true,"data":{}}`)) }))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "owner-key")
	_, err := warehouseReferences(httptest.NewRequest("GET", "/", nil).Context(), 7)
	if err == nil {
		t.Fatal("an empty dependency payload must not authorize staff deletion")
	}
}

func TestMalformedAssignmentPayloadFailsClosed(t *testing.T) {
	for _, payload := range []string{`{"success":true,"data":null}`, `{"success":true,"data":{}}`} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(payload)) }))
		t.Setenv("WAREHOUSE_BASE_URL", server.URL)
		t.Setenv("WAREHOUSE_API_KEY", "owner-key")
		w := ownerRequest(ShipperOrders, "GET", "/shipper/orders", "")
		server.Close()
		if w.Code != 503 {
			t.Fatalf("payload=%s status=%d body=%s", payload, w.Code, w.Body)
		}
	}
}

func TestMalformedStatusAcknowledgementDoesNotClaimSuccess(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(`{"success":true,"data":{}}`)) }))
	defer server.Close()
	t.Setenv("WAREHOUSE_BASE_URL", server.URL)
	t.Setenv("WAREHOUSE_API_KEY", "owner-key")
	w := ownerRequest(UpdateShipperOrderStatus, "PATCH", "/shipper/orders/:id/status", `{"status":"DELIVERED","request_key":"stable-key"}`)
	if w.Code != 503 {
		t.Fatalf("status=%d body=%s", w.Code, w.Body)
	}
}

func TestDeleteShipperUsesOneReferenceSnapshot(t *testing.T) {
	for _, open := range []bool{false, true} {
		conn := setupRoleHandlerDB(t, false, false, false)
		calls := 0
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			calls++
			if open {
				w.Write([]byte(`{"success":true,"data":{"open_assignments":1,"has_history":true}}`))
			} else {
				w.Write([]byte(`{"success":true,"data":{"open_assignments":0,"has_history":false}}`))
			}
		}))
		t.Setenv("WAREHOUSE_BASE_URL", server.URL)
		w := callShipperHandler(DeleteShipper, 99, "")
		server.Close()
		if calls != 1 || open && (w.Code == 200 || len(conn.writes) != 0) || !open && w.Code != 200 {
			t.Fatalf("open=%t calls=%d status=%d writes=%v", open, calls, w.Code, conn.writes)
		}
	}
}
