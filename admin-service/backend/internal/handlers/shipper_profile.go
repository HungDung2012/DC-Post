package handlers

import (
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"shipment-admin/backend/internal/models"
)

type shipperProfileDTO struct {
	ShipperID      uint   `json:"shipper_id"`
	UserID         uint   `json:"user_id"`
	FullName       string `json:"full_name"`
	Email          string `json:"email"`
	Phone          string `json:"phone"`
	Address        string `json:"address"`
	Area           string `json:"area"`
	VehiclePlate   string `json:"vehicle_plate"`
	IdentityNumber string `json:"identity_number"`
	Notes          string `json:"notes"`
	Status         string `json:"status"`
}

func toShipperProfile(s models.Shipper) shipperProfileDTO {
	return shipperProfileDTO{
		ShipperID: s.ShipperID, UserID: s.UserID,
		FullName: s.User.FullName, Email: s.User.Email, Phone: s.User.Phone,
		Address: s.User.Address, Area: s.Area, VehiclePlate: s.VehiclePlate,
		IdentityNumber: s.IdentityNumber, Notes: s.Notes, Status: s.User.Status,
	}
}

func GetShipperProfile(c *gin.Context) {
	userID := c.GetUint("user_id")
	var profile models.Shipper
	if err := db().Preload("User").Where("user_id = ?", userID).First(&profile).Error; err != nil {
		if err == gorm.ErrRecordNotFound {
			bad(c, 404, "Không tìm thấy hồ sơ nhân viên vận chuyển")
			return
		}
		bad(c, 500, "Không thể tải hồ sơ nhân viên vận chuyển")
		return
	}
	c.JSON(200, gin.H{"data": toShipperProfile(profile)})
}

func UpdateShipperProfile(c *gin.Context) {
	var input struct {
		FullName       string `json:"full_name" binding:"required,max=255"`
		Phone          string `json:"phone"`
		Address        string `json:"address" binding:"max=500"`
		Area           string `json:"area" binding:"max=255"`
		VehiclePlate   string `json:"vehicle_plate" binding:"max=50"`
		IdentityNumber string `json:"identity_number" binding:"max=20"`
		Notes          string `json:"notes" binding:"max=2000"`
	}
	if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.FullName) == "" {
		bad(c, 400, "Vui lòng nhập họ tên hợp lệ và kiểm tra lại thông tin")
		return
	}
	if !isValidPhone(input.Phone, false) {
		bad(c, 400, invalidPhoneMessage)
		return
	}
	userID := c.GetUint("user_id")
	var profile models.Shipper
	err := db().WithContext(c.Request.Context()).Transaction(func(tx *gorm.DB) error {
		user, err := loadStaffForChange(tx, userID)
		if err != nil {
			return err
		}
		if err := tx.Where("user_id = ?", userID).First(&profile).Error; err != nil {
			return err
		}
		if err := tx.Model(&user).Omit(clause.Associations).Updates(map[string]interface{}{
			"full_name": strings.TrimSpace(input.FullName),
			"phone":     strings.TrimSpace(input.Phone),
			"address":   strings.TrimSpace(input.Address),
		}).Error; err != nil {
			return err
		}
		return tx.Model(&profile).Updates(map[string]interface{}{
			"area":            strings.TrimSpace(input.Area),
			"vehicle_plate":   strings.TrimSpace(input.VehiclePlate),
			"identity_number": strings.TrimSpace(input.IdentityNumber),
			"notes":           strings.TrimSpace(input.Notes),
		}).Error
	})
	if err != nil {
		if err == gorm.ErrRecordNotFound {
			bad(c, 404, "Không tìm thấy hồ sơ nhân viên vận chuyển")
			return
		}
		bad(c, 400, "Không thể cập nhật hồ sơ. Số điện thoại hoặc CCCD/CMND có thể đã được sử dụng")
		return
	}
	if err := db().Preload("User").First(&profile, profile.ShipperID).Error; err != nil {
		bad(c, 500, "Đã lưu nhưng không thể tải lại hồ sơ")
		return
	}
	c.JSON(200, gin.H{"message": "Cập nhật hồ sơ thành công", "data": toShipperProfile(profile)})
}
