package handler

import (
	"context"
	"net/http"
	"strconv"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/middleware"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/gin-gonic/gin"
)

type OwnershipService interface {
	ListCustomerParcels(context.Context, usecase.Actor, int, int, string) (usecase.ParcelPage, error)
	GetCustomerParcel(context.Context, usecase.Actor, string) (usecase.ComposedParcel, error)
	ListAssignments(context.Context, int, int, int, string, string) (usecase.ParcelPage, error)
	UpdateAssignmentStatus(context.Context, int, int, usecase.AssignmentStatusRequest) (*usecase.Operation, error)
	GetShipperReferences(context.Context, int) (usecase.ShipperReferences, error)
}

type parcelAssignmentService interface {
	AutoAssignCustomerParcel(context.Context, usecase.Actor, string) (*usecase.Operation, error)
	ManualAssignCustomerParcel(context.Context, usecase.Actor, string, dto.AssignCustomerParcelShipperReq) (*usecase.Operation, error)
	AcceptShipperOffer(context.Context, int, int) (*usecase.Operation, error)
	DeclineShipperOffer(context.Context, int, int, string) (*usecase.Operation, error)
}

type parcelAssignmentFilter interface {
	ListCustomerParcelsFiltered(context.Context, usecase.Actor, int, int, string, string, string) (usecase.ParcelPage, error)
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
	status, assignment := c.Query("status"), c.Query("assignment_status")
	if status != "" || assignment != "" {
		filter, ok := service.(parcelAssignmentFilter)
		if !ok {
			respond(c, nil, apperror.ErrInternalServer, http.StatusInternalServerError, "")
			return
		}
		result, err := filter.ListCustomerParcelsFiltered(c.Request.Context(), middleware.ActorFromContext(c), page, limit, c.Query("q"), status, assignment)
		respond(c, result, err, http.StatusOK, "OK")
		return
	}
	result, err := service.ListCustomerParcels(c.Request.Context(), middleware.ActorFromContext(c), page, limit, c.Query("q"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) parcelAssignment(c *gin.Context) parcelAssignmentService {
	c.Header("Cache-Control", "no-store")
	service, ok := h.service.(parcelAssignmentService)
	if !ok {
		respond(c, nil, apperror.ErrInternalServer, http.StatusInternalServerError, "")
		return nil
	}
	return service
}

func (h *ShipmentHandler) AutoAssignCustomerParcel(c *gin.Context) {
	if service := h.parcelAssignment(c); service != nil {
		result, err := service.AutoAssignCustomerParcel(c.Request.Context(), middleware.ActorFromContext(c), c.Param("tracking_code"))
		respond(c, result, err, http.StatusOK, "OK")
	}
}

func (h *ShipmentHandler) ManualAssignCustomerParcel(c *gin.Context) {
	var req dto.AssignCustomerParcelShipperReq
	if !bindJSON(c, &req) {
		return
	}
	if service := h.parcelAssignment(c); service != nil {
		result, err := service.ManualAssignCustomerParcel(c.Request.Context(), middleware.ActorFromContext(c), c.Param("tracking_code"), req)
		respond(c, result, err, http.StatusOK, "OK")
	}
}

func (h *ShipmentHandler) AcceptShipperOffer(c *gin.Context) {
	h.respondToOffer(c, false)
}

func (h *ShipmentHandler) DeclineShipperOffer(c *gin.Context) {
	h.respondToOffer(c, true)
}

func (h *ShipmentHandler) respondToOffer(c *gin.Context, decline bool) {
	staffID, ok := pathID(c, "staff_id")
	if !ok {
		return
	}
	shipmentID, ok := pathID(c, "shipment_id")
	if !ok {
		return
	}
	var req struct {
		Reason string `json:"reason"`
	}
	if decline && !decodeJSON(c, &req, true) {
		return
	}
	if service := h.parcelAssignment(c); service != nil {
		if decline {
			result, err := service.DeclineShipperOffer(c.Request.Context(), staffID, shipmentID, req.Reason)
			respond(c, result, err, http.StatusOK, "OK")
			return
		}
		result, err := service.AcceptShipperOffer(c.Request.Context(), staffID, shipmentID)
		respond(c, result, err, http.StatusOK, "OK")
	}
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
