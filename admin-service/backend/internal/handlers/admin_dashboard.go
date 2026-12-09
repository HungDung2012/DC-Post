package handlers

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

// DashboardSummary returns only the employee/account metrics used by Admin.
func DashboardSummary(c *gin.Context) {
	var users, shippers, activeShippers, inactiveAccounts int64
	userQuery := func() *gorm.DB {
		return db().Model(&models.User{}).Where(`EXISTS (
			SELECT 1 FROM staff_account_roles ur JOIN staff_roles r ON r.role_id = ur.role_id
			WHERE ur.user_id = staff_accounts.user_id AND r.role_name IN ?
		)`, []string{"Admin", "Shipper"})
	}
	if err := userQuery().Count(&users).Error; err != nil {
		bad(c, 500, "Không thể thống kê tài khoản")
		return
	}
	if err := db().Model(&models.Shipper{}).Count(&shippers).Error; err != nil {
		bad(c, 500, "Không thể thống kê nhân viên vận chuyển")
		return
	}
	if err := db().Model(&models.Shipper{}).Joins("JOIN staff_accounts ON staff_accounts.user_id = shippers.user_id").Where("staff_accounts.status = ?", "active").Count(&activeShippers).Error; err != nil {
		bad(c, 500, "Không thể thống kê nhân viên đang hoạt động")
		return
	}
	if err := userQuery().Where("staff_accounts.status = ?", "inactive").Count(&inactiveAccounts).Error; err != nil {
		bad(c, 500, "Không thể thống kê tài khoản bị khóa")
		return
	}
	c.JSON(200, gin.H{"data": gin.H{
		"users":             users,
		"shippers":          shippers,
		"active_shippers":   activeShippers,
		"inactive_accounts": inactiveAccounts,
	}})
}
