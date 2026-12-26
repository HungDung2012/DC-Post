package handler_test

import (
	"context"
	"encoding/json"
	"net/http"
	"testing"

	delivery "dc-post/manager-product-and-warehouse/internal/delivery/http"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/gin-gonic/gin"
)

type warehouseMock struct {
	handler.WarehouseService
	t *testing.T
}

func (m warehouseMock) ListDropOffWarehouses(context.Context) ([]dto.DropOffWarehouseResponse, error) {
	return []dto.DropOffWarehouseResponse{{WarehouseID: 3, WarehouseName: "Central Office", Address: "10 Central Street"}}, nil
}

func TestListDropOffWarehousesWithoutJWT(t *testing.T) {
	router := gin.New()
	path := "/api/v1/public/warehouses/drop-off"
	router.GET(path, handler.NewWarehouseHandler(warehouseMock{t: t}).ListDropOffWarehouses)
	expectResponse(t, request(t, router, http.MethodGet, path, "", ""), http.StatusOK,
		`"data":[{"warehouse_id":3,"warehouse_name":"Central Office","address":"10 Central Street"}]`)
}

func (m warehouseMock) GetWarehouseInventory(_ context.Context, actor usecase.Actor, id int, query dto.InventoryListQuery) ([]usecase.WarehouseInventoryParcel, int, error) {
	if actor.Role != "STAFF" || id != 3 || query.Mode != "pending_receive" || query.Search != "DC-7" {
		m.t.Fatalf("unexpected inventory input: %+v %d %+v", actor, id, query)
	}
	return nil, 0, apperror.ErrWarehouseAccessDenied
}

func (m warehouseMock) ListWarehouseEvents(_ context.Context, actor usecase.Actor, id int, query dto.WarehouseEventQuery) ([]dto.WarehouseEvent, int, error) {
	if actor.Role != usecase.RoleAdmin || id != 3 || query.TrackingCode != "DC-7" || query.FromDate != "2026-12-16" || query.ToDate != "2026-12-16" {
		m.t.Fatalf("unexpected event query: actor=%+v warehouse=%d query=%+v", actor, id, query)
	}
	return []dto.WarehouseEvent{{EventID: 2, ShipmentID: 7, TrackingCode: "DC-7", WarehouseID: &id, WarehouseName: "Central Office"}}, 3, nil
}

func (m warehouseMock) ListWarehouseStaff(_ context.Context, actor usecase.Actor, id int) ([]int, error) {
	if actor.Role != "ADMIN" || id != 3 {
		m.t.Fatalf("unexpected list staff: %+v %d", actor, id)
	}
	return []int{19, 22}, nil
}

func (m warehouseMock) RemoveStaff(_ context.Context, actor usecase.Actor, id, userID int) error {
	if actor.Role != "ADMIN" || id != 3 || userID != 19 {
		m.t.Fatalf("unexpected removal: %+v %d %d", actor, id, userID)
	}
	return nil
}

func TestWarehouseRoutes(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "", handler.NewWarehouseHandler(warehouseMock{t: t}), handler.NewShipmentHandler(nil))
	for _, route := range []struct{ method, path string }{
		{"POST", "/warehouses"}, {"PUT", "/warehouses/3"}, {"GET", "/warehouses/3/staff"}, {"POST", "/warehouses/3/staff"}, {"DELETE", "/warehouses/3/staff/19"},
	} {
		expectResponse(t, request(t, router, route.method, "/api/v1"+route.path, "STAFF", ""), 403, "ERR_FORBIDDEN")
	}
	for _, route := range []struct{ method, path string }{
		{"GET", "/warehouses"}, {"GET", "/warehouses/3/inventory"}, {"GET", "/warehouses/3/events"},
	} {
		expectResponse(t, request(t, router, route.method, "/api/v1"+route.path, "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	}
	expectResponse(t, request(t, router, "GET", "/api/v1/warehouses/3/inventory?mode=pending_receive&search=DC-7", "STAFF", ""), 403, "ERR_WAREHOUSE_ACCESS_DENIED")
	expectResponse(t, request(t, router, "GET", "/api/v1/warehouses/3/staff", "ADMIN", ""), 200, `"success":true`, `"data":[19,22]`)
	expectResponse(t, request(t, router, "DELETE", "/api/v1/warehouses/3/staff/19", "ADMIN", ""), 200, `"success":true`)
}

func TestWarehouseEventsRequiresWarehouseRole(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "", handler.NewWarehouseHandler(nil), handler.NewShipmentHandler(nil))
	path := "/api/v1/warehouses/3/events"
	expectResponse(t, request(t, router, "GET", path, "", ""), 401, "ERR_UNAUTHORIZED")
	expectResponse(t, request(t, router, "GET", path, "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
}

func (m warehouseMock) GetAllWarehousesInventory(_ context.Context, actor usecase.Actor, query dto.InventoryListQuery) ([]usecase.WarehouseInventoryParcel, int, error) {
	if actor.Role != usecase.RoleAdmin || query.Mode != "stored" || query.Limit != 10 {
		m.t.Fatalf("unexpected all inventory query: %+v %+v", actor, query)
	}
	return []usecase.WarehouseInventoryParcel{{
		Customer:  owner.Parcel{Raw: json.RawMessage(`{"shipment":{}}`)},
		Operation: dto.WarehouseParcelOperation{ShipmentID: 5, TrackingCode: "DC-5", CurrentWarehouseName: "Kho Hà Nội"},
	}}, 1, nil
}

func (m warehouseMock) ListAllWarehouseEvents(_ context.Context, actor usecase.Actor, query dto.WarehouseEventQuery) ([]dto.WarehouseEvent, int, error) {
	if actor.Role != usecase.RoleStaff || query.Limit != 10 {
		m.t.Fatalf("unexpected all events query: %+v %+v", actor, query)
	}
	return []dto.WarehouseEvent{{EventID: 9, TrackingCode: "DC-5", WarehouseName: "Kho Hà Nội"}}, 1, nil
}

func TestAllWarehousesInventoryAndEventsRoutes(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "", handler.NewWarehouseHandler(warehouseMock{t: t}), handler.NewShipmentHandler(nil))
	expectResponse(t, request(t, router, "GET", "/api/v1/inventory?mode=stored&page=1&limit=10", "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	expectResponse(t, request(t, router, "GET", "/api/v1/warehouse-events?page=1&limit=10", "CUSTOMER", ""), 403, "ERR_FORBIDDEN")
	expectResponse(t, request(t, router, "GET", "/api/v1/inventory?mode=stored&page=1&limit=10", "ADMIN", ""), 200,
		`"success":true`, `"current_warehouse_name":"Kho Hà Nội"`)
	expectResponse(t, request(t, router, "GET", "/api/v1/warehouse-events?page=1&limit=10", "STAFF", ""), 200,
		`"success":true`, `"warehouse_name":"Kho Hà Nội"`)
}

func TestWarehouseEventsReturnsPaginatedHistory(t *testing.T) {
	router := delivery.NewRouter(jwtSecret, "", handler.NewWarehouseHandler(warehouseMock{t: t}), handler.NewShipmentHandler(nil))
	path := "/api/v1/warehouses/3/events?tracking_code=DC-7&from_date=2026-12-16&to_date=2026-12-16&page=2&limit=2"
	expectResponse(t, request(t, router, "GET", path, "ADMIN", ""), 200,
		`"success":true`, `"event_id":2`, `"warehouse_id":3`, `"warehouse_name":"Central Office"`,
		`"page":2`, `"limit":2`, `"total_items":3`, `"total_pages":2`)
}
