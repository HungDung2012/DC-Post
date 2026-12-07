package handler

import (
	"context"
	"net/http"
	"strconv"
	"strings"

	"dc-post/manager-product-and-warehouse/internal/delivery/http/middleware"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"github.com/gin-gonic/gin"
)

type ShipmentService interface {
	CreateShipment(context.Context, usecase.Actor, dto.CreateShipmentReq) (dto.ShipmentResponse, error)
	ScanTrackingEvent(context.Context, usecase.Actor, int, dto.ScanTrackingEventReq) (dto.TrackingEventResponse, error)
	GetShipmentByTrackingCode(context.Context, usecase.Actor, string) (dto.ShipmentTrackingResponse, error)
	GetPublicTracking(context.Context, string) (dto.PublicShipmentTrackingResponse, error)
	SubmitCustomerParcel(context.Context, string, dto.CustomerParcelSubmitReq) (dto.CustomerParcelOperationResp, error)
	LookupCustomerParcel(context.Context, string) (dto.CustomerParcelLookupResp, error)
	CancelCustomerParcel(context.Context, string, string, dto.CustomerParcelCancelReq) (dto.CustomerParcelOperationResp, error)
	LookupCancellation(context.Context, string, string) (dto.CancellationLookupResp, error)
	GetInternalTracking(context.Context, string) (dto.InternalShipmentTrackingResponse, error)
	AssignCustomerParcelShipper(context.Context, string, dto.AssignCustomerParcelShipperReq) (dto.InternalShipmentTrackingResponse, error)
	GetCustomerShipmentSummary(context.Context, int64, string, string) (dto.CustomerDashboardSummaryResp, error)
}

type ShipmentHandler struct {
	service ShipmentService
}

func NewShipmentHandler(service ShipmentService) *ShipmentHandler {
	return &ShipmentHandler{service: service}
}

func (h *ShipmentHandler) CreateShipment(c *gin.Context) {
	var req dto.CreateShipmentReq
	if !bindJSON(c, &req) {
		return
	}
	if req.OrderID <= 0 || (req.ShipperID != nil && *req.ShipperID <= 0) {
		invalidRequest(c)
		return
	}
	result, err := h.service.CreateShipment(c.Request.Context(), middleware.ActorFromContext(c), req)
	respond(c, result, err, http.StatusCreated, "Tạo vận đơn và xuất kho thành công")
}

func (h *ShipmentHandler) ScanTrackingEvent(c *gin.Context) {
	id, ok := pathID(c, "shipment_id")
	if !ok {
		return
	}
	var req dto.ScanTrackingEventReq
	if !bindJSON(c, &req) {
		return
	}
	if strings.TrimSpace(req.StatusCode) == "" {
		invalidRequest(c)
		return
	}
	result, err := h.service.ScanTrackingEvent(c.Request.Context(), middleware.ActorFromContext(c), id, req)
	respond(c, result, err, http.StatusCreated, "Ghi nhận hành trình thành công")
}

func (h *ShipmentHandler) GetShipmentByTrackingCode(c *gin.Context) {
	result, err := h.service.GetShipmentByTrackingCode(c.Request.Context(), middleware.ActorFromContext(c), c.Param("tracking_code"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) GetPublicTracking(c *gin.Context) {
	result, err := h.service.GetPublicTracking(c.Request.Context(), c.Param("tracking_code"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) SubmitCustomerParcel(c *gin.Context) {
	var req dto.CustomerParcelSubmitReq
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.service.SubmitCustomerParcel(c.Request.Context(), c.GetHeader("Idempotency-Key"), req)
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) LookupCustomerParcel(c *gin.Context) {
	result, err := h.service.LookupCustomerParcel(c.Request.Context(), c.Param("tracking_code"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) CancelCustomerParcel(c *gin.Context) {
	var req dto.CustomerParcelCancelReq
	if !decodeJSON(c, &req, true) {
		return
	}
	result, err := h.service.CancelCustomerParcel(c.Request.Context(), c.Param("tracking_code"), c.GetHeader("Idempotency-Key"), req)
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) LookupCancellation(c *gin.Context) {
	result, err := h.service.LookupCancellation(c.Request.Context(), c.Param("tracking_code"), c.Param("request_key"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) GetInternalTracking(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	result, err := h.service.GetInternalTracking(c.Request.Context(), c.Param("tracking_code"))
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) AssignCustomerParcelShipper(c *gin.Context) {
	c.Header("Cache-Control", "no-store")
	var req dto.AssignCustomerParcelShipperReq
	if !bindJSON(c, &req) {
		return
	}
	result, err := h.service.AssignCustomerParcelShipper(c.Request.Context(), c.Param("tracking_code"), req)
	respond(c, result, err, http.StatusOK, "OK")
}

func (h *ShipmentHandler) GetCustomerShipmentSummary(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("customer_id"), 10, 64)
	if err != nil || id <= 0 {
		invalidRequest(c)
		return
	}
	result, err := h.service.GetCustomerShipmentSummary(c.Request.Context(), id, c.Query("from"), c.Query("before"))
	respond(c, result, err, http.StatusOK, "OK")
}
