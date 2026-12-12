package postgres

import (
	"context"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
)

type inventoryLockTx struct {
	fakeTx
	productIDs []int32
	query      string
	calls      int
}

func (tx *inventoryLockTx) Query(_ context.Context, sql string, args ...any) (pgx.Rows, error) {
	tx.calls++
	tx.query = sql
	tx.productIDs = args[1].([]int32)
	return emptyInventoryRows{}, nil
}

type emptyInventoryRows struct{ pgx.Rows }

func (emptyInventoryRows) Next() bool { return false }
func (emptyInventoryRows) Close()     {}
func (emptyInventoryRows) Err() error { return nil }

func TestLockInventoryOrdersIDsAndUsesTransactionQuerier(t *testing.T) {
	tx := &inventoryLockTx{}
	manager := TxManager{beginner: fakeBeginner{tx: tx}}
	repo := NewWarehouseRepository(nil)
	ids := []int{9, 2, 9, 1}
	err := manager.WithTransaction(t.Context(), func(ctx context.Context) error {
		rows, err := repo.LockInventoryForUpdate(ctx, 11, ids)
		if len(rows) != 0 {
			t.Fatalf("missing products returned: %+v", rows)
		}
		return err
	})
	if err != nil || tx.calls != 1 || !reflect.DeepEqual(tx.productIDs, []int32{1, 2, 9}) ||
		!reflect.DeepEqual(ids, []int{9, 2, 9, 1}) || !strings.Contains(tx.query, "ORDER BY product_id FOR UPDATE") {
		t.Fatalf("error = %v, calls = %d, IDs = %v, input = %v, SQL = %q", err, tx.calls, tx.productIDs, ids, tx.query)
	}
}

func TestLockInventoryRequiresTransaction(t *testing.T) {
	repo := NewWarehouseRepository(nil)
	if _, err := repo.LockInventoryForUpdate(t.Context(), 11, []int{1}); err == nil {
		t.Fatal("row locks outside a transaction would be released immediately")
	}
}

type warehouseRow struct {
	pgx.CollectableRow
	values []any
}

func (r warehouseRow) Scan(destinations ...any) error {
	if len(destinations) != len(r.values) {
		return fmt.Errorf("scanned %d of %d warehouse columns", len(destinations), len(r.values))
	}
	for index, destination := range destinations {
		value := reflect.ValueOf(r.values[index])
		target := reflect.ValueOf(destination).Elem()
		if !value.Type().AssignableTo(target.Type()) {
			return fmt.Errorf("warehouse column %d: cannot assign %s to %s", index, value.Type(), target.Type())
		}
		target.Set(value)
	}
	return nil
}

func TestScanWarehouseReadsNullableLocationAndTopology(t *testing.T) {
	latitude, longitude, parent := 0.0, 105.8542, 14
	for _, tc := range []struct {
		name                string
		latitude, longitude *float64
		parent              *int
	}{
		{"legacy", nil, nil, nil},
		{"pinned", &latitude, &longitude, &parent},
	} {
		t.Run(tc.name, func(t *testing.T) {
			warehouse, err := scanWarehouse(warehouseRow{values: []any{2, "Bưu cục", "Hà Nội", true,
				tc.latitude, tc.longitude, "Cổng số 2", "BRANCH", "HN", tc.parent}})
			if err != nil {
				t.Fatal(err)
			}
			if !reflect.DeepEqual(warehouse.Latitude, tc.latitude) || !reflect.DeepEqual(warehouse.Longitude, tc.longitude) ||
				!reflect.DeepEqual(warehouse.ParentHubID, tc.parent) || warehouse.AddressNote != "Cổng số 2" ||
				warehouse.WarehouseType != "BRANCH" || warehouse.RegionCode != "HN" {
				t.Fatalf("unexpected warehouse %+v", warehouse)
			}
		})
	}
}
