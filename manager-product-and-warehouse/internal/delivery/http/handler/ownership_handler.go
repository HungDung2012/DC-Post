package handler

import (
	"context"
	"dc-post/manager-product-and-warehouse/internal/delivery/http/middleware"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/gin-gonic/gin"
	"net/http"
	"strconv"
)

type OwnershipService interface {
	ListCustomerParcels(context.Context, usecase.Actor, int, int, string) (usecase.ParcelPage, error)
	GetCustomerParcel(context.Context, usecase.Actor, string) (usecase.ComposedParcel, error)
	ListAssignments(context.Context, int, int, int, string, string) (usecase.ParcelPage, error)
	UpdateAssignmentStatus(context.Context, int, int, usecase.AssignmentStatusRequest) (*usecase.Operation, error)
	GetShipperReferences(context.Context, int) (usecase.ShipperReferences, error)
}

func (h *ShipmentHandler) ownership(c *gin.Context) OwnershipService {
	service, ok := h.service.(OwnershipService)
	if !ok {
		respond(c, nil, apperror.ErrInternalServer, http.StatusInternalServerError, "Owner service unavailable")
		return nil
	}
	return service
}
func pageQuery(c *gin.Context) (int, int, bool) {
	p, l := c.DefaultQuery("page", "1"), c.DefaultQuery("limit", "10")
	page, e1 := strconv.Atoi(p)
	limit, e2 := strconv.Atoi(l)
	return page, limit, e1 == nil && e2 == nil && page > 0 && limit > 0 && limit <= 100
}
func (h *ShipmentHandler) ListCustomerParcels(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	service := h.ownership(c)
	if service == nil {
		return
	}
	page, limit, ok := pageQuery(c)
	if !ok {
		invalidRequest(c)
		return
	}
	result, err := service.ListCustomerParcels(c.Request.Context(), middleware.ActorFromContext(c), page, limit, c.Query("q"))
	respond(c, result, err, http.StatusOK, "OK")
}
func (h *ShipmentHandler) GetCustomerParcel(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	service := h.ownership(c)
	if service == nil {
		return
	}
	result, err := service.GetCustomerParcel(c.Request.Context(), middleware.ActorFromContext(c), c.Param("tracking_code"))
	respond(c, result, err, http.StatusOK, "OK")
}
func (h *ShipmentHandler) ListAssignments(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	service := h.ownership(c)
	if service == nil {
		return
	}
	id, err := strconv.Atoi(c.Param("staff_id"))
	page, limit, ok := pageQuery(c)
	if err != nil || id <= 0 || !ok {
		invalidRequest(c)
		return
	}
	result, err := service.ListAssignments(c.Request.Context(), id, page, limit, c.Query("q"), c.Query("status"))
	respond(c, result, err, http.StatusOK, "OK")
}
func (h *ShipmentHandler) UpdateAssignmentStatus(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	service := h.ownership(c)
	if service == nil {
		return
	}
	staffID, e1 := strconv.Atoi(c.Param("staff_id"))
	id, e2 := strconv.Atoi(c.Param("shipment_id"))
	var req usecase.AssignmentStatusRequest
	if e1 != nil || e2 != nil || !bindJSON(c, &req) {
		if e1 != nil || e2 != nil {
			invalidRequest(c)
		}
		return
	}
	result, err := service.UpdateAssignmentStatus(c.Request.Context(), staffID, id, req)
	respond(c, result, err, http.StatusOK, "OK")
}
func (h *ShipmentHandler) GetShipperReferences(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	service := h.ownership(c)
	if service == nil {
		return
	}
	id, err := strconv.Atoi(c.Param("staff_id"))
	if err != nil || id <= 0 {
		invalidRequest(c)
		return
	}
	result, err := service.GetShipperReferences(c.Request.Context(), id)
	respond(c, result, err, http.StatusOK, "OK")
}
