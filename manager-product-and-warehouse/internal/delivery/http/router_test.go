package http

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"github.com/golang-jwt/jwt/v5"
)

func TestWarehouseTransferRoutesRequireAuthentication(t *testing.T) {
	router := NewRouter("jwt-test-secret", "service-key", handler.NewWarehouseHandler(integrationWarehouseService{}), handler.NewShipmentHandler(integrationShipmentService{t: t}))
	for _, tc := range []struct{ method, path string }{
		{"POST", "/api/v1/shipments/70/plan-route"},
		{"POST", "/api/v1/shipments/70/receive-warehouse"},
		{"POST", "/api/v1/internal/shippers/45/assignments/70/handover-warehouse"},
		{"GET", "/api/v1/internal/warehouses"},
	} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, nil))
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("%s %s: got %d, want 401", tc.method, tc.path, rec.Code)
		}
	}
}

func TestRetiredSKURoutesReturnNotFound(t *testing.T) {
	router := NewRouter("jwt-test-secret", "service-key", handler.NewWarehouseHandler(nil), handler.NewShipmentHandler(nil))
	for _, tc := range []struct{ method, path string }{
		{"GET", "/products"}, {"POST", "/products"}, {"GET", "/products/1"}, {"PUT", "/products/1"},
		{"POST", "/inventory/import"}, {"POST", "/inventory/export"}, {"POST", "/inventory/adjust"},
	} {
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, httptest.NewRequest(tc.method, "/api/v1"+tc.path, nil))
		if rec.Code != http.StatusNotFound {
			t.Errorf("%s %s: got %d, want 404", tc.method, tc.path, rec.Code)
		}
	}
}

type integrationTransferService struct {
	integrationShipmentService
}

func (s integrationTransferService) PlanShipmentRoute(_ context.Context, actor usecase.Actor, id int) (*usecase.Operation, error) {
	if actor.Role != usecase.RoleStaff || actor.UserID != 8 || id != 70 {
		s.t.Errorf("plan actor=%+v shipment=%d", actor, id)
	}
	return &usecase.Operation{ShipmentID: id}, nil
}

func (s integrationTransferService) ReceiveShipmentAtWarehouse(_ context.Context, actor usecase.Actor, id int, req dto.WarehouseTransferRequest) (*usecase.Operation, error) {
	if actor.Role != usecase.RoleStaff || actor.UserID != 8 || id != 70 ||
		req.WarehouseID != 2 || req.RequestKey != "receive-1" || req.Note != "Đã nhận" {
		s.t.Errorf("receive actor=%+v shipment=%d request=%+v", actor, id, req)
	}
	return &usecase.Operation{ShipmentID: id, CurrentWarehouseID: &req.WarehouseID}, nil
}

func (s integrationTransferService) HandoverAssignmentToWarehouse(_ context.Context, shipper, id int, req dto.WarehouseTransferRequest) (*usecase.Operation, error) {
	if shipper != 45 || id != 70 || req.WarehouseID != 0 || req.RequestKey != "handover-1" {
		s.t.Errorf("handover shipper=%d shipment=%d request=%+v", shipper, id, req)
	}
	return &usecase.Operation{ShipmentID: id}, nil
}

func (s integrationTransferService) ListTransferWarehouses(context.Context) ([]dto.WarehouseSummary, error) {
	return []dto.WarehouseSummary{{WarehouseID: 2, WarehouseName: "Kho trung chuyển"}}, nil
}

func TestWarehouseTransferRoutesBindAuthenticatedCommands(t *testing.T) {
	const secret, key = "jwt-test-secret", "service-key"
	router := NewRouter(secret, key, handler.NewWarehouseHandler(integrationWarehouseService{}),
		handler.NewShipmentHandler(integrationTransferService{integrationShipmentService{t: t}}))
	token := func(role string) string {
		t.Helper()
		signed, err := jwt.NewWithClaims(jwt.SigningMethodHS256, jwt.MapClaims{
			"user_id": 8, "email": "test@example.test", "role": role, "exp": time.Now().Add(time.Hour).Unix(),
		}).SignedString([]byte(secret))
		if err != nil {
			t.Fatal(err)
		}
		return signed
	}
	staff, customer := token("WarehouseStaff"), token("CUSTOMER")
	for _, tc := range []struct {
		method, path, bearer, apiKey, body, want string
		status                                   int
	}{
		{"POST", "/shipments/70/plan-route", staff, "", "", `"shipment_id":70`, 200},
		{"POST", "/shipments/70/receive-warehouse", staff, "", `{"warehouse_id":2,"request_key":"receive-1","note":"Đã nhận"}`, `"current_warehouse_id":2`, 200},
		{"POST", "/shipments/70/receive-warehouse", customer, "", "", "", 403},
		{"POST", "/internal/shippers/45/assignments/70/handover-warehouse", "", key, `{"request_key":"handover-1"}`, `"shipment_id":70`, 200},
		{"GET", "/internal/warehouses", "", key, "", "Kho trung chuyển", 200},
	} {
		req := httptest.NewRequest(tc.method, "/api/v1"+tc.path, strings.NewReader(tc.body))
		req.Header.Set("Authorization", "Bearer "+tc.bearer)
		req.Header.Set("X-API-Key", tc.apiKey)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != tc.status || !strings.Contains(rec.Body.String(), tc.want) {
			t.Errorf("%s %s: %d %s", tc.method, tc.path, rec.Code, rec.Body)
		}
	}
}

type integrationWarehouseService struct{ handler.WarehouseService }

func (integrationWarehouseService) ListDropOffWarehouses(context.Context) ([]dto.DropOffWarehouseResponse, error) {
	return []dto.DropOffWarehouseResponse{{WarehouseID: 3, WarehouseName: "Central Office"}}, nil
}

type integrationShipmentService struct {
	handler.ShipmentService
	t *testing.T
}

func (s integrationShipmentService) GetPublicTracking(_ context.Context, code string) (dto.PublicShipmentTrackingResponse, error) {
	return dto.PublicShipmentTrackingResponse{TrackingCode: code, CurrentStatus: "IN_TRANSIT"}, nil
}

func (s integrationShipmentService) GetInternalTracking(_ context.Context, code string) (dto.InternalShipmentTrackingResponse, error) {
	return dto.InternalShipmentTrackingResponse{PublicShipmentTrackingResponse: dto.PublicShipmentTrackingResponse{TrackingCode: code, CurrentStatus: "DELIVERED"}}, nil
}

func (s integrationShipmentService) AssignCustomerParcelShipper(_ context.Context, code string, req dto.AssignCustomerParcelShipperReq) (dto.InternalShipmentTrackingResponse, error) {
	return dto.InternalShipmentTrackingResponse{PublicShipmentTrackingResponse: dto.PublicShipmentTrackingResponse{TrackingCode: code}, SourceType: "CUSTOMER_PARCEL", ShipperUserID: &req.ShipperUserID}, nil
}

func (s integrationShipmentService) SubmitCustomerParcel(_ context.Context, key string, req dto.CustomerParcelSubmitReq) (dto.CustomerParcelOperationResp, error) {
	if key != "request-1" || req.TrackingCode != "CP-42" {
		s.t.Errorf("submit handler lost key or tracking code: %q, %q", key, req.TrackingCode)
	}
	return dto.CustomerParcelOperationResp{Status: "CONFIRMED", TrackingCode: req.TrackingCode, RequestKey: key}, nil
}

func (s integrationShipmentService) LookupCustomerParcel(_ context.Context, code string) (dto.CustomerParcelLookupResp, error) {
	return dto.CustomerParcelLookupResp{Status: "NOT_FOUND", TrackingCode: code}, nil
}

func (s integrationShipmentService) CancelCustomerParcel(_ context.Context, code, key string, req dto.CustomerParcelCancelReq) (dto.CustomerParcelOperationResp, error) {
	if code != "CP-42" || key != "request-1" || req.Reason != "customer request" {
		s.t.Errorf("cancel handler lost path, header or body: %q, %q, %+v", code, key, req)
	}
	return dto.CustomerParcelOperationResp{Status: "REJECTED", TrackingCode: code, RequestKey: key}, nil
}

func (s integrationShipmentService) LookupCancellation(_ context.Context, code, key string) (dto.CancellationLookupResp, error) {
	return dto.CancellationLookupResp{Status: "CONFIRMED", TrackingCode: code, RequestKey: key}, nil
}

func (s integrationShipmentService) GetCustomerShipmentSummary(_ context.Context, customerID int64, from, before string) (dto.CustomerDashboardSummaryResp, error) {
	if customerID != 9_000_000_000 || from != "2026-12-04T07:00:00+07:00" || before != "2026-12-05T00:00:00Z" {
		s.t.Errorf("summary handler lost customer or dates: %d, %q, %q", customerID, from, before)
	}
	return dto.CustomerDashboardSummaryResp{CustomerID: customerID, Failed: 2, Total: 2}, nil
}

func TestCustomerIntegrationRoutes(t *testing.T) {
	const key = "customer-integration-test-key"
	router := NewRouter("jwt-test-secret", key, handler.NewWarehouseHandler(integrationWarehouseService{}),
		handler.NewShipmentHandler(integrationShipmentService{t: t}))
	for _, test := range []struct {
		method, path, body string
		wantCode           int
		wantBody           string
	}{
		{"GET", "/public/warehouses/drop-off", "", 200, `"warehouse_name":"Central Office"`},
		{"GET", "/public/shipments/tracking/CP-42", "", 200, `"current_status":"IN_TRANSIT"`},
		{"POST", "/internal/shipments/submissions", `{"tracking_code":"CP-42"}`, 200, `"request_key":"request-1"`},
		{"GET", "/internal/shipments/submissions/CP-42", "", 200, `"status":"NOT_FOUND"`},
		{"POST", "/internal/shipments/submissions/CP-42/cancel", `{"reason":"customer request"}`, 200, `"status":"REJECTED"`},
		{"GET", "/internal/shipments/submissions/CP-42/cancellations/request-1", "", 200, `"request_key":"request-1"`},
		{"GET", "/internal/shipments/tracking/CP-42", "", 200, `"current_status":"DELIVERED"`},
		{"PUT", "/internal/shipments/submissions/CP-42/shipper", `{"shipper_user_id":7}`, 200, `"shipper_user_id":7`},
		{"PUT", "/internal/shipments/submissions/CP-42/shipper", `null`, 400, `"code":"ERR_INVALID_REQUEST"`},
		{"PUT", "/internal/shipments/submissions/CP-42/shipper", `{"shipper_user_id":1.5}`, 400, `"code":"ERR_INVALID_REQUEST"`},
		{"GET", "/internal/customers/9000000000/shipments/summary?from=2026-12-04T07:00:00%2B07:00&before=2026-12-05T00:00:00Z", "", 200, `"failed":2`},
		{"GET", "/internal/customers/0/shipments/summary", "", 400, `"code":"ERR_INVALID_REQUEST"`},
		{"GET", "/shipments/tracking/CP-42", "", 401, `"code":"ERR_UNAUTHORIZED"`},
		{"POST", "/customer-parcels/CP-42/auto-assign", "", 401, `"code":"ERR_UNAUTHORIZED"`},
		{"PUT", "/customer-parcels/CP-42/shipper", "", 401, `"code":"ERR_UNAUTHORIZED"`},
		{"POST", "/internal/shippers/bad/offers/42/accept", "", 400, `"code":"ERR_INVALID_REQUEST"`},
		{"POST", "/internal/shippers/7/offers/42/decline", `{"reason":5}`, 400, `"code":"ERR_INVALID_REQUEST"`},
	} {
		t.Run(test.method+" "+test.path, func(t *testing.T) {
			request := func(apiKey string, wantCode int, wantBody string) {
				t.Helper()
				req := httptest.NewRequest(test.method, "/api/v1"+test.path, strings.NewReader(test.body))
				if apiKey != "" {
					req.Header.Set("X-API-Key", apiKey)
				}
				req.Header.Set("Idempotency-Key", "request-1")
				req.Header.Set("Content-Type", "application/json")
				rec := httptest.NewRecorder()
				router.ServeHTTP(rec, req)
				if rec.Code != wantCode || !strings.Contains(rec.Body.String(), wantBody) {
					t.Errorf("key %q: got %d %s, want %d containing %s", apiKey, rec.Code, rec.Body.String(), wantCode, wantBody)
				}
			}
			if strings.HasPrefix(test.path, "/internal") {
				request("", http.StatusUnauthorized, `"code":"ERR_UNAUTHORIZED"`)
				request("wrong-key", http.StatusUnauthorized, `"code":"ERR_UNAUTHORIZED"`)
				request(key, test.wantCode, test.wantBody)
			} else {
				request("", test.wantCode, test.wantBody)
			}
		})
	}
}

type emptyCancellationService struct{ handler.ShipmentService }

type counterSubmissionService struct {
	handler.ShipmentService
	calls   int
	request dto.CustomerParcelSubmitReq
}

func (s *counterSubmissionService) SubmitCustomerParcel(_ context.Context, key string, req dto.CustomerParcelSubmitReq) (dto.CustomerParcelOperationResp, error) {
	s.calls++
	s.request = req
	return dto.CustomerParcelOperationResp{Status: "CONFIRMED", TrackingCode: req.TrackingCode, RequestKey: key}, nil
}

func TestCounterSubmissionRequiresInternalKeyAndBindsHonestIdentity(t *testing.T) {
	service := &counterSubmissionService{}
	router := NewRouter("jwt-test-secret", "test-key", handler.NewWarehouseHandler(nil),
		handler.NewShipmentHandler(service))
	for _, test := range []struct {
		key  string
		want int
	}{{"", 401}, {"wrong-key", 401}, {"test-key", 200}} {
		req := httptest.NewRequest(http.MethodPost, "/api/v1/internal/shipments/submissions", strings.NewReader(`{"tracking_code":"COUNTER-42","creation_channel":"COUNTER","external_customer_id":null}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-API-Key", test.key)
		req.Header.Set("Idempotency-Key", "counter-1")
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)
		if rec.Code != test.want {
			t.Fatalf("key=%q: %d %s", test.key, rec.Code, rec.Body)
		}
	}
	if service.calls != 1 || service.request.CreationChannel != "COUNTER" || service.request.ExternalCustomerID != 0 {
		t.Fatalf("internal authorization or identity binding changed: %+v", service)
	}
}

func (emptyCancellationService) CancelCustomerParcel(_ context.Context, code, key string, req dto.CustomerParcelCancelReq) (dto.CustomerParcelOperationResp, error) {
	return dto.CustomerParcelOperationResp{Status: "CONFIRMED", TrackingCode: code, RequestKey: key, Reason: req.Reason}, nil
}

func TestCancelCustomerParcelAllowsEmptyBodyWithoutContentLength(t *testing.T) {
	router := NewRouter("jwt-test-secret", "test-key", handler.NewWarehouseHandler(nil),
		handler.NewShipmentHandler(emptyCancellationService{}))
	tests := []struct {
		body string
		want int
	}{{"", 200}, {"{}", 200}, {"null", 400}, {"{", 400}, {"{}{}", 400}}
	for _, test := range tests {
		t.Run(test.body, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/api/v1/internal/shipments/submissions/CP-42/cancel", strings.NewReader(test.body))
			req.ContentLength = -1
			req.TransferEncoding = []string{"chunked"}
			req.Header.Set("X-API-Key", "test-key")
			req.Header.Set("Idempotency-Key", "request-1")
			rec := httptest.NewRecorder()
			router.ServeHTTP(rec, req)
			if rec.Code != test.want {
				t.Fatalf("got %d %s, want %d", rec.Code, rec.Body, test.want)
			}
		})
	}
}
