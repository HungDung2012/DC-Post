package http

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/dto"
)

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
	router := NewRouter("jwt-test-secret", key, handler.NewProductHandler(nil), handler.NewWarehouseHandler(integrationWarehouseService{}),
		handler.NewOrderHandler(nil), handler.NewShipmentHandler(integrationShipmentService{t: t}))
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
	router := NewRouter("jwt-test-secret", "test-key", handler.NewProductHandler(nil), handler.NewWarehouseHandler(nil),
		handler.NewOrderHandler(nil), handler.NewShipmentHandler(service))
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
	router := NewRouter("jwt-test-secret", "test-key", handler.NewProductHandler(nil), handler.NewWarehouseHandler(nil),
		handler.NewOrderHandler(nil), handler.NewShipmentHandler(emptyCancellationService{}))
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
