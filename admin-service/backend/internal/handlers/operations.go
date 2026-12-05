package handlers

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"shipment-admin/backend/internal/models"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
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
func filteredOrders(c *gin.Context) *gorm.DB {
	q := db().Table("orders").Joins("LEFT JOIN order_statuses os ON os.status_id=orders.status_id").Joins("LEFT JOIN shipments sh ON sh.order_id=orders.order_id").Joins("LEFT JOIN users sender ON sender.user_id=orders.customer_id")
	if v := strings.TrimSpace(c.Query("q")); v != "" {
		like := "%" + v + "%"
		q = q.Where("orders.order_code ILIKE ? OR sh.tracking_code ILIKE ? OR sender.full_name ILIKE ? OR sender.phone ILIKE ? OR orders.receiver_phone ILIKE ? OR orders.receiver_name ILIKE ? OR orders.customer_id IN (SELECT user_id FROM shops WHERE shop_name ILIKE ?)", like, like, like, like, like, like, like)
	}
	for key, col := range map[string]string{"status": "os.status_code", "shipper": "sh.shipper_id", "warehouse": "sh.current_warehouse_id", "customer": "orders.customer_id", "area": "orders.area"} {
		if v := c.Query(key); v != "" {
			q = q.Where(col+" = ?", v)
		}
	}
	if v := c.Query("from"); v != "" {
		q = q.Where("orders.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')", v)
	}
	if v := c.Query("to"); v != "" {
		q = q.Where("orders.created_at < ((?::date + interval '1 day') AT TIME ZONE 'Asia/Ho_Chi_Minh')", v)
	}
	return q
}
func ListOrders(c *gin.Context) {
	p, l := paging(c)
	var total int64
	if err := filteredOrders(c).Count(&total).Error; err != nil {
		bad(c, 400, "Bộ lọc không hợp lệ")
		return
	}
	rows := []models.Order{}
	if err := filteredOrders(c).Select("orders.*").Preload("Customer").Preload("Status").Preload("Shipment").Preload("Shipment.Status").Preload("Shipment.Shipper").Preload("Shipment.CurrentWarehouse").Order("orders.created_at DESC, orders.order_id DESC").Offset((p - 1) * l).Limit(l).Find(&rows).Error; err != nil {
		bad(c, 500, "Không tải được vận đơn")
		return
	}
	c.JSON(200, gin.H{"data": rows, "pagination": gin.H{"page": p, "limit": l, "total": total}})
}
func Options(c *gin.Context) {
	type Option struct {
		Value uint   `json:"value"`
		Label string `json:"label"`
	}
	out := gin.H{}
	for key, sql := range map[string]string{
		"customers":  "SELECT DISTINCT u.user_id AS value, u.full_name || ' · ' || u.email AS label FROM users u JOIN user_roles ur ON ur.user_id=u.user_id JOIN roles r ON r.role_id=ur.role_id WHERE u.status='active' AND r.role_name IN ('Customer','Shop') ORDER BY label",
		"shippers":   "SELECT u.user_id AS value,u.full_name AS label FROM users u JOIN shippers s ON s.user_id=u.user_id WHERE u.status='active' AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id=ur.role_id WHERE ur.user_id=u.user_id AND r.role_name='Shipper') ORDER BY label",
		"warehouses": "SELECT warehouse_id AS value,warehouse_name AS label FROM warehouses WHERE status='active' ORDER BY label",
	} {
		rows := []Option{}
		if err := db().Raw(sql).Scan(&rows).Error; err != nil {
			bad(c, 500, "Không tải được danh mục")
			return
		}
		out[key] = rows
	}
	c.JSON(200, gin.H{"data": out})
}
func randomCode() (string, error) {
	buf := make([]byte, 8)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return strings.ToUpper(hex.EncodeToString(buf)), nil
}
func CreateOrder(c *gin.Context) {
	var in struct {
		CustomerID      uint    `json:"customer_id" binding:"required"`
		SenderName      string  `json:"sender_name" binding:"required,max=255"`
		SenderPhone     string  `json:"sender_phone" binding:"required,max=30"`
		SenderAddress   string  `json:"sender_address" binding:"required,max=500"`
		ReceiverName    string  `json:"receiver_name" binding:"required,max=255"`
		ReceiverPhone   string  `json:"receiver_phone" binding:"required,max=30"`
		ReceiverAddress string  `json:"receiver_address" binding:"required,max=500"`
		Area            string  `json:"area" binding:"required,max=255"`
		Goods           string  `json:"goods" binding:"required,max=255"`
		Weight          float64 `json:"weight" binding:"gt=0,lte=1000000"`
		TotalAmount     float64 `json:"total_amount" binding:"gte=0,lte=9999999999999"`
		COD             float64 `json:"cod_amount" binding:"gte=0,lte=9999999999999"`
		PaymentMethod   string  `json:"payment_method" binding:"required,oneof=COD PREPAID"`
		Note            string  `json:"note" binding:"max=2000"`
	}
	if c.ShouldBindJSON(&in) != nil {
		bad(c, 400, "Kiểm tra đầy đủ thông tin vận đơn và số tiền")
		return
	}
	code, err := randomCode()
	if err != nil {
		bad(c, 500, "Không tạo được mã vận đơn")
		return
	}
	actor := c.GetUint("user_id")
	var o models.Order
	err = db().Transaction(func(tx *gorm.DB) error {
		var u models.User
		if e := tx.Preload("Roles").First(&u, in.CustomerID).Error; e != nil {
			return e
		}
		if u.Status != "active" || (!hasRole(roleNames(u.Roles), "Shop") && !hasRole(roleNames(u.Roles), "Customer")) {
			return errors.New("Tài khoản gửi không hợp lệ")
		}
		var st models.OrderStatus
		var ss models.ShipmentStatus
		if e := tx.Where("status_code=?", "PENDING_PICKUP").First(&st).Error; e != nil {
			return e
		}
		if e := tx.Where("status_code=?", "PENDING_PICKUP").First(&ss).Error; e != nil {
			return e
		}
		o = models.Order{OrderCode: "VD-" + code, CustomerID: in.CustomerID, StatusID: st.StatusID, SenderName: in.SenderName, SenderPhone: in.SenderPhone, SenderAddress: in.SenderAddress, ReceiverName: in.ReceiverName, ReceiverPhone: in.ReceiverPhone, ReceiverAddress: in.ReceiverAddress, Area: in.Area, Goods: in.Goods, Weight: in.Weight, Note: in.Note, TotalAmount: in.TotalAmount, PaymentMethod: in.PaymentMethod}
		if e := tx.Create(&o).Error; e != nil {
			return e
		}
		sh := models.Shipment{OrderID: o.OrderID, TrackingCode: "TRK-" + code, StatusID: ss.StatusID, CODAmount: in.COD}
		if e := tx.Create(&sh).Error; e != nil {
			return e
		}
		if e := tx.Create(&models.OrderStatusHistory{OrderID: o.OrderID, NewStatusID: st.StatusID, ChangedBy: &actor, ChangedAt: time.Now(), Note: "Admin tiếp nhận vận đơn"}).Error; e != nil {
			return e
		}
		return tx.Create(&models.ShipmentTrackingEvent{ShipmentID: sh.ShipmentID, StatusID: ss.StatusID, ScannedBy: &actor, ScannedAt: time.Now(), Note: "Tiếp nhận vận đơn"}).Error
	})
	if err != nil {
		bad(c, 400, "Không tạo được vận đơn. Kiểm tra tài khoản gửi và thông tin nhập.")
		return
	}
	c.JSON(201, gin.H{"data": o, "message": "Đã tiếp nhận vận đơn"})
}

var transitions = map[string][]string{"PENDING_PICKUP": {"PICKED_UP", "IN_WAREHOUSE", "CANCELLED"}, "PICKED_UP": {"IN_WAREHOUSE", "DELIVERING"}, "IN_WAREHOUSE": {"OUT_WAREHOUSE"}, "OUT_WAREHOUSE": {"IN_WAREHOUSE", "WAITING_DELIVERY"}, "WAITING_DELIVERY": {"DELIVERING"}, "DELIVERING": {"DELIVERED", "FAILED"}, "FAILED": {"WAITING_DELIVERY"}}

var shipperTransitions = map[string][]string{
	"PENDING_PICKUP":   {"PICKED_UP"},
	"PICKED_UP":        {"DELIVERING"},
	"WAITING_DELIVERY": {"DELIVERING"},
	"DELIVERING":       {"DELIVERED", "FAILED"},
}

func ChangeOrderStatus(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in struct {
		Status string `json:"status" binding:"required"`
		Note   string `json:"note" binding:"max=2000"`
	}
	if c.ShouldBindJSON(&in) != nil {
		bad(c, 400, "Trạng thái không hợp lệ")
		return
	}
	actor := c.GetUint("user_id")
	err := db().Transaction(func(tx *gorm.DB) error {
		var o models.Order
		if e := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Preload("Status").First(&o, id).Error; e != nil {
			return e
		}
		if !hasRole(transitions[o.Status.StatusCode], in.Status) {
			return errors.New("Không được chuyển sang trạng thái này")
		}
		if (in.Status == "FAILED" || in.Status == "CANCELLED") && strings.TrimSpace(in.Note) == "" {
			return errors.New("Bắt buộc nhập lý do")
		}
		var sh models.Shipment
		if e := tx.Where("order_id=?", id).First(&sh).Error; e != nil {
			return e
		}
		if in.Status == "DELIVERING" || in.Status == "PICKED_UP" {
			if sh.ShipperID == nil {
				return errors.New("Cần phân công shipper trước")
			}
			var n int64
			if e := tx.Model(&models.User{}).Where("user_id=? AND status='active'", *sh.ShipperID).Count(&n).Error; e != nil {
				return e
			}
			if n == 0 {
				return errors.New("Tài khoản nhân viên vận chuyển đã bị khóa")
			}
		}
		if in.Status == "IN_WAREHOUSE" {
			if sh.CurrentWarehouseID == nil {
				return errors.New("Cần chọn kho trước")
			}
			var n int64
			if e := tx.Model(&models.Warehouse{}).Where("warehouse_id=? AND status='active'", *sh.CurrentWarehouseID).Count(&n).Error; e != nil {
				return e
			}
			if n == 0 {
				return errors.New("Kho đã ngừng hoạt động")
			}
		}
		var st models.OrderStatus
		var ss models.ShipmentStatus
		if e := tx.Where("status_code=?", in.Status).First(&st).Error; e != nil {
			return e
		}
		if e := tx.Where("status_code=?", in.Status).First(&ss).Error; e != nil {
			return e
		}
		old := o.StatusID
		if e := tx.Model(&o).Update("status_id", st.StatusID).Error; e != nil {
			return e
		}
		now := time.Now()
		changes := map[string]interface{}{"status_id": ss.StatusID}
		if in.Status == "DELIVERED" {
			changes["delivered_at"] = now
		}
		if e := tx.Model(&sh).Updates(changes).Error; e != nil {
			return e
		}
		if e := tx.Create(&models.OrderStatusHistory{OrderID: id, OldStatusID: &old, NewStatusID: st.StatusID, ChangedBy: &actor, ChangedAt: now, Note: in.Note}).Error; e != nil {
			return e
		}
		return tx.Create(&models.ShipmentTrackingEvent{ShipmentID: sh.ShipmentID, StatusID: ss.StatusID, WarehouseID: sh.CurrentWarehouseID, ScannedBy: &actor, ScannedAt: now, Note: in.Note}).Error
	})
	if err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Không tìm thấy vận đơn hoặc trạng thái")
			return
		}
		bad(c, 400, "Không thể chuyển trạng thái. Kiểm tra quy trình, kho, shipper và lý do.")
		return
	}
	c.JSON(200, gin.H{"message": "Đã cập nhật trạng thái và lịch sử"})
}
func DispatchOrder(c *gin.Context) {
	id, ok := parseID(c)
	if !ok {
		return
	}
	var in struct {
		ShipperID   *uint `json:"shipper_id"`
		WarehouseID *uint `json:"warehouse_id"`
	}
	if c.ShouldBindJSON(&in) != nil || (in.ShipperID == nil && in.WarehouseID == nil) {
		bad(c, 400, "Vui lòng chọn ít nhất một mục: nhân viên vận chuyển hoặc kho")
		return
	}

	actor := c.GetUint("user_id")
	validationMessage := ""
	err := db().Transaction(func(tx *gorm.DB) error {
		var order models.Order
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).Preload("Status").First(&order, id).Error; err != nil {
			return err
		}
		if hasRole([]string{"DELIVERED", "CANCELLED", "DELIVERING"}, order.Status.StatusCode) {
			validationMessage = "Không thể điều phối vận đơn ở trạng thái hiện tại"
			return errors.New(validationMessage)
		}

		var shipment models.Shipment
		if err := tx.Where("order_id = ?", id).First(&shipment).Error; err != nil {
			if errors.Is(err, gorm.ErrRecordNotFound) {
				validationMessage = "Vận đơn chưa có thông tin giao nhận. Vui lòng kiểm tra lại vận đơn"
			}
			return err
		}

		updates := map[string]interface{}{}
		if in.ShipperID != nil && *in.ShipperID > 0 {
			var user models.User
			if err := tx.Preload("Roles").First(&user, *in.ShipperID).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					validationMessage = "Không tìm thấy nhân viên vận chuyển đã chọn"
				}
				return err
			}
			if user.Status != "active" || !hasRole(roleNames(user.Roles), "Shipper") {
				validationMessage = "Nhân viên vận chuyển không hoạt động hoặc chưa được cấp đúng vai trò"
				return errors.New(validationMessage)
			}
			var profileCount int64
			if err := tx.Model(&models.Shipper{}).Where("user_id = ?", user.UserID).Count(&profileCount).Error; err != nil {
				return err
			}
			if profileCount == 0 {
				validationMessage = "Nhân viên chưa có hồ sơ vận chuyển. Vui lòng kiểm tra mục Quản lý nhân viên vận chuyển"
				return errors.New(validationMessage)
			}
			updates["shipper_id"] = user.UserID
		}

		if in.WarehouseID != nil && *in.WarehouseID > 0 {
			var warehouse models.Warehouse
			if err := tx.First(&warehouse, *in.WarehouseID).Error; err != nil {
				if errors.Is(err, gorm.ErrRecordNotFound) {
					validationMessage = "Không tìm thấy kho đã chọn"
				}
				return err
			}
			if warehouse.Status != "active" {
				validationMessage = "Kho đã ngừng hoạt động, vui lòng chọn kho khác"
				return errors.New(validationMessage)
			}
			updates["current_warehouse_id"] = warehouse.WarehouseID
		}

		if len(updates) == 0 {
			validationMessage = "Vui lòng chọn nhân viên vận chuyển hoặc kho hợp lệ"
			return errors.New(validationMessage)
		}
		if err := tx.Model(&shipment).Updates(updates).Error; err != nil {
			return err
		}
		return tx.Create(&models.OrderStatusHistory{
			OrderID: order.OrderID, OldStatusID: &order.StatusID, NewStatusID: order.StatusID,
			ChangedBy: &actor, ChangedAt: time.Now(), Note: "Cập nhật điều phối kho / shipper",
		}).Error
	})

	if err != nil {
		if validationMessage != "" {
			bad(c, 400, validationMessage)
			return
		}
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, 404, "Không tìm thấy vận đơn cần điều phối")
			return
		}
		bad(c, 500, "Không thể lưu điều phối. Vui lòng kiểm tra dữ liệu và kết nối cơ sở dữ liệu")
		return
	}
	c.JSON(200, gin.H{"message": "Đã lưu điều phối"})
}

type CountRow struct {
	Code      string `json:"code"`
	Label     string `json:"label"`
	Total     int64  `json:"total"`
	Delivered int64  `json:"delivered"`
	Failed    int64  `json:"failed"`
}

func Statistics(c *gin.Context) {
	status := []CountRow{}
	if e := filteredOrders(c).Select("os.status_code AS code,os.status_name AS label,COUNT(*) AS total").Group("os.status_code,os.status_name").Scan(&status).Error; e != nil {
		bad(c, 400, "Không tải được thống kê, kiểm tra bộ lọc")
		return
	}
	var total, delivered, failed, delivering, pending, cancelled int64
	for _, row := range status {
		total += row.Total
		switch row.Code {
		case "DELIVERED":
			delivered = row.Total
		case "FAILED":
			failed = row.Total
		case "DELIVERING":
			delivering = row.Total
		case "CANCELLED":
			cancelled = row.Total
		default:
			pending += row.Total
		}
	}
	groups := gin.H{}
	for k, expr := range map[string]string{"shippers": "COALESCE((SELECT full_name FROM users WHERE user_id=sh.shipper_id),'Chưa phân công')", "warehouses": "COALESCE((SELECT warehouse_name FROM warehouses WHERE warehouse_id=sh.current_warehouse_id),'Chưa có kho')", "shops": "COALESCE((SELECT shop_name FROM shops WHERE user_id=orders.customer_id),sender.full_name,'Không xác định')", "areas": "COALESCE(NULLIF(orders.area,''),'Chưa xác định')"} {
		rows := []CountRow{}
		q := filteredOrders(c).Select(expr + " AS label, COUNT(*) AS total, COUNT(*) FILTER (WHERE os.status_code='DELIVERED') AS delivered, COUNT(*) FILTER (WHERE os.status_code='FAILED') AS failed").Group("1").Order("total DESC, label ASC")
		if e := q.Scan(&rows).Error; e != nil {
			bad(c, 500, "Không tải được nhóm thống kê")
			return
		}
		groups[k] = rows
	}
	daily := []CountRow{}
	if e := filteredOrders(c).Select("to_char(orders.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS label, COUNT(*) AS total").Group("1").Order("label ASC").Scan(&daily).Error; e != nil {
		bad(c, 500, "Không tải được số liệu theo ngày")
		return
	}
	c.JSON(200, gin.H{"data": gin.H{"total": total, "delivered": delivered, "failed": failed, "delivering": delivering, "pending": pending, "cancelled": cancelled, "status": status, "groups": groups, "daily": daily}})
}
func DashboardSummary(c *gin.Context) {
	out := gin.H{}
	for k, m := range map[string]interface{}{"users": &models.User{}, "shops": &models.Shop{}, "shippers": &models.Shipper{}, "warehouses": &models.Warehouse{}} {
		var n int64
		q := db().Model(m)
		if k == "warehouses" {
			q = q.Where("status='active'")
		}
		if e := q.Count(&n).Error; e != nil {
			bad(c, 500, "Không tải được tổng quan")
			return
		}
		out[k] = n
	}
	for k, code := range map[string]string{"orders": "", "delivered": "DELIVERED", "delivering": "DELIVERING", "failed": "FAILED", "cancelled": "CANCELLED", "pending": "PENDING"} {
		var n int64
		q := db().Table("orders").Joins("JOIN order_statuses os ON os.status_id=orders.status_id")
		if code == "PENDING" {
			q = q.Where("os.status_code IN ?", []string{"PENDING_PICKUP", "PICKED_UP", "IN_WAREHOUSE", "OUT_WAREHOUSE", "WAITING_DELIVERY"})
		} else if code != "" {
			q = q.Where("os.status_code=?", code)
		}
		if e := q.Count(&n).Error; e != nil {
			bad(c, 500, "Không tải được tổng quan")
			return
		}
		out[k] = n
	}
	c.JSON(200, gin.H{"data": out})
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
