package postgres

import (
	"fmt"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5"
)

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
