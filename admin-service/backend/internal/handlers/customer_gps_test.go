package handlers

import (
	"context"
	"errors"
	"math"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"shipment-admin/backend/internal/models"
)

func TestCustomerGPSPrivacyAndLifecycle(t *testing.T) {
	for _, tc := range []struct {
		name, source, status, owner, assignment string
		want                                    int
		availability                            string
		gps                                     bool
		sharing                                 bool
	}{
		{"available", "CUSTOMER_PARCEL", "IN_TRANSIT", "7", "9", 200, "AVAILABLE", true, true},
		{"stopped", "CUSTOMER_PARCEL", "OUT_FOR_DELIVERY", "7", "9", 200, "NO_LOCATION", true, false},
		{"owner", "CUSTOMER_PARCEL", "IN_TRANSIT", "8", "9", 404, "", false, true},
		{"order", "ORDER", "IN_TRANSIT", "7", "9", 502, "", false, true},
		{"terminal", "CUSTOMER_PARCEL", "DELIVERED", "7", "9", 200, "COMPLETED", false, true},
		{"cancelled", "CUSTOMER_PARCEL", "CANCELLED", "7", "9", 200, "COMPLETED", false, true},
		{"waiting", "CUSTOMER_PARCEL", "CREATED", "7", "9", 200, "NOT_IN_TRANSIT", false, true},
		{"unassigned", "CUSTOMER_PARCEL", "IN_TRANSIT", "7", "null", 200, "NOT_ASSIGNED", false, true},
		{"unknown status", "CUSTOMER_PARCEL", "ALIEN", "7", "9", 502, "", false, true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Header.Get("X-API-Key") != "warehouse" {
					t.Error("missing private key")
				}
				w.Header().Set("Content-Type", "application/json")
				w.Write([]byte(`{"success":true,"data":{"tracking_code":"PARCEL","source_type":"` + tc.source + `","current_status":"` + tc.status + `","external_customer_id":` + tc.owner + `,"shipper_user_id":` + tc.assignment + `,"recipient_phone":"secret"}}`))
			}))
			defer upstream.Close()
			reads := 0
			b := newGPSBridge(upstream.URL, "warehouse", "customer")
			b.active = func(context.Context, int32) (bool, error) { return true, nil }
			b.location = func(context.Context, int32) (*models.ShipperLocation, error) {
				reads++
				return &models.ShipperLocation{IsSharing: tc.sharing, Latitude: 0, Longitude: 10, RecordedAt: time.Now(), ReceivedAt: time.Now()}, nil
			}
			router := gin.New()
			router.GET("/:code", b.customerLocation)
			req := httptest.NewRequest("GET", "/PARCEL?customer_id=7", nil)
			req.Header.Set("X-API-Key", "customer")
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("%d %s", w.Code, w.Body.String())
			}
			if (reads > 0) != tc.gps {
				t.Fatalf("GPS reads=%d", reads)
			}
			if tc.availability != "" && !strings.Contains(w.Body.String(), `"availability":"`+tc.availability+`"`) {
				t.Fatal(w.Body.String())
			}
			if tc.availability == "NO_LOCATION" && !strings.Contains(w.Body.String(), `"location":null`) {
				t.Fatal("stopped shipper coordinates leaked")
			}
			if strings.Contains(w.Body.String(), "secret") || strings.Contains(w.Body.String(), "shipper_user_id") {
				t.Fatal("private fields leaked")
			}
			if w.Header().Get("Cache-Control") != "no-store" {
				t.Fatal("cacheable GPS")
			}
		})
	}
}

func TestCustomerPointRejectsInvalidAndInvertedTimestamps(t *testing.T) {
	now := time.Now()
	for _, point := range []*models.ShipperLocation{
		{IsSharing: true, Latitude: 91, Longitude: 1, RecordedAt: now, ReceivedAt: now},
		{IsSharing: true, Latitude: 1, Longitude: math.NaN(), RecordedAt: now, ReceivedAt: now},
		{IsSharing: true, Latitude: 1, Longitude: 1, RecordedAt: now.Add(time.Second), ReceivedAt: now},
		{IsSharing: true, Latitude: 1, Longitude: 1, RecordedAt: now, ReceivedAt: now.Add(5 * time.Minute)},
	} {
		if validCustomerPoint(point) {
			t.Fatalf("invalid point accepted: %+v", point)
		}
	}
}

func TestCustomerGPSBadUpstreamAndInactiveAssignment(t *testing.T) {
	for _, tc := range []struct {
		name, raw      string
		upstream, want int
		active         bool
		dbError        bool
		availability   string
	}{
		{name: "inactive", raw: `{"tracking_code":"P","source_type":"CUSTOMER_PARCEL","current_status":"IN_TRANSIT","external_customer_id":7,"shipper_user_id":9}`, upstream: 200, want: 200, availability: "NO_LOCATION"},
		{name: "database error", raw: `{"tracking_code":"P","source_type":"CUSTOMER_PARCEL","current_status":"IN_TRANSIT","external_customer_id":7,"shipper_user_id":9}`, upstream: 200, want: 503, dbError: true},
		{name: "echo", raw: `{"tracking_code":"OTHER","source_type":"CUSTOMER_PARCEL","current_status":"IN_TRANSIT","external_customer_id":7,"shipper_user_id":9}`, upstream: 200, want: 502},
		{name: "null owner", raw: `{"tracking_code":"P","source_type":"CUSTOMER_PARCEL","current_status":"IN_TRANSIT","external_customer_id":null}`, upstream: 200, want: 502},
		{name: "malformed", raw: `{"tracking_code":`, upstream: 200, want: 502},
		{name: "error body", raw: `{"recipient_phone":"private"}`, upstream: 500, want: 502},
		{name: "not found", upstream: 404, want: 404},
	} {
		t.Run(tc.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(tc.upstream)
				w.Write([]byte(`{"success":true,"data":` + tc.raw + `}`))
			}))
			defer server.Close()
			b := newGPSBridge(server.URL, "warehouse", "customer")
			b.active = func(context.Context, int32) (bool, error) {
				if tc.dbError {
					return false, errors.New("private database error")
				}
				return tc.active, nil
			}
			b.location = func(context.Context, int32) (*models.ShipperLocation, error) {
				t.Fatal("must not read GPS")
				return nil, nil
			}
			router := gin.New()
			router.GET("/:code", b.customerLocation)
			req := httptest.NewRequest("GET", "/P?customer_id=7", nil)
			req.Header.Set("X-API-Key", "customer")
			w := httptest.NewRecorder()
			router.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("%d %s", w.Code, w.Body.String())
			}
			if strings.Contains(w.Body.String(), "private") {
				t.Fatal("private error leaked")
			}
			if tc.availability != "" && !strings.Contains(w.Body.String(), tc.availability) {
				t.Fatal(w.Body.String())
			}
		})
	}
}

func TestAssignmentValidatesBeforeWarehouseAndProxiesUserID(t *testing.T) {
	calls := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls++
		if r.Method != "PUT" || r.URL.Path != "/api/v1/internal/shipments/submissions/P/shipper" || r.Header.Get("X-API-Key") != "warehouse" {
			t.Error("wrong request")
		}
		raw := make([]byte, 64)
		n, _ := r.Body.Read(raw)
		if string(raw[:n]) != `{"shipper_user_id":9}` {
			t.Error(string(raw[:n]))
		}
		w.Write([]byte(`{"success":true,"data":{"tracking_code":"P","source_type":"CUSTOMER_PARCEL","current_status":"CREATED","external_customer_id":null,"shipper_user_id":9}}`))
	}))
	defer server.Close()
	b := newGPSBridge(server.URL, "warehouse", "customer")
	for _, active := range []bool{false, true} {
		b.active = func(ctx context.Context, id int32) (bool, error) {
			if id != 9 {
				t.Fatal("wrong user ID")
			}
			if _, ok := ctx.Deadline(); !ok {
				t.Fatal("unbounded DB")
			}
			return active, nil
		}
		router := gin.New()
		router.PUT("/:code", b.assign)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, httptest.NewRequest("PUT", "/P", strings.NewReader(`{"shipper_user_id":9}`)))
		if !active && w.Code != 400 || active && w.Code != 200 {
			t.Fatalf("%d %s", w.Code, w.Body.String())
		}
	}
	if calls != 1 {
		t.Fatalf("upstream calls=%d", calls)
	}
}

func TestWarehouseRequiresSuccessEnvelope(t *testing.T) {
	for _, raw := range []string{
		`{"tracking_code":"P","source_type":"CUSTOMER_PARCEL","current_status":"CREATED","external_customer_id":7}`,
		`{"success":false,"data":{"tracking_code":"P"}}`,
		`{"success":true,"data":null}`,
	} {
		server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.Write([]byte(raw)) }))
		b := newGPSBridge(server.URL, "warehouse", "customer")
		_, status := b.warehouse(context.Background(), "GET", "/", nil)
		server.Close()
		if status != 502 {
			t.Fatalf("%s: %d", raw, status)
		}
	}
}

func TestCustomerGPSAuthAndAssignmentValidation(t *testing.T) {
	b := newGPSBridge("http://localhost:1", "warehouse", "customer")
	r := gin.New()
	r.GET("/:code", b.customerLocation)
	r.PUT("/:code", b.assign)
	for _, tc := range []struct {
		method, path, body, key string
		status                  int
	}{
		{"GET", "/P?customer_id=7", "", "", 401},
		{"GET", "/P?customer_id=0", "", "customer", 400},
		{"GET", "/P?customer_id=9223372036854775808", "", "customer", 400},
		{"PUT", "/P", `{}`, "", 400},
		{"PUT", "/P", `{"shipper_user_id":0}`, "", 400},
		{"PUT", "/P", `{"shipper_user_id":2147483648}`, "", 400},
		{"PUT", "/P", `{"shipper_user_id":1.5}`, "", 400},
	} {
		w := httptest.NewRecorder()
		req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
		req.Header.Set("X-API-Key", tc.key)
		req.Header.Set("Content-Type", "application/json")
		r.ServeHTTP(w, req)
		if w.Code != tc.status {
			t.Fatalf("%+v: %d %s", tc, w.Code, w.Body.String())
		}
	}
}
