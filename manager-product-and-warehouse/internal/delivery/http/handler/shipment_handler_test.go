package handler_test

import (
	"context"
	"encoding/json"
	"net/http"
	"reflect"
	"testing"
	"time"

	delivery "dc-post/manager-product-and-warehouse/internal/delivery/http"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"github.com/gin-gonic/gin"
)

type shipmentMock struct {
	handler.ShipmentService
	t *testing.T
}

func (m shipmentMock) GetPublicTracking(_ context.Context, code string) (dto.PublicShipmentTrackingResponse, error) {
	if code != "TRK-123" {
		m.t.Fatalf("unexpected tracking code: %q", code)
	}
	scannedAt := time.Date(2026, 12, 4, 9, 0, 0, 0, time.UTC)
	return dto.PublicShipmentTrackingResponse{
		TrackingCode: code, CurrentStatus: "DELIVERED", CurrentStatusName: "Delivered",
		UpdatedAt: scannedAt, DeliveredAt: &scannedAt,
		CurrentWarehouse: &dto.PublicWarehouseLocation{WarehouseName: "Central Office", Address: "10 Central Street"},
		Events: []dto.PublicTrackingEventResponse{
			{StatusCode: "DELIVERED", StatusName: "Delivered", Area: "Central Office, 10 Central Street", OccurredAt: scannedAt},
		},
	}, nil
}

func TestGetPublicTrackingJSONAllowlist(t *testing.T) {
	router := gin.New()
	path := "/api/v1/public/shipments/tracking/"
	router.GET(path+":tracking_code", handler.NewShipmentHandler(shipmentMock{t: t}).GetPublicTracking)
	rec := request(t, router, http.MethodGet, path+"TRK-123", "", "")
	expectResponse(t, rec, http.StatusOK, `"tracking_code":"TRK-123"`)

	var got, want any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	// The exact JSON shape excludes all extra fields, including internal IDs,
	// scanned_by, cod_amount, and sender or recipient data at every depth.
	const expected = `{
		"success": true, "message": "OK", "data": {
			"tracking_code": "TRK-123", "current_status": "DELIVERED", "current_status_name": "Delivered",
			"updated_at": "2026-12-04T09:00:00Z", "delivered_at": "2026-12-04T09:00:00Z",
			"current_warehouse": {"warehouse_name": "Central Office", "address": "10 Central Street"},
			"events": [{
				"status_code": "DELIVERED", "status_name": "Delivered",
				"area": "Central Office, 10 Central Street", "occurred_at": "2026-12-04T09:00:00Z"
			}]
		}
	}`
	if err := json.Unmarshal([]byte(expected), &want); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("response differs from public allowlist: %s", rec.Body)
	}
}

func (m shipmentMock) GetShipmentByTrackingCode(_ context.Context, actor usecase.Actor, code string) (dto.ShipmentTrackingResponse, error) {
	if actor.Role != "CUSTOMER" || code != "TRK-123" {
		m.t.Fatalf("unexpected tracking input: %+v %s", actor, code)
	}
	return dto.ShipmentTrackingResponse{ShipmentID: 701, TrackingCode: code}, nil
}

func (m shipmentMock) CreateShipment(_ context.Context, actor usecase.Actor, req dto.CreateShipmentReq) (dto.ShipmentResponse, error) {
	if actor.Role != "STAFF" || req.OrderID != 501 {
		m.t.Fatalf("unexpected shipment input: %+v %+v", actor, req)
	}
	return dto.ShipmentResponse{ShipmentID: 701, OrderID: req.OrderID}, nil
}

func TestShipmentRoutes(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "", handler.NewProductHandler(nil), handler.NewWarehouseHandler(nil), handler.NewOrderHandler(nil), handler.NewShipmentHandler(shipmentMock{t: t}))
	expectResponse(t, request(t, router, "POST", "/api/v1/shipments", "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	expectResponse(t, request(t, router, "POST", "/api/v1/shipments/701/tracking-events", "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	expectResponse(t, request(t, router, "POST", "/api/v1/shipments/701/tracking-events", "STAFF", `{}`), 400, "ERR_INVALID_REQUEST")
	expectResponse(t, request(t, router, "POST", "/api/v1/shipments", "STAFF", `{"order_id":501}`), 201, `"shipment_id":701`)
	expectResponse(t, request(t, router, "GET", "/api/v1/shipments/tracking/TRK-123", "CUSTOMER", ""), 200, `"tracking_code":"TRK-123"`)
}
