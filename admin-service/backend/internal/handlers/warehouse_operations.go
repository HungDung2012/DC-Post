package handlers

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

var ownerClient = &http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// warehouseOperation never falls back to a replica or cross-service SQL.
func warehouseOperation(ctx context.Context, method, path string, body interface{}, out interface{}) int {
	base := strings.TrimRight(strings.TrimSpace(os.Getenv("WAREHOUSE_BASE_URL")), "/")
	key := strings.TrimSpace(os.Getenv("WAREHOUSE_API_KEY"))
	if base == "" || key == "" {
		return 503
	}
	var payload []byte
	if body != nil {
		var err error
		payload, err = json.Marshal(body)
		if err != nil {
			return 400
		}
	}
	req, err := http.NewRequestWithContext(ctx, method, base+path, bytes.NewReader(payload))
	if err != nil {
		return 503
	}
	req.Header.Set("X-API-Key", key)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	resp, err := ownerClient.Do(req)
	if err != nil {
		return 503
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		switch resp.StatusCode {
		case 400, 404, 409:
			return resp.StatusCode
		default:
			return 503
		}
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 4*1024*1024+1))
	if err != nil || len(raw) > 4*1024*1024 {
		return 503
	}
	var envelope struct {
		Success bool            `json:"success"`
		Data    json.RawMessage `json:"data"`
	}
	if json.Unmarshal(raw, &envelope) != nil || !envelope.Success || len(envelope.Data) == 0 || bytes.Equal(bytes.TrimSpace(envelope.Data), []byte("null")) {
		return 503
	}
	if out != nil && json.Unmarshal(envelope.Data, out) != nil {
		return 503
	}
	return 200
}

var displayStatuses = map[string]string{"CREATED": "PENDING_PICKUP", "IN_TRANSIT": "PICKED_UP", "OUT_FOR_DELIVERY": "DELIVERING", "DELIVERY_FAILED": "FAILED", "DELIVERED": "DELIVERED", "CANCELLED": "CANCELLED", "RETURNED": "RETURNED"}

func ownerStatus(value string) string {
	for owner, display := range displayStatuses {
		if display == value {
			return owner
		}
	}
	return ""
}

type assignmentItem struct {
	Customer struct {
		Shipment struct {
			TrackingCode string `json:"trackingCode"`
			Sender       struct {
				Name    string `json:"name"`
				Phone   string `json:"phone"`
				Address string `json:"address"`
			} `json:"sender"`
			Recipient struct {
				Name    string `json:"name"`
				Phone   string `json:"phone"`
				Address string `json:"address"`
			} `json:"recipient"`
			Parcel struct {
				Weight float64 `json:"weightKg"`
			} `json:"parcel"`
			Items []struct {
				Name     string `json:"name"`
				Quantity int    `json:"quantity"`
			} `json:"items"`
			ShippingFee float64 `json:"shippingFee"`
			Note        string  `json:"note"`
			CreatedAt   string  `json:"createdAt"`
		} `json:"shipment"`
	} `json:"customer"`
	Operation struct {
		ShipmentID    uint   `json:"shipment_id"`
		TrackingCode  string `json:"tracking_code"`
		CurrentStatus string `json:"current_status"`
	} `json:"operation"`
}

func ShipperOrders(c *gin.Context) {
	page, limit := paging(c)
	query := url.Values{"page": {strconv.Itoa(page)}, "limit": {strconv.Itoa(limit)}}
	if q := strings.TrimSpace(c.Query("q")); q != "" {
		query.Set("q", q)
	}
	if status := strings.TrimSpace(c.Query("status")); status != "" {
		mapped := ownerStatus(status)
		if mapped == "" {
			bad(c, 400, "Invalid status")
			return
		}
		query.Set("status", mapped)
	}
	var response struct {
		Items      []assignmentItem `json:"items"`
		Pagination json.RawMessage  `json:"pagination"`
		Summary    map[string]int   `json:"summary"`
	}
	status := warehouseOperation(c.Request.Context(), "GET", fmt.Sprintf("/api/v1/internal/shippers/%d/assignments?%s", c.GetUint("user_id"), query.Encode()), nil, &response)
	if status != 200 {
		bad(c, status, "Warehouse assignments unavailable")
		return
	}
	if response.Items == nil || response.Summary == nil || len(response.Pagination) == 0 || bytes.Equal(bytes.TrimSpace(response.Pagination), []byte("null")) {
		bad(c, 503, "Invalid Warehouse assignment response")
		return
	}
	rows := make([]gin.H, 0, len(response.Items))
	for _, item := range response.Items {
		parcel, operation := item.Customer.Shipment, item.Operation
		if operation.ShipmentID == 0 || operation.TrackingCode == "" || parcel.TrackingCode != operation.TrackingCode || displayStatuses[operation.CurrentStatus] == "" {
			bad(c, 503, "Invalid Warehouse assignment response")
			return
		}
		cargo := make([]string, 0, len(parcel.Items))
		for _, item := range parcel.Items {
			cargo = append(cargo, fmt.Sprintf("%s × %d", item.Name, item.Quantity))
		}
		rows = append(rows, gin.H{"shipment_id": operation.ShipmentID, "tracking_code": operation.TrackingCode, "sender_name": parcel.Sender.Name, "sender_phone": parcel.Sender.Phone, "sender_address": parcel.Sender.Address, "receiver_name": parcel.Recipient.Name, "receiver_phone": parcel.Recipient.Phone, "receiver_address": parcel.Recipient.Address, "goods_name": strings.Join(cargo, ", "), "total_weight": parcel.Parcel.Weight, "shipping_fee": parcel.ShippingFee, "note": parcel.Note, "created_at": parcel.CreatedAt, "status": gin.H{"status_code": displayStatuses[operation.CurrentStatus]}})
	}
	summary := map[string]int{}
	for owner, n := range response.Summary {
		if mapped := displayStatuses[owner]; mapped != "" {
			summary[mapped] += n
		}
	}
	c.JSON(200, gin.H{"data": rows, "pagination": response.Pagination, "summary": summary})
}

func UpdateShipperOrderStatus(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		bad(c, 400, "Invalid shipment ID")
		return
	}
	var input struct {
		Status     string `json:"status"`
		Note       string `json:"note"`
		RequestKey string `json:"request_key"`
	}
	if c.ShouldBindJSON(&input) != nil {
		bad(c, 400, "Invalid status command")
		return
	}
	input.Status = strings.TrimSpace(input.Status)
	input.Note = strings.TrimSpace(input.Note)
	input.RequestKey = strings.TrimSpace(input.RequestKey)
	mapped := ownerStatus(input.Status)
	if mapped == "" || input.RequestKey == "" || len(input.RequestKey) > 200 || len(input.Note) > 2000 || input.Status == "FAILED" && input.Note == "" {
		bad(c, 400, "Status, request key and failure reason are required")
		return
	}
	var acknowledgement struct {
		ShipmentID    uint64 `json:"shipment_id"`
		CurrentStatus string `json:"current_status"`
	}
	status := warehouseOperation(c.Request.Context(), "PATCH", fmt.Sprintf("/api/v1/internal/shippers/%d/assignments/%d/status", c.GetUint("user_id"), id), gin.H{"status": mapped, "note": input.Note, "request_key": input.RequestKey}, &acknowledgement)
	if status != 200 {
		bad(c, status, "Warehouse status command rejected or unavailable")
		return
	}
	if acknowledgement.ShipmentID != id || displayStatuses[acknowledgement.CurrentStatus] == "" {
		bad(c, 503, "Invalid Warehouse status acknowledgement")
		return
	}
	c.JSON(200, gin.H{"message": "Shipment status updated"})
}

type staffReferences struct {
	OpenAssignments int64 `json:"open_assignments"`
	HasHistory      bool  `json:"has_history"`
}

func warehouseReferences(ctx context.Context, userID uint) (staffReferences, error) {
	var refs staffReferences
	var payload struct {
		OpenAssignments *int64 `json:"open_assignments"`
		HasHistory      *bool  `json:"has_history"`
	}
	status := warehouseOperation(ctx, "GET", fmt.Sprintf("/api/v1/internal/shippers/%d/references", userID), nil, &payload)
	if status != 200 || payload.OpenAssignments == nil || payload.HasHistory == nil || *payload.OpenAssignments < 0 {
		return refs, errors.New("Warehouse staff references unavailable; no staff changes applied")
	}
	refs.OpenAssignments = *payload.OpenAssignments
	refs.HasHistory = *payload.HasHistory
	return refs, nil
}

func InternalStaff(c *gin.Context) {
	key := strings.TrimSpace(os.Getenv("INTERNAL_STAFF_API_KEY"))
	if key == "" {
		bad(c, 503, "Staff API disabled")
		return
	}
	if subtle.ConstantTimeCompare([]byte(key), []byte(c.GetHeader("X-API-Key"))) != 1 {
		bad(c, 401, "Unauthorized")
		return
	}
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		bad(c, 400, "Invalid staff ID")
		return
	}
	var user models.User
	if err := db().WithContext(c.Request.Context()).Preload("Roles").First(&user, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Staff not found")
		} else {
			bad(c, 503, "Staff unavailable")
		}
		return
	}
	c.JSON(200, gin.H{"user_id": user.UserID, "active": user.Status == "active", "roles": roleNames(user.Roles), "full_name": user.FullName})
}
