package database

import (
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"shipment-admin/backend/internal/models"
)

var DB *gorm.DB

func env(key, fallback string) string {
	if value := os.Getenv(key); value != "" {
		return value
	}
	return fallback
}

func Connect() error {
	port, _ := strconv.Atoi(env("DB_PORT", "5432"))
	dsnURL := &url.URL{Scheme: "postgres", Host: fmt.Sprintf("%s:%d", env("DB_HOST", "localhost"), port), User: url.UserPassword(env("DB_USER", "postgres"), os.Getenv("DB_PASSWORD")), Path: "/" + env("DB_NAME", "shipment_admin_v2")}
	params := url.Values{}
	params.Set("sslmode", env("DB_SSLMODE", "disable"))
	dsnURL.RawQuery = params.Encode()
	dsn := dsnURL.String()
	db, err := gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		return err
	}
	DB = db
	return nil
}

func Migrate() error {
	return DB.AutoMigrate(
		&models.Role{}, &models.User{}, &models.Shop{}, &models.Shipper{},
		&models.Warehouse{}, &models.WarehouseStaff{},
		&models.OrderStatus{}, &models.ShipmentStatus{},
		&models.Product{}, &models.Order{}, &models.OrderItem{}, &models.Shipment{},
		&models.Payment{}, &models.Refund{}, &models.OrderStatusHistory{},
		&models.Inventory{}, &models.ShipmentItem{},
		&models.ShipmentTrackingEvent{}, &models.InventoryTransaction{},
	)
}

func Seed() error {
	roleNames := []string{"Admin", "Shop", "Warehouse Staff", "Shipper", "Customer"}
	for _, name := range roleNames {
		var role models.Role
		if err := DB.Where("role_name = ?", name).FirstOrCreate(&role, models.Role{RoleName: name}).Error; err != nil {
			return err
		}
	}
	orderStatuses := []models.OrderStatus{
		{StatusCode: "PENDING_PICKUP", StatusName: "Chờ lấy hàng"},
		{StatusCode: "IN_WAREHOUSE", StatusName: "Đã nhập kho"},
		{StatusCode: "OUT_WAREHOUSE", StatusName: "Đã xuất kho"},
		{StatusCode: "WAITING_DELIVERY", StatusName: "Chờ giao"},
		{StatusCode: "PICKED_UP", StatusName: "Đã lấy hàng"},
		{StatusCode: "DELIVERING", StatusName: "Đang giao hàng"},
		{StatusCode: "DELIVERED", StatusName: "Giao thành công"},
		{StatusCode: "FAILED", StatusName: "Giao thất bại"},
		{StatusCode: "CANCELLED", StatusName: "Đã hủy"},
	}
	for _, item := range orderStatuses {
		if err := DB.Where("status_code = ?", item.StatusCode).FirstOrCreate(&item, item).Error; err != nil {
			return err
		}
	}
	shipmentStatuses := []models.ShipmentStatus{
		{StatusCode: "PENDING", StatusName: "Chờ xử lý"},
		{StatusCode: "PENDING_PICKUP", StatusName: "Chờ lấy hàng"},
		{StatusCode: "PICKED_UP", StatusName: "Đã lấy hàng"},
		{StatusCode: "IN_WAREHOUSE", StatusName: "Đã nhập kho"},
		{StatusCode: "OUT_WAREHOUSE", StatusName: "Đã xuất kho"},
		{StatusCode: "WAITING_DELIVERY", StatusName: "Chờ giao"},
		{StatusCode: "DELIVERING", StatusName: "Đang giao"},
		{StatusCode: "DELIVERED", StatusName: "Đã giao"},
		{StatusCode: "FAILED", StatusName: "Giao thất bại"},
		{StatusCode: "CANCELLED", StatusName: "Đã hủy"},
	}
	for _, item := range shipmentStatuses {
		if err := DB.Where("status_code = ?", item.StatusCode).FirstOrCreate(&item, item).Error; err != nil {
			return err
		}
	}

	adminEmail := strings.ToLower(strings.TrimSpace(env("ADMIN_EMAIL", "admin@shipment.local")))
	var count int64
	if err := DB.Model(&models.User{}).Where("email = ?", adminEmail).Count(&count).Error; err != nil {
		return err
	}
	if count == 0 {
		password := os.Getenv("ADMIN_PASSWORD")
		if len(password) < 10 || len(password) > 72 {
			return fmt.Errorf("ADMIN_PASSWORD phải dài 10-72 byte khi khởi tạo admin")
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if err != nil {
			return err
		}
		admin := models.User{
			FullName: env("ADMIN_NAME", "System Administrator"),
			Email:    adminEmail, Phone: "", Password: string(hash), Status: "active",
		}
		var adminRole models.Role
		if err := DB.Where("role_name = ?", "Admin").First(&adminRole).Error; err != nil {
			return err
		}
		admin.Roles = []models.Role{adminRole}
		if err := DB.Create(&admin).Error; err != nil {
			return err
		}
	}
	return nil
}
