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
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

var ownerClient = &http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

// warehouseOperation never falls back to a replica or cross-service SQL.
func warehouseOperation(ctx context.Context, method, path string, body interface{}, out interface{}, allowedStatuses ...int) int {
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
		if slices.Contains(allowedStatuses, resp.StatusCode) {
			return resp.StatusCode
		}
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

type assignmentContact struct {
	Name        string   `json:"name"`
	Phone       string   `json:"phone"`
	Address     string   `json:"address"`
	Latitude    *float64 `json:"latitude"`
	Longitude   *float64 `json:"longitude"`
	AddressNote *string  `json:"addressNote"`
}

type transferWarehouse struct {
	ID      int    `json:"warehouse_id"`
	Name    string `json:"warehouse_name"`
	Address string `json:"address"`
	Type    string `json:"warehouse_type,omitempty"`
}

type assignmentItem struct {
	OfferID   uint   `json:"offer_id"`
	OfferedAt string `json:"offered_at"`
	Customer  struct {
		Shipment struct {
			TrackingCode string            `json:"trackingCode"`
			Sender       assignmentContact `json:"sender"`
			Recipient    assignmentContact `json:"recipient"`
			Parcel       struct {
				Weight float64 `json:"weightKg"`
			} `json:"parcel"`
			Items []struct {
				Name     string `json:"name"`
				Quantity int    `json:"quantity"`
			} `json:"items"`
			ShippingFee            float64  `json:"shippingFee"`
			ShippingPayer          string   `json:"shippingPayer"`
			CodAmount              float64  `json:"codAmount"`
			RecipientCollectAmount *float64 `json:"recipientCollectAmount"`
			Note                   string   `json:"note"`
			CreatedAt              string   `json:"createdAt"`
		} `json:"shipment"`
	} `json:"customer"`
	Operation struct {
		ShipmentID                uint               `json:"shipment_id"`
		TrackingCode              string             `json:"tracking_code"`
		CurrentStatus             string             `json:"current_status"`
		CurrentWarehouseID        *int               `json:"current_warehouse_id"`
		NextWarehouseID           *int               `json:"next_warehouse_id"`
		NextWarehouse             *transferWarehouse `json:"next_warehouse"`
		PendingReceiveWarehouseID *int               `json:"pending_receive_warehouse_id"`
		PendingReceiveWarehouse   *transferWarehouse `json:"pending_receive_warehouse"`
		TransferLegs              []json.RawMessage  `json:"transfer_legs"`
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
			bad(c, 400, "Trạng thái vận đơn không hợp lệ")
			return
		}
		query.Set("status", mapped)
	}
	var response struct {
		Items         []assignmentItem `json:"items"`
		PendingOffers []assignmentItem `json:"pending_offers"`
		Pagination    json.RawMessage  `json:"pagination"`
		Summary       map[string]int   `json:"summary"`
	}
	status := warehouseOperation(c.Request.Context(), "GET", fmt.Sprintf("/api/v1/internal/shippers/%d/assignments?%s", c.GetUint("user_id"), query.Encode()), nil, &response)
	if status != 200 {
		bad(c, status, "Chưa thể tải đơn hàng được phân công. Vui lòng thử lại sau.")
		return
	}
	if response.Items == nil || response.Summary == nil || len(response.Pagination) == 0 || bytes.Equal(bytes.TrimSpace(response.Pagination), []byte("null")) {
		bad(c, 503, "Chưa thể tải thông tin vận đơn. Vui lòng thử lại sau.")
		return
	}
	rows, ok := formatAssignmentRows(response.Items, false)
	pendingRows, pendingOK := formatAssignmentRows(response.PendingOffers, true)
	if !ok || !pendingOK {
		bad(c, 503, "Chưa thể tải thông tin vận đơn. Vui lòng thử lại sau.")
		return
	}
	summary := map[string]int{}
	for owner, n := range response.Summary {
		if mapped := displayStatuses[owner]; mapped != "" {
			summary[mapped] += n
		}
	}
	c.JSON(200, gin.H{"data": rows, "pagination": response.Pagination, "summary": summary, "pending_offers": pendingRows})
}

func formatAssignmentRows(items []assignmentItem, pending bool) ([]gin.H, bool) {
	rows := make([]gin.H, 0, len(items))
	for _, item := range items {
		parcel, operation := item.Customer.Shipment, item.Operation
		if operation.ShipmentID == 0 || operation.TrackingCode == "" || parcel.TrackingCode != operation.TrackingCode || displayStatuses[operation.CurrentStatus] == "" {
			return nil, false
		}
		cargo := make([]string, 0, len(parcel.Items))
		for _, item := range parcel.Items {
			cargo = append(cargo, fmt.Sprintf("%s × %d", item.Name, item.Quantity))
		}
		shippingPayer := parcel.ShippingPayer
		if shippingPayer == "" {
			shippingPayer = "SENDER"
		}
		recipientCollect := parcel.CodAmount
		if parcel.RecipientCollectAmount != nil {
			recipientCollect = *parcel.RecipientCollectAmount
		} else if shippingPayer == "RECIPIENT" {
			recipientCollect += parcel.ShippingFee
		}
		row := gin.H{
			"shipment_id": operation.ShipmentID, "tracking_code": operation.TrackingCode,
			"sender_name": parcel.Sender.Name, "sender_phone": parcel.Sender.Phone, "sender_address": parcel.Sender.Address,
			"receiver_name": parcel.Recipient.Name, "receiver_phone": parcel.Recipient.Phone, "receiver_address": parcel.Recipient.Address,
			"goods_name": strings.Join(cargo, ", "), "total_weight": parcel.Parcel.Weight,
			"shipping_fee": parcel.ShippingFee, "shipping_payer": shippingPayer,
			"cod_amount": parcel.CodAmount, "recipient_collect_amount": recipientCollect,
			"note": parcel.Note, "created_at": parcel.CreatedAt,
			"status":               gin.H{"status_code": displayStatuses[operation.CurrentStatus]},
			"current_warehouse_id": operation.CurrentWarehouseID, "next_warehouse_id": operation.NextWarehouseID,
			"pending_receive_warehouse_id": operation.PendingReceiveWarehouseID,
			"next_warehouse_name":          nil, "next_warehouse_address": nil, "pending_receive_warehouse_name": nil,
		}
		if wh := operation.NextWarehouse; wh != nil {
			row["next_warehouse_name"], row["next_warehouse_address"] = wh.Name, wh.Address
		}
		if wh := operation.PendingReceiveWarehouse; wh != nil {
			row["pending_receive_warehouse_name"] = wh.Name
		}
		legs := operation.TransferLegs
		if legs == nil {
			legs = []json.RawMessage{}
		}
		row["transfer_legs"] = legs
		for prefix, contact := range map[string]assignmentContact{"sender": parcel.Sender, "recipient": parcel.Recipient} {
			if contact.Latitude != nil && contact.Longitude != nil {
				row[prefix+"_lat"] = *contact.Latitude
				row[prefix+"_lng"] = *contact.Longitude
			}
			if contact.AddressNote != nil {
				row[prefix+"_address_note"] = *contact.AddressNote
			}
		}
		if pending {
			if item.OfferID == 0 || item.OfferedAt == "" {
				return nil, false
			}
			row["offer_id"], row["offered_at"] = item.OfferID, item.OfferedAt
		}
		rows = append(rows, row)
	}
	return rows, true
}

func AcceptShipperOrder(c *gin.Context) {
	respondToShipperOffer(c, "accept", "Đã chấp nhận đơn hàng", nil)
}

func HandoverShipperOrderToWarehouse(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 31)
	if err != nil || id == 0 {
		bad(c, http.StatusBadRequest, "Mã vận đơn không hợp lệ")
		return
	}
	var input struct {
		WarehouseID int    `json:"warehouse_id,omitempty"`
		Note        string `json:"note"`
		RequestKey  string `json:"request_key"`
	}
	if c.ShouldBindJSON(&input) != nil || input.WarehouseID < 0 || input.WarehouseID > 1<<31-1 ||
		strings.TrimSpace(input.RequestKey) == "" || utf8.RuneCountInString(input.RequestKey) > 128 || utf8.RuneCountInString(input.Note) > 500 {
		bad(c, http.StatusBadRequest, "Thông tin bàn giao kho không hợp lệ")
		return
	}
	var data json.RawMessage
	path := fmt.Sprintf("/api/v1/internal/shippers/%d/assignments/%d/handover-warehouse", c.GetUint("user_id"), id)
	status := warehouseOperation(c.Request.Context(), http.MethodPost, path, input, &data, http.StatusForbidden, http.StatusUnprocessableEntity)
	if status != http.StatusOK {
		bad(c, status, "Chưa thể bàn giao vận đơn đến kho. Vui lòng tải lại và thử lại.")
		return
	}
	var acknowledgement struct {
		ShipmentID    uint64 `json:"shipment_id"`
		CurrentStatus string `json:"current_status"`
	}
	if json.Unmarshal(data, &acknowledgement) != nil || acknowledgement.ShipmentID != id || displayStatuses[acknowledgement.CurrentStatus] == "" {
		bad(c, http.StatusServiceUnavailable, "Chưa thể xác nhận bàn giao vận đơn. Vui lòng thử lại sau.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"message": "Đã bàn giao vận đơn đến kho", "data": data})
}

func ShipperWarehouses(c *gin.Context) {
	var warehouses []transferWarehouse
	status := warehouseOperation(c.Request.Context(), http.MethodGet, "/api/v1/internal/warehouses", nil, &warehouses)
	if status != http.StatusOK {
		bad(c, status, "Chưa thể tải danh sách kho. Vui lòng thử lại sau.")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": warehouses})
}

func DeclineShipperOrder(c *gin.Context) {
	var input struct {
		Reason string `json:"reason"`
	}
	if err := c.ShouldBindJSON(&input); (err != nil && !errors.Is(err, io.EOF)) || utf8.RuneCountInString(input.Reason) > 500 {
		bad(c, 400, "Lý do từ chối không hợp lệ (tối đa 500 ký tự)")
		return
	}
	input.Reason = strings.TrimSpace(input.Reason)
	respondToShipperOffer(c, "decline", "Đã từ chối đơn hàng", input)
}

func respondToShipperOffer(c *gin.Context, action, message string, body any) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		bad(c, 400, "Mã vận đơn không hợp lệ")
		return
	}
	var data json.RawMessage
	path := fmt.Sprintf("/api/v1/internal/shippers/%d/offers/%d/%s", c.GetUint("user_id"), id, action)
	if status := warehouseOperation(c.Request.Context(), http.MethodPost, path, body, &data); status != 200 {
		bad(c, status, "Chưa thể xác nhận đề xuất giao hàng. Vui lòng tải lại và thử lại.")
		return
	}
	c.JSON(200, gin.H{"message": message, "data": data})
}

func UpdateShipperOrderStatus(c *gin.Context) {
	id, err := strconv.ParseUint(c.Param("id"), 10, 64)
	if err != nil || id == 0 {
		bad(c, 400, "Mã vận đơn không hợp lệ")
		return
	}
	var input struct {
		Status     string `json:"status"`
		Note       string `json:"note"`
		RequestKey string `json:"request_key"`
	}
	if c.ShouldBindJSON(&input) != nil {
		bad(c, 400, "Thông tin cập nhật vận đơn không hợp lệ")
		return
	}
	input.Status = strings.TrimSpace(input.Status)
	input.Note = strings.TrimSpace(input.Note)
	input.RequestKey = strings.TrimSpace(input.RequestKey)
	mapped := ownerStatus(input.Status)
	if mapped == "" || input.RequestKey == "" || len(input.RequestKey) > 200 || len(input.Note) > 2000 || input.Status == "FAILED" && input.Note == "" {
		bad(c, 400, "Vui lòng kiểm tra trạng thái và ghi rõ lý do nếu giao hàng thất bại.")
		return
	}
	var acknowledgement struct {
		ShipmentID    uint64 `json:"shipment_id"`
		CurrentStatus string `json:"current_status"`
	}
	status := warehouseOperation(c.Request.Context(), "PATCH", fmt.Sprintf("/api/v1/internal/shippers/%d/assignments/%d/status", c.GetUint("user_id"), id), gin.H{"status": mapped, "note": input.Note, "request_key": input.RequestKey}, &acknowledgement)
	if status != 200 {
		bad(c, status, "Chưa thể cập nhật trạng thái vận đơn. Vui lòng kiểm tra và thử lại.")
		return
	}
	if acknowledgement.ShipmentID != id || displayStatuses[acknowledgement.CurrentStatus] == "" {
		bad(c, 503, "Chưa thể xác nhận trạng thái vận đơn mới. Vui lòng thử lại sau.")
		return
	}
	c.JSON(200, gin.H{"message": "Đã cập nhật trạng thái vận đơn"})
}

type staffReferences struct {
	OpenAssignments      int64 `json:"open_assignments"`
	HasHistory           bool  `json:"has_history"`
	WarehouseAssignments int64 `json:"warehouse_assignments"`
}

func warehouseReferences(ctx context.Context, userID uint) (staffReferences, error) {
	var refs staffReferences
	var payload struct {
		OpenAssignments      *int64 `json:"open_assignments"`
		HasHistory           *bool  `json:"has_history"`
		WarehouseAssignments int64  `json:"warehouse_assignments"`
	}
	status := warehouseOperation(ctx, "GET", fmt.Sprintf("/api/v1/internal/shippers/%d/references", userID), nil, &payload)
	if status != 200 || payload.OpenAssignments == nil || payload.HasHistory == nil || *payload.OpenAssignments < 0 || payload.WarehouseAssignments < 0 {
		return refs, errors.New("Warehouse staff references unavailable; no staff changes applied")
	}
	refs.OpenAssignments = *payload.OpenAssignments
	refs.HasHistory = *payload.HasHistory
	refs.WarehouseAssignments = payload.WarehouseAssignments
	return refs, nil
}

func requireInternalStaffKey(c *gin.Context) bool {
	key := strings.TrimSpace(os.Getenv("INTERNAL_STAFF_API_KEY"))
	if key == "" {
		bad(c, 503, "Staff API disabled")
		return false
	}
	if subtle.ConstantTimeCompare([]byte(key), []byte(c.GetHeader("X-API-Key"))) != 1 {
		bad(c, 401, "Unauthorized")
		return false
	}
	return true
}

func InternalShipperCandidates(c *gin.Context) {
	if !requireInternalStaffKey(c) {
		return
	}
	type candidate struct {
		UserID       uint     `json:"user_id"`
		FullName     string   `json:"full_name"`
		Area         string   `json:"area"`
		VehiclePlate string   `json:"vehicle_plate"`
		Latitude     *float64 `json:"latitude"`
		Longitude    *float64 `json:"longitude"`
		GPSActive    bool     `json:"gps_active"`
	}
	rows := make([]candidate, 0)
	err := activeShippers(db().WithContext(c.Request.Context()).Model(&models.Shipper{})).
		Select("shippers.user_id, staff_accounts.full_name, shippers.area, shippers.vehicle_plate, shipper_locations.latitude, shipper_locations.longitude, COALESCE(shipper_locations.is_sharing, false) AS gps_active").
		Joins("LEFT JOIN shipper_locations ON shipper_locations.user_id = shippers.user_id AND shipper_locations.is_sharing = TRUE").
		Order("shippers.user_id").Scan(&rows).Error
	if err != nil {
		bad(c, 503, "Không thể tải danh sách nhân viên vận chuyển")
		return
	}
	c.JSON(200, gin.H{"data": rows})
}

func InternalStaff(c *gin.Context) {
	if !requireInternalStaffKey(c) {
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
