package handler_test

import (
	delivery "dc-post/manager-product-and-warehouse/internal/delivery/http"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"testing"
)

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
