package database

import (
	"errors"
	"testing"

	"gorm.io/gorm"
)

func TestOwnedSchemaGateRunsOnlyForStandaloneDatabase(t *testing.T) {
	for _, test := range []struct {
		name, mode, dbName string
		warehouse          bool
		probeErr           error
		allow              bool
	}{
		{name: "default standalone", dbName: "shipment_admin", allow: true},
		{name: "explicit standalone", mode: "standalone", dbName: "admin_test", allow: true},
		{name: "shared unsupported", mode: "shared", dbName: "admin_test"},
		{name: "unknown mode", mode: "typo", dbName: "admin_test"},
		{name: "warehouse database name", dbName: "dc_post"},
		{name: "warehouse database case", dbName: "DC_POST"},
		{name: "warehouse schema renamed database", dbName: "copied_db", warehouse: true},
		{name: "probe failure", dbName: "shipment_admin", probeErr: errors.New("metadata unavailable")},
	} {
		t.Run(test.name, func(t *testing.T) {
			mutations := 0
			err := withOwnedSchema(test.mode, test.dbName, func() (bool, error) { return test.warehouse, test.probeErr }, func() error {
				mutations++
				return nil
			})
			if test.allow && (err != nil || mutations != 1) {
				t.Fatalf("standalone operation: mutations=%d err=%v", mutations, err)
			}
			if !test.allow && (err == nil || mutations != 0) {
				t.Fatalf("unsafe database mutated: mutations=%d err=%v", mutations, err)
			}
		})
	}
}

func TestPublicMigrationAndSeedRejectSharedConfigBeforeDatabaseAccess(t *testing.T) {
	original := DB
	DB = &gorm.DB{} // No usable connection: guarded paths must not access it.
	t.Cleanup(func() { DB = original })
	for _, test := range []struct{ mode, name string }{{"shared", "shipment_admin"}, {"standalone", "dc_post"}} {
		t.Setenv("DB_SCHEMA_MODE", test.mode)
		t.Setenv("DB_NAME", test.name)
		for _, operation := range []func() error{Connect, Migrate, Seed} {
			if err := operation(); err == nil {
				t.Fatalf("mode=%s name=%s was accepted", test.mode, test.name)
			}
		}
	}
}

func TestOwnedSchemaGatePropagatesOperationError(t *testing.T) {
	want := errors.New("migration failed")
	err := withOwnedSchema("standalone", "shipment_admin", func() (bool, error) { return false, nil }, func() error { return want })
	if !errors.Is(err, want) {
		t.Fatalf("got %v, want original error", err)
	}
}
