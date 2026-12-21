package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"sort"
	"strings"
	"testing"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func TestWarehouseCreateAndDropOffExposeLocationAndTopology(t *testing.T) {
	uc, _ := warehouseFixture()
	var req dto.WarehouseReq
	if err := json.Unmarshal([]byte(`{"warehouse_name":"Bưu cục","address":"Hà Nội","latitude":0,"longitude":105.8542,"address_note":"Cổng số 2","warehouse_type":"BRANCH","region_code":"HN","parent_hub_id":1}`), &req); err != nil {
		t.Fatal(err)
	}
	created, err := uc.CreateWarehouse(t.Context(), Actor{UserID: 1, Role: RoleAdmin}, req)
	if err != nil {
		t.Fatal(err)
	}
	directory, err := uc.ListDropOffWarehouses(t.Context())
	if err != nil || len(directory) != 1 {
		t.Fatalf("directory=%+v error=%v", directory, err)
	}
	for _, output := range []any{created, directory[0]} {
		data, err := json.Marshal(output)
		if err != nil {
			t.Fatal(err)
		}
		var fields map[string]any
		if err := json.Unmarshal(data, &fields); err != nil {
			t.Fatal(err)
		}
		for key, want := range map[string]any{"latitude": float64(0), "longitude": 105.8542,
			"address_note": "Cổng số 2", "warehouse_type": "BRANCH", "region_code": "HN", "parent_hub_id": float64(1)} {
			if fields[key] != want {
				t.Errorf("%s = %v, want %v in %s", key, fields[key], want, data)
			}
		}
	}
}

func TestWarehouseLocationValidation(t *testing.T) {
	for _, tc := range []struct{ name, fields string }{
		{"partial latitude", `,"latitude":21`},
		{"partial longitude", `,"longitude":105`},
		{"latitude out of range", `,"latitude":95,"longitude":105`},
		{"longitude out of range", `,"latitude":21,"longitude":-181`},
		{"note too long", `,"address_note":"` + strings.Repeat("ệ", 501) + `"`},
		{"region too long", `,"region_code":"` + strings.Repeat("ệ", 65) + `"`},
		{"unknown type", `,"warehouse_type":"OTHER"`},
		{"self as parent", `,"parent_hub_id":1`},
		{"missing parent", `,"parent_hub_id":99`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			uc, _ := warehouseFixture()
			var req dto.WarehouseReq
			if err := json.Unmarshal([]byte(`{"warehouse_name":"Bưu cục","address":"Hà Nội"`+tc.fields+`}`), &req); err != nil {
				t.Fatal(err)
			}
			_, err := uc.UpdateWarehouse(t.Context(), Actor{UserID: 1, Role: RoleAdmin}, 1, req)
			if !errors.Is(err, apperror.ErrInvalidRequest) {
				t.Fatalf("got %v, want invalid request", err)
			}
		})
	}
}

type warehouseMemory struct {
	WarehouseStore
	warehouses        map[int]domain.Warehouse
	staff             map[domain.WarehouseStaff]bool
	txCtx             context.Context
	assignmentReadCtx context.Context
}

func (m *warehouseMemory) WithTransaction(ctx context.Context, fn func(context.Context) error) error {
	txCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	m.txCtx = txCtx
	return fn(txCtx)
}

func (m *warehouseMemory) GetWarehouseByID(_ context.Context, id int) (*domain.Warehouse, error) {
	warehouse, ok := m.warehouses[id]
	if !ok {
		return nil, apperror.ErrResourceNotFound
	}
	return &warehouse, nil
}

func (m *warehouseMemory) CreateWarehouse(_ context.Context, warehouse *domain.Warehouse) error {
	warehouse.ID = len(m.warehouses) + 1
	m.warehouses[warehouse.ID] = *warehouse
	return nil
}

func (m *warehouseMemory) UpdateWarehouse(_ context.Context, warehouse *domain.Warehouse, isDropOff *bool) error {
	warehouse.IsDropOff = m.warehouses[warehouse.ID].IsDropOff
	if isDropOff != nil {
		warehouse.IsDropOff = *isDropOff
	}
	m.warehouses[warehouse.ID] = *warehouse
	return nil
}

func (m *warehouseMemory) UpdateWarehouseFields(ctx context.Context, warehouse *domain.Warehouse, isDropOff *bool, fields domain.WarehouseUpdateFields) error {
	stored := m.warehouses[warehouse.ID]
	if !fields.Coordinates {
		warehouse.Latitude, warehouse.Longitude = stored.Latitude, stored.Longitude
	}
	if !fields.AddressNote {
		warehouse.AddressNote = stored.AddressNote
	}
	if !fields.WarehouseType {
		warehouse.WarehouseType = stored.WarehouseType
	}
	if !fields.RegionCode {
		warehouse.RegionCode = stored.RegionCode
	}
	if !fields.ParentHubID {
		warehouse.ParentHubID = stored.ParentHubID
	}
	return m.UpdateWarehouse(ctx, warehouse, isDropOff)
}

func (m *warehouseMemory) ListWarehouses(_ context.Context, page domain.Page) ([]domain.Warehouse, int, error) {
	return []domain.Warehouse{m.warehouses[page.Offset+1]}, len(m.warehouses), nil
}

func (m *warehouseMemory) ListDropOffWarehouses(_ context.Context) ([]domain.Warehouse, error) {
	var warehouses []domain.Warehouse
	for _, warehouse := range m.warehouses {
		if warehouse.IsDropOff {
			warehouses = append(warehouses, warehouse)
		}
	}
	return warehouses, nil
}

func TestCreateWarehouseDropOffDefaultAndExplicitFalse(t *testing.T) {
	disabled := false
	for _, tc := range []struct {
		name string
		flag *bool
		want bool
	}{
		{"omitted", nil, true},
		{"disabled", &disabled, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			uc, repo := warehouseFixture()
			got, err := uc.CreateWarehouse(t.Context(), Actor{UserID: 1, Role: RoleAdmin}, dto.WarehouseReq{
				WarehouseName: "Central Post Office", Address: "10 Central Street", IsDropOff: tc.flag,
			})
			if err != nil {
				t.Fatal(err)
			}
			saved, ok := repo.warehouses[got.WarehouseID]
			if !ok || saved.IsDropOff != tc.want || got.IsDropOff != tc.want {
				t.Fatalf("saved=%+v response=%+v, want is_drop_off=%t", saved, got, tc.want)
			}
		})
	}
}

func TestListDropOffWarehouses(t *testing.T) {
	uc, repo := warehouseFixture()
	repo.warehouses = map[int]domain.Warehouse{
		1: {ID: 1, Name: "Central Post Office", Address: "10 Central Street", IsDropOff: true},
		2: {ID: 2, Name: "Storage Only", Address: "20 Central Street"},
	}
	got, err := uc.ListDropOffWarehouses(t.Context())
	want := dto.DropOffWarehouseResponse{WarehouseID: 1, WarehouseName: "Central Post Office", Address: "10 Central Street"}
	if err != nil || len(got) != 1 || got[0] != want {
		t.Fatalf("got %+v, %v, want %+v", got, err, want)
	}
	delete(repo.warehouses, 1)
	got, err = uc.ListDropOffWarehouses(t.Context())
	if err != nil || got == nil || len(got) != 0 {
		t.Fatalf("got %+v, %v, want an empty non-nil slice", got, err)
	}
}

func TestUpdateWarehousePreservesDropOffWhenOmitted(t *testing.T) {
	uc, repo := warehouseFixture()
	repo.warehouses[1] = domain.Warehouse{ID: 1, Name: "Storage", Address: "10 Central Street"}
	actor := Actor{UserID: 1, Role: RoleAdmin}
	req := dto.WarehouseReq{WarehouseName: "Renamed Storage", Address: "20 Central Street"}
	got, err := uc.UpdateWarehouse(t.Context(), actor, 1, req)
	if err != nil || got.IsDropOff || repo.warehouses[1].IsDropOff || got.WarehouseName != req.WarehouseName {
		t.Fatalf("update should rename the warehouse and preserve false: %+v, %v", got, err)
	}
	enabled := true
	req.IsDropOff = &enabled
	got, err = uc.UpdateWarehouse(t.Context(), actor, 1, req)
	if err != nil || !got.IsDropOff || !repo.warehouses[1].IsDropOff {
		t.Fatalf("explicit true should enable drop-off: %+v, %v", got, err)
	}
}

func (m *warehouseMemory) StaffUserExists(_ context.Context, id int) (bool, error) {
	return id == 22, nil
}

func (m *warehouseMemory) ListWarehouseStaff(_ context.Context, warehouseID int) ([]int, error) {
	ids := make([]int, 0)
	for staff := range m.staff {
		if staff.WarehouseID == warehouseID {
			ids = append(ids, staff.UserID)
		}
	}
	sort.Ints(ids)
	return ids, nil
}

func (m *warehouseMemory) AssignStaff(_ context.Context, staff domain.WarehouseStaff) error {
	m.staff[staff] = true
	return nil
}

func (m *warehouseMemory) RemoveStaff(_ context.Context, staff domain.WarehouseStaff) error {
	delete(m.staff, staff)
	return nil
}

func (m *warehouseMemory) HasStaff(ctx context.Context, warehouseID, userID int) (bool, error) {
	m.assignmentReadCtx = ctx
	return m.staff[domain.WarehouseStaff{WarehouseID: warehouseID, UserID: userID}], nil
}

func warehouseFixture() (*WarehouseUsecase, *warehouseMemory) {
	m := &warehouseMemory{
		warehouses: map[int]domain.Warehouse{1: {ID: 1, Name: "Central"}, 2: {ID: 2, Name: "West"}},
		staff:      map[domain.WarehouseStaff]bool{{WarehouseID: 1, UserID: 22}: true},
	}
	return NewWarehouseUsecase(m, nil, m), m
}

var warehouseStaff = Actor{UserID: 22, Role: "STAFF"}
var warehouseAdmin = Actor{UserID: 90, Role: "ADMIN"}

func TestWarehouseManagementValidatesStaffAndWarehouse(t *testing.T) {
	uc, m := warehouseFixture()
	ctx := t.Context()
	req := dto.WarehouseReq{WarehouseName: "North", Address: "3 Main St"}
	if _, err := uc.CreateWarehouse(ctx, warehouseStaff, req); !errors.Is(err, apperror.ErrForbidden) {
		t.Fatalf("staff created warehouse: %v", err)
	}
	created, err := uc.CreateWarehouse(ctx, warehouseAdmin, req)
	if err != nil || created.WarehouseID != 3 {
		t.Fatalf("create = %+v, %v", created, err)
	}
	req.WarehouseName = "North Hub"
	updated, err := uc.UpdateWarehouse(ctx, warehouseAdmin, 3, req)
	if err != nil || updated.WarehouseName != "North Hub" {
		t.Fatalf("update = %+v, %v", updated, err)
	}
	rows, total, err := uc.ListWarehouses(ctx, warehouseStaff, dto.WarehouseListQuery{Page: 3, Limit: 1})
	if err != nil || total != 3 || len(rows) != 1 || rows[0].WarehouseID != 3 {
		t.Fatalf("list = %+v, %d, %v", rows, total, err)
	}
	if err := uc.AssignStaff(ctx, warehouseAdmin, 3, dto.AssignStaffReq{UserID: 99}); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("unknown staff assignment: %v", err)
	}
	if err := uc.AssignStaff(ctx, warehouseAdmin, 99, dto.AssignStaffReq{UserID: 22}); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("unknown warehouse assignment: %v", err)
	}
	if err := uc.AssignStaff(ctx, warehouseAdmin, 3, dto.AssignStaffReq{UserID: 22}); err != nil || !m.staff[domain.WarehouseStaff{WarehouseID: 3, UserID: 22}] {
		t.Fatalf("assign staff: %v", err)
	}
	assigned, err := uc.ListWarehouseStaff(ctx, warehouseAdmin, 3)
	if err != nil || len(assigned) != 1 || assigned[0] != 22 {
		t.Fatalf("list warehouse staff = %+v, %v", assigned, err)
	}
	if _, err := uc.ListWarehouseStaff(ctx, warehouseStaff, 3); !errors.Is(err, apperror.ErrForbidden) {
		t.Fatalf("staff listed warehouse staff: %v", err)
	}
	if _, err := uc.ListWarehouseStaff(ctx, warehouseAdmin, 99); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("list unknown warehouse staff: %v", err)
	}
	if err := uc.RemoveStaff(ctx, warehouseAdmin, 3, 22); err != nil || m.staff[domain.WarehouseStaff{WarehouseID: 3, UserID: 22}] {
		t.Fatalf("remove staff: %v", err)
	}
	empty, err := uc.ListWarehouseStaff(ctx, warehouseAdmin, 3)
	if err != nil || empty == nil || len(empty) != 0 {
		t.Fatalf("list empty warehouse staff = %#v, %v", empty, err)
	}
}
