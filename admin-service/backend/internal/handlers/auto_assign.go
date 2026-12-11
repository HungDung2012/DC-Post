package handlers

import (
	"errors"
	"fmt"
	"os"
	"strings"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

// ensureOrderHasShipper creates the shipment when needed and assigns one active
// Shipper. The configured mock account is preferred; if it is unavailable or
// inactive, the first active Shipper account is used as a fallback.
func ensureOrderHasShipper(tx *gorm.DB, order *models.Order, trackingCode string, codAmount float64) (models.Shipment, bool, error) {
	if order == nil || order.OrderID == 0 {
		return models.Shipment{}, false, errors.New("đơn hàng không hợp lệ")
	}
	if order.Status.StatusCode == "DELIVERED" || order.Status.StatusCode == "FAILED" || order.Status.StatusCode == "CANCELLED" {
		return models.Shipment{}, false, errors.New("không tự phân công Shipper cho đơn đã kết thúc hoặc đã hủy")
	}

	var shipment models.Shipment
	err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Where("order_id = ?", order.OrderID).First(&shipment).Error
	shipmentExists := err == nil
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return models.Shipment{}, false, fmt.Errorf("không thể kiểm tra vận đơn: %w", err)
	}
	if shipmentExists && shipment.ShipperID != nil && *shipment.ShipperID > 0 {
		return shipment, false, nil
	}

	preferredEmail := strings.ToLower(strings.TrimSpace(os.Getenv("MOCK_SHIPPER_EMAIL")))
	if preferredEmail == "" {
		preferredEmail = "shipper.demo@gmail.com"
	}
	var shipper models.User
	err = tx.Model(&models.User{}).
		Select("users.*").
		Joins("JOIN shippers s ON s.user_id = users.user_id AND s.deleted_at IS NULL").
		Joins("JOIN user_roles ur ON ur.user_id = users.user_id").
		Joins("JOIN roles r ON r.role_id = ur.role_id").
		Where("r.role_name = ? AND users.status = ?", "Shipper", "active").
		Order(clause.OrderBy{Expression: clause.Expr{SQL: "CASE WHEN LOWER(users.email) = LOWER(?) THEN 0 ELSE 1 END", Vars: []interface{}{preferredEmail}}}).
		Order("users.user_id ASC").
		First(&shipper).Error
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return models.Shipment{}, false, errors.New("không có Shipper đang hoạt động; hãy tạo hoặc mở khóa ít nhất một Shipper")
		}
		return models.Shipment{}, false, fmt.Errorf("không thể tìm Shipper phù hợp: %w", err)
	}

	statusCode := strings.TrimSpace(order.Status.StatusCode)
	if statusCode == "" {
		statusCode = "PENDING_PICKUP"
	}
	var shipmentStatus models.ShipmentStatus
	if err := tx.Where("status_code = ?", statusCode).First(&shipmentStatus).Error; err != nil {
		if err := tx.Where("status_code = ?", "PENDING_PICKUP").First(&shipmentStatus).Error; err != nil {
			return models.Shipment{}, false, errors.New("chưa khởi tạo trạng thái giao nhận PENDING_PICKUP")
		}
	}

	assignedNow := true
	if !shipmentExists {
		trackingCode = strings.TrimSpace(trackingCode)
		if trackingCode == "" {
			trackingCode = "SF-" + strings.TrimSpace(order.OrderCode)
		}
		if trackingCode == "" || len(trackingCode) > 255 {
			return models.Shipment{}, false, errors.New("mã tra cứu vận đơn không hợp lệ (tối đa 255 ký tự)")
		}
		shipperID := shipper.UserID
		shipment = models.Shipment{
			OrderID:      order.OrderID,
			TrackingCode: trackingCode,
			ShipperID:    &shipperID,
			StatusID:     shipmentStatus.StatusID,
			CODAmount:    codAmount,
		}
		if err := tx.Create(&shipment).Error; err != nil {
			return models.Shipment{}, false, fmt.Errorf("không thể tạo thông tin giao nhận: %w", err)
		}
	} else {
		updates := map[string]interface{}{"shipper_id": shipper.UserID}
		if shipment.StatusID == 0 {
			updates["status_id"] = shipmentStatus.StatusID
		}
		if strings.TrimSpace(shipment.TrackingCode) == "" {
			trackingCode = strings.TrimSpace(trackingCode)
			if trackingCode == "" {
				trackingCode = "SF-" + strings.TrimSpace(order.OrderCode)
			}
			if trackingCode == "" || len(trackingCode) > 255 {
				return models.Shipment{}, false, errors.New("mã tra cứu vận đơn không hợp lệ (tối đa 255 ký tự)")
			}
			updates["tracking_code"] = trackingCode
		}
		if shipment.CODAmount == 0 && codAmount > 0 {
			updates["cod_amount"] = codAmount
		}
		if err := tx.Model(&shipment).Updates(updates).Error; err != nil {
			return models.Shipment{}, false, fmt.Errorf("không thể cập nhật phân công Shipper: %w", err)
		}
		if err := tx.First(&shipment, shipment.ShipmentID).Error; err != nil {
			return models.Shipment{}, false, err
		}
	}

	if assignedNow {
		event := models.ShipmentTrackingEvent{
			ShipmentID: shipment.ShipmentID,
			StatusID:   shipment.StatusID,
			ScannedAt:  time.Now(),
			Note:       "Hệ thống tự động phân công Shipper.",
		}
		if err := tx.Create(&event).Error; err != nil {
			return models.Shipment{}, false, fmt.Errorf("đã phân công nhưng không thể ghi lịch sử giao nhận: %w", err)
		}
	}

	return shipment, assignedNow, nil
}
