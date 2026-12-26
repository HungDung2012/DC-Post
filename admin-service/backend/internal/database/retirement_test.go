package database

import (
	"errors"
	"strings"
	"testing"
)

func TestRetirementBlocksLocalHistoryBeforeAnySchemaMutation(t *testing.T) {
	for _, table := range []string{"orders", "shipments", "payments", "refunds", "inventories", "warehouse_staff", "order_status_history"} {
		called := false
		err := preflightRetirement(func(name string) (bool, error) { return true, nil }, func(name string) (int64, error) {
			if name == table {
				return 1, nil
			}
			return 0, nil
		}, func() error { called = true; return nil })
		if err == nil || !strings.Contains(err.Error(), table) || called {
			t.Fatalf("table=%s err=%v mutated=%v", table, err, called)
		}
	}
}

func TestRetirementQueryErrorsNeverMutateSchema(t *testing.T) {
	for _, probeFailure := range []bool{true, false} {
		called := false
		err := preflightRetirement(func(string) (bool, error) {
			if probeFailure {
				return false, errors.New("metadata unavailable")
			}
			return true, nil
		}, func(string) (int64, error) { return 0, errors.New("count unavailable") }, func() error { called = true; return nil })
		if err == nil || called {
			t.Fatalf("probeFailure=%t err=%v mutated=%v", probeFailure, err, called)
		}
	}
}

func TestRetirementAllowsEmptyLegacyTablesAndStatusDictionaries(t *testing.T) {
	called := false
	err := preflightRetirement(func(name string) (bool, error) { return true, nil }, func(name string) (int64, error) {
		if name == "order_statuses" || name == "shipment_statuses" {
			return 12, nil
		}
		return 0, nil
	}, func() error { called = true; return nil })
	if err != nil || !called {
		t.Fatalf("err=%v mutated=%v", err, called)
	}
}

func TestRetirementRejectsConflictingIdentityNamespaces(t *testing.T) {
	err := validateIdentityRenames(func(name string) bool { return name == "users" || name == "staff_accounts" })
	if err == nil {
		t.Fatal("legacy and owner tables must not be merged with colliding staff IDs")
	}
}

func TestLegacyIdentityPreflightBlocksCustomerOrUnclassifiedAccounts(t *testing.T) {
	for _, counts := range [][2]int64{{1, 0}, {0, 1}} {
		err := validateStaffOnlyIdentities(counts[0], counts[1])
		if err == nil || !strings.Contains(err.Error(), "export/reconcile") {
			t.Fatalf("counts=%v err=%v", counts, err)
		}
	}
	if err := validateStaffOnlyIdentities(0, 0); err != nil {
		t.Fatalf("staff identities rejected: %v", err)
	}
}
