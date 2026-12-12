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
	return connectPostgres(func(dsn string) (*gorm.DB, error) {
		return gorm.Open(postgres.Open(dsn), &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true})
	})
}

func connectPostgres(open func(string) (*gorm.DB, error)) error {
	if err := validateSchemaConfig(env("DB_SCHEMA_MODE", "standalone"), env("DB_NAME", "shipment_admin")); err != nil {
		return err
	}
	if _, err := configuredAdminEmail(); err != nil {
		return err
	}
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

	db, err := open(dsnURL.String())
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
	// Verify actual ownership before publishing the connection to any API path,
	// even when migration or seed is skipped by an external startup workflow.
	if err := withOwnedSchema(env("DB_SCHEMA_MODE", "standalone"), env("DB_NAME", "shipment_admin"),
		func() (bool, error) { return warehouseSchemaPresentOn(db) }, func() error { return nil }); err != nil {
		_ = sqlDB.Close()
		return err
	}

	DB = db
	return nil
}

func Migrate() error {
	if DB == nil {
		return errors.New("database chưa được kết nối")
	}
	return withOwnedSchema(env("DB_SCHEMA_MODE", "standalone"), env("DB_NAME", "shipment_admin"), warehouseSchemaPresent, migrateOwnedSchema)
}

func migrateOwnedSchema() error {
	return DB.Transaction(func(tx *gorm.DB) error {
		if err := retireLegacySchema(tx); err != nil {
			return err
		}
		return tx.AutoMigrate(&models.Role{}, &models.User{}, &models.Shipper{}, &models.ShipperLocation{})
	})
}

func Seed() error {
	if DB == nil {
		return errors.New("database chưa được kết nối")
	}
	return withOwnedSchema(env("DB_SCHEMA_MODE", "standalone"), env("DB_NAME", "shipment_admin"), warehouseSchemaPresent, seedOwnedSchema)
}

func configuredAdminEmail() (string, error) {
	email := strings.ToLower(env("ADMIN_EMAIL", "admin@gmail.com"))
	if !strings.HasSuffix(email, "@gmail.com") {
		return "", errors.New("ADMIN_EMAIL phải sử dụng địa chỉ @gmail.com")
	}
	return email, nil
}

func configuredAdminPassword() (string, error) {
	password := os.Getenv("ADMIN_PASSWORD")
	if password == "" {
		password = "12345678"
	}
	if len(password) < 8 || len(password) > 72 {
		return "", errors.New("ADMIN_PASSWORD phải dài từ 8 đến 72 byte khi khởi tạo Admin")
	}
	return password, nil
}

func seedOwnedSchema() error {
	adminEmail, err := configuredAdminEmail()
	if err != nil {
		return err
	}
	return DB.Transaction(func(tx *gorm.DB) error {
		for _, name := range []string{"Admin", "Shipper", "WarehouseStaff"} {
			var role models.Role
			if err := tx.Where("role_name = ?", name).FirstOrCreate(&role, models.Role{RoleName: name}).Error; err != nil {
				return fmt.Errorf("không thể khởi tạo vai trò %s: %w", name, err)
			}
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

		password, err := configuredAdminPassword()
		if err != nil {
			return err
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
