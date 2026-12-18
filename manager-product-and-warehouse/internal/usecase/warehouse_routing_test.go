package usecase

import (
	"reflect"
	"testing"

	"dc-post/manager-product-and-warehouse/internal/domain"
)

func TestSelectNearestWarehouse(t *testing.T) {
	zero, one, two := 0.0, 1.0, 2.0
	warehouses := []domain.Warehouse{
		{ID: 7, Latitude: &zero, Longitude: &one, RegionCode: "HN", Address: "Hà Nội"},
		{ID: 4, Latitude: &zero, Longitude: &one, RegionCode: "HCM", Address: "Hồ Chí Minh"},
		{ID: 1, Address: "Đà Nẵng"},
		{ID: 3, Latitude: &zero, Longitude: &two},
	}
	for _, tc := range []struct {
		lat, lng *float64
		address  string
		want     int
	}{
		{&zero, &one, "Đà Nẵng", 4},
		{nil, nil, "Số 18, HÀ NỘI", 7},
		{nil, nil, "Quận 1, HCM", 4},
		{nil, nil, "Da Nang", 1},
		{nil, nil, "Unknown", 1},
	} {
		if got := SelectNearestWarehouse(warehouses, tc.lat, tc.lng, tc.address); got == nil || got.ID != tc.want {
			t.Errorf("address %q: got %+v, want %d", tc.address, got, tc.want)
		}
	}
	if SelectNearestWarehouse(nil, nil, nil, "") != nil {
		t.Fatal("empty warehouse list must have no nearest warehouse")
	}
}

func TestPlanTransferRoute(t *testing.T) {
	hubA, hubB := 2, 3
	zero, one, two := 0.0, 1.0, 2.0
	warehouses := []domain.Warehouse{
		{ID: 1, WarehouseType: "BRANCH", ParentHubID: &hubA},
		{ID: 2, WarehouseType: "HUB", Latitude: &zero, Longitude: &zero},
		{ID: 3, WarehouseType: "HUB", Latitude: &zero, Longitude: &two},
		{ID: 4, WarehouseType: "BRANCH", ParentHubID: &hubB},
		{ID: 5, WarehouseType: "BRANCH"},
		{ID: 6, WarehouseType: "HUB"},
		{ID: 7, WarehouseType: "HUB", Latitude: &zero, Longitude: &one},
	}
	for _, tc := range []struct {
		from, to int
		want     []int
	}{
		{1, 4, []int{1, 2, 6, 3, 4}}, // Two 50 km edges beat the direct 222 km hub edge.
		{4, 1, []int{4, 3, 6, 2, 1}},
		{5, 4, []int{5, 4}},
		{1, 1, []int{1}},
	} {
		got, err := PlanTransferRoute(warehouses, tc.from, tc.to)
		if err != nil || !reflect.DeepEqual(got, tc.want) {
			t.Errorf("%d → %d: got %v, %v, want %v", tc.from, tc.to, got, err, tc.want)
		}
	}
	if _, err := PlanTransferRoute(warehouses, 1, 99); err == nil {
		t.Fatal("an unknown warehouse cannot be routed")
	}
}

func TestBuildTransferLegs(t *testing.T) {
	if got := BuildTransferLegs(7, []int{1}, nil); len(got) != 0 {
		t.Fatalf("local shipment has transfer legs: %+v", got)
	}
	path := []int{1, 2, 3}
	legs := BuildTransferLegs(7, path, nil)
	if len(legs) != 2 {
		t.Fatalf("legs: %+v", legs)
	}
	for i, leg := range legs {
		if leg.ShipmentID != 7 || leg.SequenceNo != i+1 || leg.LegType != "WAREHOUSE_TRANSFER" ||
			leg.Status != "PLANNED" || *leg.FromWarehouseID != path[i] || *leg.ToWarehouseID != path[i+1] {
			t.Errorf("leg %d: %+v", i, leg)
		}
	}
}
