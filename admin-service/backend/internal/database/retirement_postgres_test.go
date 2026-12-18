package database

import (
	"fmt"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
	"shipment-admin/backend/internal/models"
)

// Opt-in only: use an isolated disposable PostgreSQL database, never an app DB.
func isolatedAdminMigrationDB(t *testing.T) *gorm.DB {
	t.Helper()
	dsn := os.Getenv("ADMIN_MIGRATION_TEST_DSN")
	if dsn == "" {
		t.Skip("ADMIN_MIGRATION_TEST_DSN is unset; isolated PostgreSQL required")
	}
	parsed, err := url.Parse(dsn)
	if err != nil || !strings.Contains(parsed.Path, "ownership_migration_test") {
		t.Fatal("migration tests require a disposable ownership_migration_test database URL")
	}
	config := &gorm.Config{DisableForeignKeyConstraintWhenMigrating: true, Logger: logger.Default.LogMode(logger.Silent)}
	admin, err := gorm.Open(postgres.Open(dsn), config)
	if err != nil {
		t.Fatal(err)
	}
	schema := fmt.Sprintf("admin_ownership_%d", time.Now().UnixNano())
	if err := admin.Exec(`CREATE SCHEMA "` + schema + `"`).Error; err != nil {
		t.Fatal(err)
	}
	query := parsed.Query()
	query.Set("search_path", schema)
	parsed.RawQuery = query.Encode()
	scoped, err := gorm.Open(postgres.Open(parsed.String()), config)
	if err != nil {
		t.Fatal(err)
	}
	previous := DB
	DB = scoped
	t.Cleanup(func() {
		DB = previous
		sqlDB, _ := scoped.DB()
		if sqlDB != nil {
			sqlDB.Close()
		}
		if !strings.HasPrefix(schema, "admin_ownership_") {
			t.Fatal("unsafe cleanup schema")
		}
		if err := admin.Exec(`DROP SCHEMA "` + schema + `" CASCADE`).Error; err != nil {
			t.Error(err)
		}
		sqlAdmin, _ := admin.DB()
		if sqlAdmin != nil {
			sqlAdmin.Close()
		}
	})
	return scoped
}

func legacyAdminFixture(t *testing.T, db *gorm.DB) {
	t.Helper()
	if err := db.AutoMigrate(&models.Role{}, &models.User{}, &models.Shipper{}, &models.ShipperLocation{}); err != nil {
		t.Fatal(err)
	}
	user := models.User{UserID: 42, FullName: "Preserved staff", Email: "staff@example.test", Password: "test-hash", Status: "active", Roles: []models.Role{{RoleID: 9, RoleName: "Shipper"}}}
	if err := db.Create(&user).Error; err != nil {
		t.Fatal(err)
	}
	if err := db.Create(&models.Shipper{ShipperID: 23, UserID: 42, Area: "Old area"}).Error; err != nil {
		t.Fatal(err)
	}
	now := time.Now().UTC()
	if err := db.Create(&models.ShipperLocation{LocationID: 17, UserID: 42, Latitude: 10, Longitude: 106, RecordedAt: now, ReceivedAt: now}).Error; err != nil {
		t.Fatal(err)
	}
	for _, pair := range identityRenames {
		if err := db.Migrator().RenameTable(pair[1], pair[0]); err != nil {
			t.Fatal(err)
		}
	}
	for _, table := range retiredTables {
		if err := db.Exec(`CREATE TABLE "` + table + `" (id BIGSERIAL PRIMARY KEY)`).Error; err != nil {
			t.Fatal(err)
		}
	}
	if err := db.Exec("INSERT INTO order_statuses DEFAULT VALUES").Error; err != nil {
		t.Fatal(err)
	}
}

func TestPostgresAdminMigrationPreservesIDsAndOwnsExactlyFiveTables(t *testing.T) {
	db := isolatedAdminMigrationDB(t)
	legacyAdminFixture(t, db)
	if err := migrateOwnedSchema(); err != nil {
		t.Fatal(err)
	}
	var user models.User
	if err := db.Preload("Roles").First(&user, 42).Error; err != nil {
		t.Fatal(err)
	}
	if user.FullName != "Preserved staff" || len(user.Roles) != 1 || user.Roles[0].RoleID != 9 {
		t.Fatalf("staff identity changed: %+v", user)
	}
	var shipper models.Shipper
	if err := db.First(&shipper, 23).Error; err != nil || shipper.UserID != 42 {
		t.Fatalf("shipper link changed: %+v %v", shipper, err)
	}
	var location models.ShipperLocation
	if err := db.First(&location, 17).Error; err != nil || location.UserID != 42 {
		t.Fatalf("GPS owner changed: %+v %v", location, err)
	}
	var tables []string
	if err := db.Raw("SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE' ORDER BY table_name").Scan(&tables).Error; err != nil {
		t.Fatal(err)
	}
	if strings.Join(tables, ",") != "shipper_locations,shippers,staff_account_roles,staff_accounts,staff_roles" {
		t.Fatalf("wrong ownership tables: %v", tables)
	}
	// A historical inactive staff tombstone legitimately has no remaining role.
	if err := db.Model(&user).Association("Roles").Clear(); err != nil {
		t.Fatal(err)
	}
	if err := migrateOwnedSchema(); err != nil {
		t.Fatalf("restart rejected migrated staff tombstone: %v", err)
	}
}

func TestPostgresAdminMigrationBlocksHistoryAndRollsBackDDL(t *testing.T) {
	for _, scenario := range []string{"history", "dependent-view", "customer-identity"} {
		t.Run(scenario, func(t *testing.T) {
			db := isolatedAdminMigrationDB(t)
			legacyAdminFixture(t, db)
			switch scenario {
			case "history":
				if err := db.Exec("INSERT INTO orders DEFAULT VALUES").Error; err != nil {
					t.Fatal(err)
				}
			case "dependent-view":
				if err := db.Exec("CREATE VIEW old_order_dependency AS SELECT id FROM orders").Error; err != nil {
					t.Fatal(err)
				}
			case "customer-identity":
				if err := db.Exec("UPDATE roles SET role_name='Customer' WHERE role_id=9").Error; err != nil {
					t.Fatal(err)
				}
			}
			if err := migrateOwnedSchema(); err == nil {
				t.Fatal("unsafe legacy retirement unexpectedly succeeded")
			}
			for _, table := range append(append([]string{}, retiredTables...), "users", "roles", "user_roles") {
				if !db.Migrator().HasTable(table) {
					t.Errorf("blocked migration lost table %s", table)
				}
			}
			if db.Migrator().HasTable("staff_accounts") {
				t.Fatal("blocked migration renamed identities")
			}
			if scenario == "history" {
				var n int64
				if err := db.Table("orders").Count(&n).Error; err != nil || n != 1 {
					t.Fatalf("history lost: count=%d err=%v", n, err)
				}
			}
		})
	}
}
