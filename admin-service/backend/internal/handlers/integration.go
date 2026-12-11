package handlers

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

type integrationOrderInput struct {
	CustomerID      uint    `json:"customer_id" binding:"required"`
	OrderCode       string  `json:"order_code" binding:"required,max=255"`
	TrackingCode    string  `json:"tracking_code" binding:"omitempty,max=255"`
	SenderName      string  `json:"sender_name" binding:"max=255"`
	SenderPhone     string  `json:"sender_phone" binding:"max=30"`
	SenderAddress   string  `json:"sender_address" binding:"max=500"`
	ReceiverName    string  `json:"receiver_name" binding:"required,max=255"`
	ReceiverPhone   string  `json:"receiver_phone" binding:"max=30"`
	ReceiverAddress string  `json:"receiver_address" binding:"max=500"`
	Area            string  `json:"area" binding:"max=255"`
	Goods           string  `json:"goods" binding:"max=255"`
	Weight          float64 `json:"weight" binding:"gte=0"`
	Note            string  `json:"note" binding:"max=4000"`
	TotalAmount     float64 `json:"total_amount" binding:"gte=0"`
	CODAmount       float64 `json:"cod_amount" binding:"gte=0"`
	PaymentMethod   string  `json:"payment_method" binding:"max=100"`
}

// CreateOrderAndAssignShipper is the server-to-server entry point for the
// Customer/Client service. It creates an order and its shipment atomically,
// then assigns the configured demo Shipper (or an active fallback Shipper).
// Repeating the same order_code for the same customer is safe and idempotent.
func CreateOrderAndAssignShipper(c *gin.Context) {
	var input integrationOrderInput
	if err := c.ShouldBindJSON(&input); err != nil {
		bad(c, http.StatusBadRequest, "Dữ liệu đặt hàng chưa hợp lệ")
		return
	}
	input.OrderCode = strings.TrimSpace(input.OrderCode)
	input.TrackingCode = strings.TrimSpace(input.TrackingCode)
	input.ReceiverName = strings.TrimSpace(input.ReceiverName)
	if input.OrderCode == "" || input.ReceiverName == "" {
		bad(c, http.StatusBadRequest, "Mã đơn và tên người nhận không được để trống")
		return
	}
	if input.Weight < 0 || input.TotalAmount < 0 || input.CODAmount < 0 {
		bad(c, http.StatusBadRequest, "Khối lượng và số tiền không được âm")
		return
	}

	var order models.Order
	created := false
	err := db().Transaction(func(tx *gorm.DB) error {
		err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Preload("Status").Where("order_code = ?", input.OrderCode).First(&order).Error
		if err == nil {
			if order.CustomerID != input.CustomerID {
				return errors.New("mã đơn đã được sử dụng bởi một khách hàng khác")
			}
		} else if !errors.Is(err, gorm.ErrRecordNotFound) {
			return err
		} else {
			var customer models.User
			if err := tx.First(&customer, input.CustomerID).Error; err != nil {
				return errors.New("customer_id không tồn tại trong cơ sở dữ liệu dùng chung với Admin Service")
			}
			if customer.Status != "active" {
				return errors.New("tài khoản khách hàng không hoạt động")
			}
			var orderStatus models.OrderStatus
			if err := tx.Where("status_code = ?", "PENDING_PICKUP").First(&orderStatus).Error; err != nil {
				return errors.New("chưa khởi tạo trạng thái đơn hàng PENDING_PICKUP")
			}

			order = models.Order{
				SenderName:      strings.TrimSpace(input.SenderName),
				SenderPhone:     strings.TrimSpace(input.SenderPhone),
				SenderAddress:   strings.TrimSpace(input.SenderAddress),
				ReceiverName:    input.ReceiverName,
				ReceiverPhone:   strings.TrimSpace(input.ReceiverPhone),
				ReceiverAddress: strings.TrimSpace(input.ReceiverAddress),
				Area:            strings.TrimSpace(input.Area),
				Goods:           strings.TrimSpace(input.Goods),
				Weight:          input.Weight,
				Note:            strings.TrimSpace(input.Note),
				OrderCode:       input.OrderCode,
				CustomerID:      input.CustomerID,
				StatusID:        orderStatus.StatusID,
				TotalAmount:     input.TotalAmount,
				PaymentMethod:   strings.TrimSpace(input.PaymentMethod),
				Status:          orderStatus,
			}
			if err := tx.Create(&order).Error; err != nil {
				return err
			}
			created = true
			if err := tx.Create(&models.OrderStatusHistory{
				OrderID: order.OrderID, NewStatusID: orderStatus.StatusID,
				ChangedAt: time.Now(), Note: "Đơn hàng được tạo từ dịch vụ đặt hàng.",
			}).Error; err != nil {
				return err
			}
		}

		if _, _, err := ensureOrderHasShipper(tx, &order, input.TrackingCode, input.CODAmount); err != nil {
			return err
		}
		return tx.Preload("Customer").Preload("Status").Preload("Shipment.Status").Preload("Shipment.Shipper").First(&order, order.OrderID).Error
	})
	if err != nil {
		bad(c, http.StatusBadRequest, err.Error())
		return
	}

	status := http.StatusOK
	message := "Đơn hàng đã tồn tại; hệ thống đã kiểm tra phân công Shipper"
	if created {
		status = http.StatusCreated
		message = "Đặt đơn thành công và hệ thống đã tự động phân công Shipper"
	}
	c.JSON(status, gin.H{"message": message, "data": order})
}

// AssignExistingOrder is for a Customer service that already writes orders to
// the shared database. Call it after creating the order and pass its order_id.
func AssignExistingOrder(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var order models.Order
	assignedNow := false
	err := db().Transaction(func(tx *gorm.DB) error {
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Preload("Status").First(&order, id).Error; err != nil {
			return err
		}
		_, newlyAssigned, err := ensureOrderHasShipper(tx, &order, "", 0)
		if err != nil {
			return err
		}
		assignedNow = newlyAssigned
		return tx.Preload("Customer").Preload("Status").Preload("Shipment.Status").Preload("Shipment.Shipper").First(&order, id).Error
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, http.StatusNotFound, "Không tìm thấy đơn hàng cần phân công")
			return
		}
		bad(c, http.StatusBadRequest, err.Error())
		return
	}
	message := "Đơn hàng đã có Shipper; không thay đổi phân công hiện tại"
	if assignedNow {
		message = "Đã tự động phân công Shipper cho đơn hàng"
	}
	c.JSON(http.StatusOK, gin.H{"message": message, "data": order})
}
