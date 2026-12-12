package http

import (
	"net/http"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/handler"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/middleware"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"dc-post/manager-product-and-warehouse/pkg/response"
	"github.com/gin-gonic/gin"
)

func NewRouter(secret, internalAPIKey string, products *handler.ProductHandler, warehouses *handler.WarehouseHandler, shipments *handler.ShipmentHandler) *gin.Engine {
	router := gin.New()
	router.Use(middleware.RecoveryLogger(), middleware.CORS())
	router.GET("/health", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"status": "ok"})
	})
	router.NoRoute(func(c *gin.Context) {
		response.JSONError(c, apperror.ErrResourceNotFound)
	})

	public := router.Group("/api/v1/public")
	public.GET("/warehouses/drop-off", warehouses.ListDropOffWarehouses)
	public.GET("/shipments/tracking/:tracking_code", shipments.GetPublicTracking)

	internal := router.Group("/api/v1/internal", middleware.InternalAPIKeyAuth(internalAPIKey))
	internal.POST("/shipments/submissions", shipments.SubmitCustomerParcel)
	internal.GET("/shipments/submissions/:tracking_code", shipments.LookupCustomerParcel)
	internal.POST("/shipments/submissions/:tracking_code/cancel", shipments.CancelCustomerParcel)
	internal.GET("/shipments/submissions/:tracking_code/cancellations/:request_key", shipments.LookupCancellation)
	internal.GET("/shipments/tracking/:tracking_code", shipments.GetInternalTracking)
	internal.PUT("/shipments/submissions/:tracking_code/shipper", shipments.AssignCustomerParcelShipper)
	internal.GET("/customers/:customer_id/shipments/summary", shipments.GetCustomerShipmentSummary)

	internal.GET("/shippers/:staff_id/assignments", shipments.ListAssignments)
	internal.GET("/warehouses", shipments.ListTransferWarehouses)
	internal.POST("/shippers/:staff_id/assignments/:shipment_id/handover-warehouse", shipments.HandoverAssignmentToWarehouse)
	internal.PATCH("/shippers/:staff_id/assignments/:shipment_id/status", shipments.UpdateAssignmentStatus)
	internal.GET("/shippers/:staff_id/references", shipments.GetShipperReferences)
	internal.POST("/shippers/:staff_id/offers/:shipment_id/accept", shipments.AcceptShipperOffer)
	internal.POST("/shippers/:staff_id/offers/:shipment_id/decline", shipments.DeclineShipperOffer)

	api := router.Group("/api/v1", middleware.JWTAuth(secret))
	allRoles := middleware.RequireRoles(usecase.RoleStaff, usecase.RoleAdmin)
	staffOrAdmin := middleware.RequireRoles(usecase.RoleStaff, usecase.RoleAdmin)
	adminOnly := middleware.RequireRoles(usecase.RoleAdmin)

	api.POST("/products", staffOrAdmin, products.Create)
	api.GET("/products", allRoles, products.List)
	api.GET("/products/:id", allRoles, products.GetByID)
	api.PUT("/products/:id", staffOrAdmin, products.Update)

	api.POST("/warehouses", adminOnly, warehouses.CreateWarehouse)
	api.GET("/warehouses", staffOrAdmin, warehouses.ListWarehouses)
	api.PUT("/warehouses/:id", adminOnly, warehouses.UpdateWarehouse)
	api.POST("/warehouses/:id/staff", adminOnly, warehouses.AssignStaff)
	api.DELETE("/warehouses/:id/staff/:user_id", adminOnly, warehouses.RemoveStaff)
	api.GET("/warehouses/:warehouse_id/inventory", staffOrAdmin, warehouses.GetWarehouseInventory)
	api.POST("/inventory/import", staffOrAdmin, warehouses.ImportStock)
	api.POST("/inventory/export", staffOrAdmin, warehouses.ExportManualStock)
	api.POST("/inventory/adjust", staffOrAdmin, warehouses.AdjustStock)
	api.GET("/inventory/transactions", staffOrAdmin, warehouses.ListInventoryTransactions)

	api.GET("/customer-parcels", staffOrAdmin, shipments.ListCustomerParcels)
	api.GET("/customer-parcels/:tracking_code", staffOrAdmin, shipments.GetCustomerParcel)
	api.POST("/customer-parcels/:tracking_code/auto-assign", staffOrAdmin, shipments.AutoAssignCustomerParcel)
	api.PUT("/customer-parcels/:tracking_code/shipper", staffOrAdmin, shipments.ManualAssignCustomerParcel)
	api.POST("/shipments/:shipment_id/tracking-events", staffOrAdmin, shipments.ScanTrackingEvent)
	api.POST("/shipments/:shipment_id/plan-route", staffOrAdmin, shipments.PlanShipmentRoute)
	api.POST("/shipments/:shipment_id/receive-warehouse", staffOrAdmin, shipments.ReceiveShipmentAtWarehouse)
	api.GET("/shipments/tracking/:tracking_code", staffOrAdmin, shipments.GetShipmentByTrackingCode)

	return router
}
