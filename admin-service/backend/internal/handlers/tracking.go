package handlers

import (
	"errors"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/gorilla/websocket"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
	"shipment-admin/backend/internal/tracking"
)

type shipperLocationInput struct {
	Latitude   *float64   `json:"latitude"`
	Longitude  *float64   `json:"longitude"`
	AccuracyM  *float64   `json:"accuracy_m"`
	SpeedMPS   *float64   `json:"speed_mps"`
	HeadingDeg *float64   `json:"heading_deg"`
	RecordedAt *time.Time `json:"recorded_at"`
}

// SubmitShipperLocation accepts GPS only from the authenticated Shipper account.
// The client never chooses the user ID; it is read from the verified JWT.
func SubmitShipperLocation(c *gin.Context) {
	var input shipperLocationInput
	if err := c.ShouldBindJSON(&input); err != nil || input.Latitude == nil || input.Longitude == nil {
		bad(c, http.StatusBadRequest, "Thiếu hoặc sai định dạng latitude/longitude")
		return
	}
	if *input.Latitude < -90 || *input.Latitude > 90 || *input.Longitude < -180 || *input.Longitude > 180 {
		bad(c, http.StatusBadRequest, "Tọa độ GPS nằm ngoài phạm vi hợp lệ")
		return
	}
	if input.AccuracyM != nil && (*input.AccuracyM < 0 || *input.AccuracyM > 100000) {
		bad(c, http.StatusBadRequest, "Độ chính xác GPS không hợp lệ")
		return
	}
	if input.SpeedMPS != nil && *input.SpeedMPS < 0 {
		bad(c, http.StatusBadRequest, "Tốc độ GPS không hợp lệ")
		return
	}

	userID := c.GetUint("user_id")
	var shipper models.Shipper
	if err := db().Preload("User").Where("user_id = ?", userID).First(&shipper).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			bad(c, http.StatusForbidden, "Tài khoản chưa có hồ sơ Shipper đang hoạt động")
			return
		}
		bad(c, http.StatusInternalServerError, "Không thể xác minh hồ sơ Shipper")
		return
	}

	recordedAt := time.Now()
	if input.RecordedAt != nil {
		recordedAt = *input.RecordedAt
	}
	now := time.Now()
	if recordedAt.Before(now.Add(-10*time.Minute)) || recordedAt.After(now.Add(1*time.Minute)) {
		bad(c, http.StatusBadRequest, "Thời điểm GPS không hợp lệ hoặc đã quá cũ")
		return
	}

	event := tracking.LocationEvent{
		Event: "shipper.location.updated", UserID: userID,
		FullName: shipper.User.FullName, VehiclePlate: shipper.VehiclePlate, Area: shipper.Area,
		Latitude: *input.Latitude, Longitude: *input.Longitude,
		AccuracyM: input.AccuracyM, SpeedMPS: input.SpeedMPS, HeadingDeg: input.HeadingDeg,
		RecordedAt: recordedAt, ReceivedAt: now,
	}
	if err := tracking.PublishLocation(c.Request.Context(), event); err != nil {
		bad(c, http.StatusServiceUnavailable, "Chưa gửi được vị trí vào Kafka. Kiểm tra Kafka tại localhost:9092 rồi thử lại")
		return
	}
	c.JSON(http.StatusAccepted, gin.H{"message": "Đã gửi vị trí GPS vào Kafka", "data": gin.H{"shipper_user_id": userID, "recorded_at": recordedAt}})
}

type trackingLocationDTO struct {
	UserID       uint      `json:"shipper_user_id"`
	FullName     string    `json:"shipper_name"`
	VehiclePlate string    `json:"vehicle_plate"`
	Area         string    `json:"area"`
	Latitude     float64   `json:"latitude"`
	Longitude    float64   `json:"longitude"`
	AccuracyM    *float64  `json:"accuracy_m,omitempty"`
	SpeedMPS     *float64  `json:"speed_mps,omitempty"`
	HeadingDeg   *float64  `json:"heading_deg,omitempty"`
	RecordedAt   time.Time `json:"recorded_at"`
	ReceivedAt   time.Time `json:"received_at"`
}

func ListTrackingLocations(c *gin.Context) {
	locations := make([]trackingLocationDTO, 0)
	err := db().Table("shipper_locations AS sl").
		Select("sl.user_id AS user_id, u.full_name, COALESCE(s.vehicle_plate, '') AS vehicle_plate, COALESCE(s.area, '') AS area, sl.latitude, sl.longitude, sl.accuracy_m, sl.speed_mps, sl.heading_deg, sl.recorded_at, sl.received_at").
		Joins("JOIN users u ON u.user_id = sl.user_id").
		Joins("LEFT JOIN shippers s ON s.user_id = u.user_id AND s.deleted_at IS NULL").
		Where("u.status = ?", "active").
		Order("sl.received_at DESC").
		Scan(&locations).Error
	if err != nil {
		bad(c, http.StatusInternalServerError, "Không thể tải vị trí Shipper")
		return
	}
	c.JSON(http.StatusOK, gin.H{"data": locations})
}

func CreateTrackingWSTicket(c *gin.Context) {
	ticket, err := tracking.IssueTicket(c.GetUint("user_id"))
	if err != nil {
		bad(c, http.StatusInternalServerError, "Không thể tạo phiên theo dõi bản đồ")
		return
	}
	c.JSON(http.StatusOK, gin.H{"ticket": ticket, "expires_in_seconds": 30})
}

var trackingUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin:     tracking.CheckOrigin,
}

// TrackingWebSocket uses a short-lived one-use ticket obtained from an authenticated Admin API.
func TrackingWebSocket(c *gin.Context) {
	userID, ok := tracking.ConsumeTicket(c.Query("ticket"))
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Phiên WebSocket không hợp lệ hoặc đã hết hạn"})
		return
	}
	var user models.User
	if err := db().Preload("Roles").First(&user, userID).Error; err != nil || user.Status != "active" {
		c.JSON(http.StatusUnauthorized, gin.H{"message": "Tài khoản quản trị không còn hoạt động"})
		return
	}
	isAdmin := false
	for _, role := range user.Roles {
		if role.RoleName == "Admin" {
			isAdmin = true
			break
		}
	}
	if !isAdmin {
		c.JSON(http.StatusForbidden, gin.H{"message": "Chỉ Admin được theo dõi bản đồ"})
		return
	}
	conn, err := trackingUpgrader.Upgrade(c.Writer, c.Request, nil)
	if err != nil {
		return
	}
	tracking.DefaultHub.Serve(conn)
}
