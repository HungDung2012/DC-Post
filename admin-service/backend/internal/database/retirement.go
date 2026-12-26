package database

import (
	"fmt"
	"gorm.io/gorm"
)

// This list is intentionally explicit. Nonempty legacy business tables require
// an operator export/reconciliation before startup may retire them.
var retiredTables = []string{"inventory_transactions", "shipment_tracking_events", "shipment_items", "inventories", "order_status_history", "refunds", "payments", "order_items", "shipments", "orders", "warehouse_staff", "products", "warehouses", "shops", "order_statuses", "shipment_statuses"}
var identityRenames = [][2]string{{"users", "staff_accounts"}, {"roles", "staff_roles"}, {"user_roles", "staff_account_roles"}}

func validateIdentityRenames(exists func(string) bool) error {
	for _, pair := range identityRenames {
		if exists(pair[0]) && exists(pair[1]) {
			return fmt.Errorf("both %s and %s exist: refuse to merge staff identity namespaces", pair[0], pair[1])
		}
	}
	return nil
}

func validateStaffOnlyIdentities(unknownRoles, unclassifiedAccounts int64) error {
	if unknownRoles > 0 || unclassifiedAccounts > 0 {
		return fmt.Errorf("Admin identity preflight found %d unsupported roles and %d accounts without an Admin/Shipper role; export/reconcile Customer or unclassified identities before migration", unknownRoles, unclassifiedAccounts)
	}
	return nil
}

func preflightStaffIdentities(tx *gorm.DB) error {
	names := []string{"staff_accounts", "staff_roles", "staff_account_roles"}
	for i, pair := range identityRenames {
		if tx.Migrator().HasTable(pair[0]) {
			names[i] = pair[0]
		}
	}
	var unknownRoles, unclassified int64
	if tx.Migrator().HasTable(names[1]) {
		if err := tx.Table(names[1]).Where("role_name IS NULL OR role_name NOT IN ?", []string{"Admin", "Shipper"}).Count(&unknownRoles).Error; err != nil {
			return err
		}
	}
	if tx.Migrator().HasTable(names[0]) {
		query := tx.Table(names[0])
		if tx.Migrator().HasTable(names[1]) && tx.Migrator().HasTable(names[2]) {
			query = query.Where(`NOT EXISTS (SELECT 1 FROM "` + names[2] + `" ur JOIN "` + names[1] + `" r ON r.role_id=ur.role_id WHERE ur.user_id="` + names[0] + `".user_id AND r.role_name IN ('Admin','Shipper'))`)
		}
		if err := query.Count(&unclassified).Error; err != nil {
			return err
		}
	}
	return validateStaffOnlyIdentities(unknownRoles, unclassified)
}

func preflightRetirement(exists func(string) (bool, error), count func(string) (int64, error), mutate func() error) error {
	for _, table := range retiredTables {
		present, err := exists(table)
		if err != nil {
			return err
		}
		if !present {
			continue
		}
		if table == "order_statuses" || table == "shipment_statuses" {
			continue
		}
		n, err := count(table)
		if err != nil {
			return err
		}
		if n > 0 {
			return fmt.Errorf("legacy Admin table %s contains %d rows; backup/export and reconcile with its owner before retirement", table, n)
		}
	}
	return mutate()
}

func retireLegacySchema(tx *gorm.DB) error {
	migrator := tx.Migrator()
	if err := validateIdentityRenames(func(name string) bool { return migrator.HasTable(name) }); err != nil {
		return err
	}
	legacyIdentities := false
	for _, pair := range identityRenames {
		for _, name := range pair {
			if migrator.HasTable(name) {
				if name == pair[0] {
					legacyIdentities = true
				}
				if err := tx.Exec(`LOCK TABLE "` + name + `" IN ACCESS EXCLUSIVE MODE`).Error; err != nil {
					return err
				}
			}
		}
	}
	if legacyIdentities {
		if err := preflightStaffIdentities(tx); err != nil {
			return err
		}
	}
	// Lock existing tables before counting, so a concurrent old Admin process
	// cannot append history between the preflight and DROP. PostgreSQL DDL and
	// locks remain in the same transaction as the owner schema migration.
	for _, table := range retiredTables {
		if migrator.HasTable(table) {
			if err := tx.Exec(`LOCK TABLE "` + table + `" IN ACCESS EXCLUSIVE MODE`).Error; err != nil {
				return err
			}
		}
	}
	return preflightRetirement(func(name string) (bool, error) { return migrator.HasTable(name), nil }, func(name string) (int64, error) { var n int64; err := tx.Table(name).Count(&n).Error; return n, err }, func() error {
		// No CASCADE: unexpected dependencies must block retirement rather than
		// silently removing objects that were not approved for retirement.
		for _, table := range retiredTables {
			if migrator.HasTable(table) {
				if err := tx.Exec(`DROP TABLE "` + table + `"`).Error; err != nil {
					return err
				}
			}
		}
		for _, pair := range identityRenames {
			if migrator.HasTable(pair[0]) {
				if err := migrator.RenameTable(pair[0], pair[1]); err != nil {
					return err
				}
			}
		}
		return nil
	})
}
