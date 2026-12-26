package database

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"gorm.io/gorm"
)

func validateSchemaConfig(mode, dbName string) error {
	if mode != "" && mode != "standalone" {
		return errors.New("DB_SCHEMA_MODE must be standalone; shared warehouse schema is unsupported: use a separate shipment_admin database")
	}
	if strings.EqualFold(strings.TrimSpace(dbName), "dc_post") {
		return errors.New("Admin schema ownership rejects dc_post; use a separate shipment_admin database")
	}
	return nil
}

func withOwnedSchema(mode, dbName string, probe func() (bool, error), operation func() error) error {
	if err := validateSchemaConfig(mode, dbName); err != nil {
		return err
	}
	warehouse, err := probe()
	if err != nil {
		return fmt.Errorf("cannot verify Admin schema ownership: %w", err)
	}
	if warehouse {
		return errors.New("warehouse schema detected: Admin migration/seed refused; use a separate shipment_admin database")
	}
	return operation()
}

func warehouseSchemaPresent() (bool, error) {
	return warehouseSchemaPresentOn(DB)
}

func warehouseSchemaPresentOn(candidate *gorm.DB) (bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	var warehouse bool
	err := candidate.WithContext(ctx).Raw(`SELECT LOWER(current_database()) = 'dc_post' OR EXISTS (
		SELECT 1 FROM information_schema.columns
		WHERE table_schema = ANY(current_schemas(false)) AND (
			(table_name = 'orders' AND column_name IN ('warehouse_id', 'custom_id')) OR
			(table_name = 'shipments' AND column_name = 'source_type') OR
			(table_name = 'order_status_history' AND column_name = 'change_at') OR
			(table_name = 'warehouses' AND column_name = 'is_drop_off')
		)
	)`).Scan(&warehouse).Error
	return warehouse, err
}
