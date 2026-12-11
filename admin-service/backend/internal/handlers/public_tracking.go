package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

type publicTrackingEvent struct {
	StatusCode string    `json:"status_code"`
	StatusName string    `json:"status_name"`
	OccurredAt time.Time `json:"occurred_at"`
}

// PublicTrackOrder exposes only delivery progress, not customer phone numbers,
// addresses, account data, or the assigned Shipper's personal information.
func PublicTrackOrder(c *gin.Context) {
	code := strings.TrimSpace(c.Param("code"))
	if code == "" {
		bad(c, http.StatusBadRequest, "Vui lòng nhập mã vận đơn để tra cứu")
		return
	}

	var order models.Order
	err := db().Preload("Status").Preload("Shipment.Status").
		Where("orders.order_code = ?", code).First(&order).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		err = db().Preload("Status").Preload("Shipment.Status").
			Where("orders.order_id IN (SELECT order_id FROM shipments WHERE tracking_code = ?)", code).
			First(&order).Error
	}
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, http.StatusNotFound, "Không tìm thấy vận đơn với mã tra cứu này")
			return
		}
		bad(c, http.StatusInternalServerError, "Không thể tra cứu vận đơn lúc này")
		return
	}
	if order.Shipment.ShipmentID == 0 {
		bad(c, http.StatusNotFound, "Đơn hàng chưa có thông tin giao nhận")
		return
	}

	timeline := make([]publicTrackingEvent, 0)
	err = db().Table("shipment_tracking_events ste").
		Select("ss.status_code, ss.status_name, ste.scanned_at AS occurred_at").
		Joins("JOIN shipment_statuses ss ON ss.status_id = ste.status_id").
		Where("ste.shipment_id = ?", order.Shipment.ShipmentID).
		Order("ste.scanned_at ASC, ste.event_id ASC").
		Scan(&timeline).Error
	if err != nil {
		bad(c, http.StatusInternalServerError, "Không thể tải lịch sử vận đơn")
		return
	}
	if len(timeline) == 0 {
		err = db().Table("order_status_history h").
			Select("os.status_code, os.status_name, h.changed_at AS occurred_at").
			Joins("JOIN order_statuses os ON os.status_id = h.new_status_id").
			Where("h.order_id = ?", order.OrderID).
			Order("h.changed_at ASC, h.history_id ASC").
			Scan(&timeline).Error
		if err != nil {
			bad(c, http.StatusInternalServerError, "Không thể tải lịch sử trạng thái đơn hàng")
			return
		}
	}

	c.JSON(http.StatusOK, gin.H{"data": gin.H{
		"order_code":      order.OrderCode,
		"tracking_code":   order.Shipment.TrackingCode,
		"order_status":    order.Status,
		"shipment_status": order.Shipment.Status,
		"created_at":      order.CreatedAt,
		"delivered_at":    order.Shipment.DeliveredAt,
		"timeline":        timeline,
	}})
}
