package handlers

import (
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

func hasRole(roles []string, wanted string) bool {
	for _, r := range roles {
		if r == wanted {
			return true
		}
	}
	return false
}
func paging(c *gin.Context) (int, int) {
	p, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	l, _ := strconv.Atoi(c.DefaultQuery("limit", "10"))
	if p < 1 {
		p = 1
	}
	if l < 1 || l > 100 {
		l = 10
	}
	return p, l
}

var shipperTransitions = map[string][]string{
	"PENDING_PICKUP":   {"PICKED_UP"},
	"PICKED_UP":        {"DELIVERING"},
	"WAITING_DELIVERY": {"DELIVERING"},
	"DELIVERING":       {"DELIVERED", "FAILED"},
}

// ShipperOrders returns only the orders assigned to the signed-in delivery employee.
func ShipperOrders(c *gin.Context) {
	page, limit := paging(c)
	userID := c.GetUint("user_id")
	query := db().Table("orders").
		Joins("JOIN shipments sh ON sh.order_id = orders.order_id").
		Joins("JOIN order_statuses os ON os.status_id = orders.status_id").
		Where("sh.shipper_id = ?", userID)

	if keyword := strings.TrimSpace(c.Query("q")); keyword != "" {
		like := "%" + keyword + "%"
		query = query.Where(
			"orders.order_code ILIKE ? OR sh.tracking_code ILIKE ? OR orders.receiver_name ILIKE ? OR orders.receiver_phone ILIKE ?",
			like, like, like, like,
		)
	}
	if status := strings.TrimSpace(c.Query("status")); status != "" {
		query = query.Where("os.status_code = ?", status)
	}

	var total int64
	if err := query.Count(&total).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách vận đơn được phân công")
		return
	}
	rows := []models.Order{}
	if err := query.Select("orders.*").
		Preload("Customer").Preload("Status").Preload("Shipment").
		Preload("Shipment.Status").Preload("Shipment.CurrentWarehouse").
		Order("orders.created_at DESC, orders.order_id DESC").
		Offset((page - 1) * limit).Limit(limit).Find(&rows).Error; err != nil {
		bad(c, 500, "Không thể tải danh sách vận đơn được phân công")
		return
	}

	type SummaryRow struct {
		Code  string `json:"code"`
		Total int64  `json:"total"`
	}
	summaryRows := []SummaryRow{}
	if err := db().Table("orders").
		Select("os.status_code AS code, COUNT(*) AS total").
		Joins("JOIN shipments sh ON sh.order_id = orders.order_id").
		Joins("JOIN order_statuses os ON os.status_id = orders.status_id").
		Where("sh.shipper_id = ?", userID).
		Group("os.status_code").Scan(&summaryRows).Error; err != nil {
		bad(c, 500, "Không thể tải thống kê vận đơn")
		return
	}
	summary := map[string]int64{}
	for _, row := range summaryRows {
		summary[row.Code] = row.Total
	}
	c.JSON(200, gin.H{
		"data":       rows,
		"pagination": gin.H{"page": page, "limit": limit, "total": total},
		"summary":    summary,
	})
}

// UpdateShipperOrderStatus limits delivery employees to pickup and delivery actions.
func UpdateShipperOrderStatus(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var input struct {
		Status string `json:"status" binding:"required"`
		Note   string `json:"note" binding:"max=2000"`
	}
	if c.ShouldBindJSON(&input) != nil {
		bad(c, 400, "Thông tin cập nhật trạng thái chưa hợp lệ")
		return
	}
	actor := c.GetUint("user_id")
	err := db().Transaction(func(tx *gorm.DB) error {
		var shipment models.Shipment
		if err := tx.Where("order_id = ? AND shipper_id = ?", id, actor).First(&shipment).Error; err != nil {
			return gorm.ErrRecordNotFound
		}
		var order models.Order
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			Preload("Status").First(&order, id).Error; err != nil {
			return err
		}
		if !hasRole(shipperTransitions[order.Status.StatusCode], input.Status) {
			return errors.New("Trạng thái hiện tại không cho phép thực hiện thao tác này")
		}
		if input.Status == "FAILED" && strings.TrimSpace(input.Note) == "" {
			return errors.New("Vui lòng nhập lý do giao hàng thất bại")
		}
		var orderStatus models.OrderStatus
		if err := tx.Where("status_code = ?", input.Status).First(&orderStatus).Error; err != nil {
			return err
		}
		var shipmentStatus models.ShipmentStatus
		if err := tx.Where("status_code = ?", input.Status).First(&shipmentStatus).Error; err != nil {
			return err
		}

		oldStatusID := order.StatusID
		now := time.Now()
		if err := tx.Model(&order).Update("status_id", orderStatus.StatusID).Error; err != nil {
			return err
		}
		shipmentUpdates := map[string]interface{}{"status_id": shipmentStatus.StatusID}
		if input.Status == "DELIVERED" {
			shipmentUpdates["delivered_at"] = now
		}
		if err := tx.Model(&shipment).Updates(shipmentUpdates).Error; err != nil {
			return err
		}
		if err := tx.Create(&models.OrderStatusHistory{
			OrderID: order.OrderID, OldStatusID: &oldStatusID, NewStatusID: orderStatus.StatusID,
			ChangedBy: &actor, ChangedAt: now, Note: input.Note,
		}).Error; err != nil {
			return err
		}
		return tx.Create(&models.ShipmentTrackingEvent{
			ShipmentID: shipment.ShipmentID, StatusID: shipmentStatus.StatusID,
			WarehouseID: shipment.CurrentWarehouseID, ScannedBy: &actor,
			ScannedAt: now, Note: input.Note,
		}).Error
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Không tìm thấy vận đơn")
			return
		}
		bad(c, 400, err.Error())
		return
	}
	c.JSON(200, gin.H{"message": "Đã cập nhật trạng thái vận đơn"})
}
