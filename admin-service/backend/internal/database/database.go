package database

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"

	"shipment-admin/backend/internal/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func env(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}

func Connect() error {
	host := env("DB_HOST", "localhost")
	port, err := strconv.Atoi(env("DB_PORT", "5432"))
	if err != nil || port < 1 || port > 65535 {
		return errors.New("DB_PORT không hợp lệ")
	}

	dsnURL := &url.URL{
		Scheme: "postgres",
		Host:   net.JoinHostPort(host, strconv.Itoa(port)),
		User:   url.UserPassword(env("DB_USER", "postgres"), os.Getenv("DB_PASSWORD")),
		Path:   "/" + env("DB_NAME", "shipment_admin"),
	}
	params := url.Values{}
	params.Set("sslmode", env("DB_SSLMODE", "disable"))
	dsnURL.RawQuery = params.Encode()

	db, err := gorm.Open(postgres.Open(dsnURL.String()), &gorm.Config{})
	if err != nil {
		return fmt.Errorf("không thể khởi tạo kết nối PostgreSQL: %w", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		return fmt.Errorf("không thể lấy SQL connection: %w", err)
	}
	sqlDB.SetMaxOpenConns(25)
	sqlDB.SetMaxIdleConns(5)
	sqlDB.SetConnMaxLifetime(30 * time.Minute)
	sqlDB.SetConnMaxIdleTime(5 * time.Minute)

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := sqlDB.PingContext(ctx); err != nil {
		_ = sqlDB.Close()
		return fmt.Errorf("không thể kết nối PostgreSQL tại %s:%d: %w", host, port, err)
	}

	DB = db
	return nil
}

func Migrate() error {
	if DB == nil {
		return errors.New("database chưa được kết nối")
	}
	return DB.AutoMigrate(
		&models.Role{}, &models.User{}, &models.Shop{}, &models.Shipper{},
		&models.Warehouse{}, &models.WarehouseStaff{},
		&models.OrderStatus{}, &models.ShipmentStatus{},
		&models.Product{}, &models.Order{}, &models.OrderItem{}, &models.Shipment{},
		&models.Payment{}, &models.Refund{}, &models.OrderStatusHistory{},
		&models.Inventory{}, &models.ShipmentItem{},
		&models.ShipmentTrackingEvent{}, &models.InventoryTransaction{},
		&models.ShipperLocation{},
	)
}

func Seed() error {
	if DB == nil {
		return errors.New("database chưa được kết nối")
	}

	return DB.Transaction(func(tx *gorm.DB) error {
		for _, name := range []string{"Admin", "Shipper"} {
			var role models.Role
			if err := tx.Where("role_name = ?", name).FirstOrCreate(&role, models.Role{RoleName: name}).Error; err != nil {
				return fmt.Errorf("không thể khởi tạo vai trò %s: %w", name, err)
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
			if err := tx.Where("status_code = ?", item.StatusCode).FirstOrCreate(&item, item).Error; err != nil {
				return fmt.Errorf("không thể khởi tạo trạng thái vận đơn %s: %w", item.StatusCode, err)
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
			if err := tx.Where("status_code = ?", item.StatusCode).FirstOrCreate(&item, item).Error; err != nil {
				return fmt.Errorf("không thể khởi tạo trạng thái giao nhận %s: %w", item.StatusCode, err)
			}
		}

		// Create one demo Shipper so order assignment can be tested immediately.
		if err := seedMockShipper(tx); err != nil {
			return err
		}

		adminEmail := strings.ToLower(strings.TrimSpace(env("ADMIN_EMAIL", "yourname@gmail.com")))
		if !strings.HasSuffix(adminEmail, "@gmail.com") {
			return errors.New("ADMIN_EMAIL phải sử dụng địa chỉ @gmail.com")
		}
		adminName := env("ADMIN_NAME", "Đinh Viết Chiến")

		var admin models.User
		err := tx.Preload("Roles").Where("email = ?", adminEmail).First(&admin).Error
		if err == nil {
			if err := tx.Model(&admin).Update("full_name", adminName).Error; err != nil {
				return err
			}
			if !containsRole(admin.Roles, "Admin") {
				var adminRole models.Role
				if err := tx.Where("role_name = ?", "Admin").First(&adminRole).Error; err != nil {
					return err
				}
				if err := tx.Model(&admin).Association("Roles").Append(&adminRole); err != nil {
					return err
				}
			}
			return nil
		}
		if !errors.Is(err, gorm.ErrRecordNotFound) {
			return fmt.Errorf("không thể kiểm tra tài khoản Admin: %w", err)
		}

		password := os.Getenv("ADMIN_PASSWORD")
		if len(password) < 10 || len(password) > 72 {
			return errors.New("ADMIN_PASSWORD phải dài từ 10 đến 72 byte khi khởi tạo Admin")
		}
		hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if err != nil {
			return fmt.Errorf("không thể mã hóa mật khẩu Admin: %w", err)
		}
		var adminRole models.Role
		if err := tx.Where("role_name = ?", "Admin").First(&adminRole).Error; err != nil {
			return err
		}
		admin = models.User{
			FullName: adminName,
			Email:    adminEmail,
			Password: string(hash),
			Status:   "active",
			Roles:    []models.Role{adminRole},
		}
		if err := tx.Create(&admin).Error; err != nil {
			return fmt.Errorf("không thể tạo tài khoản Admin: %w", err)
		}
		return nil
	})
}

func containsRole(roles []models.Role, name string) bool {
	for _, role := range roles {
		if role.RoleName == name {
			return true
		}
	}
	return false
}

func seedMockShipper(tx *gorm.DB) error {
	if strings.EqualFold(env("MOCK_SHIPPER_ENABLED", "true"), "false") {
		return nil
	}

	email := strings.ToLower(strings.TrimSpace(env("MOCK_SHIPPER_EMAIL", "shipper.demo@gmail.com")))
	adminEmail := strings.ToLower(strings.TrimSpace(env("ADMIN_EMAIL", "yourname@gmail.com")))
	if email == adminEmail {
		return errors.New("MOCK_SHIPPER_EMAIL không được trùng với ADMIN_EMAIL")
	}
	name := env("MOCK_SHIPPER_NAME", "Shipper Demo")
	password := os.Getenv("MOCK_SHIPPER_PASSWORD")
	if password == "" {
		password = "Shipper@123"
	}
	if len(password) < 8 || len(password) > 72 {
		return errors.New("MOCK_SHIPPER_PASSWORD phải dài từ 8 đến 72 byte")
	}

	var shipperRole models.Role
	if err := tx.Where("role_name = ?", "Shipper").First(&shipperRole).Error; err != nil {
		return fmt.Errorf("không tìm thấy vai trò Shipper: %w", err)
	}

	var user models.User
	err := tx.Preload("Roles").Where("email = ?", email).First(&user).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		hash, hashErr := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if hashErr != nil {
			return fmt.Errorf("không thể mã hóa mật khẩu Shipper mẫu: %w", hashErr)
		}
		user = models.User{FullName: name, Email: email, Password: string(hash), Status: "active", Roles: []models.Role{shipperRole}}
		if err := tx.Create(&user).Error; err != nil {
			return fmt.Errorf("không thể tạo tài khoản Shipper mẫu: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("không thể kiểm tra tài khoản Shipper mẫu: %w", err)
	} else {
		if containsRole(user.Roles, "Admin") {
			return errors.New("MOCK_SHIPPER_EMAIL đang trùng với tài khoản Admin; hãy chọn email khác")
		}
		if !containsRole(user.Roles, "Shipper") {
			if err := tx.Model(&user).Association("Roles").Append(&shipperRole); err != nil {
				return fmt.Errorf("không thể cấp vai trò Shipper cho tài khoản mẫu: %w", err)
			}
		}
	}

	var profile models.Shipper
	err = tx.Unscoped().Where("user_id = ?", user.UserID).First(&profile).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		profile = models.Shipper{
			UserID:       user.UserID,
			Area:         env("MOCK_SHIPPER_AREA", "Toàn khu vực"),
			VehiclePlate: env("MOCK_SHIPPER_VEHICLE_PLATE", "MOCK-001"),
			Notes:        "Tài khoản Shipper mẫu phục vụ kiểm thử tích hợp.",
		}
		if err := tx.Create(&profile).Error; err != nil {
			return fmt.Errorf("không thể tạo hồ sơ Shipper mẫu: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("không thể kiểm tra hồ sơ Shipper mẫu: %w", err)
	} else if profile.DeletedAt.Valid {
		if err := tx.Unscoped().Model(&profile).Update("deleted_at", nil).Error; err != nil {
			return fmt.Errorf("không thể khôi phục hồ sơ Shipper mẫu: %w", err)
		}
	}
	return nil
}
