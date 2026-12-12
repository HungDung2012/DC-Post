package handler

import (
	"context"
	"net/http"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/middleware"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/gin-gonic/gin"
)

type transferService interface {
	PlanShipmentRoute(context.Context, usecase.Actor, int) (*usecase.Operation, error)
	ReceiveShipmentAtWarehouse(context.Context, usecase.Actor, int, dto.WarehouseTransferRequest) (*usecase.Operation, error)
	HandoverAssignmentToWarehouse(context.Context, int, int, dto.WarehouseTransferRequest) (*usecase.Operation, error)
	ListTransferWarehouses(context.Context) ([]dto.WarehouseSummary, error)
}

func (h *ShipmentHandler) transfer(c *gin.Context) transferService {
	c.Header("Cache-Control", "no-store")
	service, ok := h.service.(transferService)
	if !ok {
		respond(c, nil, apperror.ErrInternalServer, http.StatusInternalServerError, "")
		return nil
	}
	return service
}

func (h *ShipmentHandler) PlanShipmentRoute(c *gin.Context) {
	id, ok := pathID(c, "shipment_id")
	if !ok {
		return
	}
	if service := h.transfer(c); service != nil {
		result, err := service.PlanShipmentRoute(c.Request.Context(), middleware.ActorFromContext(c), id)
		respond(c, result, err, http.StatusOK, "OK")
	}
}

func (h *ShipmentHandler) ReceiveShipmentAtWarehouse(c *gin.Context) {
	id, ok := pathID(c, "shipment_id")
	var req dto.WarehouseTransferRequest
	if !ok || !decodeJSON(c, &req, false) {
		return
	}
	if service := h.transfer(c); service != nil {
		result, err := service.ReceiveShipmentAtWarehouse(c.Request.Context(), middleware.ActorFromContext(c), id, req)
		respond(c, result, err, http.StatusOK, "OK")
	}
}

func (h *ShipmentHandler) HandoverAssignmentToWarehouse(c *gin.Context) {
	staffID, ok := pathID(c, "staff_id")
	if !ok {
		return
	}
	shipmentID, ok := pathID(c, "shipment_id")
	var req dto.WarehouseTransferRequest
	if !ok || !decodeJSON(c, &req, false) {
		return
	}
	if service := h.transfer(c); service != nil {
		result, err := service.HandoverAssignmentToWarehouse(c.Request.Context(), staffID, shipmentID, req)
		respond(c, result, err, http.StatusOK, "OK")
	}
}

func (h *ShipmentHandler) ListTransferWarehouses(c *gin.Context) {
	if service := h.transfer(c); service != nil {
		result, err := service.ListTransferWarehouses(c.Request.Context())
		respond(c, result, err, http.StatusOK, "OK")
	}
}
