package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"maps"
	"strings"
	"testing"
	"time"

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
	domain.WarehouseRepository
	warehouses         map[int]domain.Warehouse
	stock              map[int]domain.Inventory
	staff              map[domain.WarehouseStaff]bool
	log                []domain.InventoryTransaction
	failProduct        int
	txCtx              context.Context
	historyFilter      domain.InventoryTransactionFilter
	historyStaff       int
	scopeInventoryRead bool
	assignmentReadCtx  context.Context
}

func (m *warehouseMemory) WithTransaction(ctx context.Context, fn func(context.Context) error) error {
	txCtx, cancel := context.WithCancel(ctx)
	defer cancel()
	m.txCtx = txCtx
	stock, log := maps.Clone(m.stock), len(m.log)
	if err := fn(txCtx); err != nil {
		m.stock, m.log = stock, m.log[:log]
		return err
	}
	return nil
}

func (m *warehouseMemory) requireTx(ctx context.Context) {
	if ctx != m.txCtx {
		panic("inventory write or lock outside transaction")
	}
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

func (m *warehouseMemory) ListInventory(ctx context.Context, _ int, _ domain.InventoryFilter) ([]domain.Inventory, int, error) {
	if m.scopeInventoryRead && (ctx != m.txCtx || ctx != m.assignmentReadCtx) {
		return nil, 0, errors.New("assignment lock expired before inventory read")
	}
	return []domain.Inventory{m.stock[1]}, 1, nil
}

func (m *warehouseMemory) EnsureInventory(ctx context.Context, warehouseID, productID int) error {
	m.requireTx(ctx)
	if _, ok := m.stock[productID]; !ok {
		m.stock[productID] = domain.Inventory{ID: productID, ProductID: productID, WarehouseID: warehouseID}
	}
	return nil
}

func (m *warehouseMemory) LockInventoryForUpdate(ctx context.Context, _ int, ids []int) (map[int]*domain.Inventory, error) {
	m.requireTx(ctx)
	rows := make(map[int]*domain.Inventory)
	for _, id := range ids {
		if item, ok := m.stock[id]; ok {
			rows[id] = &item
		}
	}
	return rows, nil
}

func (m *warehouseMemory) UpdateInventory(ctx context.Context, row *domain.Inventory) error {
	m.requireTx(ctx)
	m.stock[row.ProductID] = *row
	return nil
}

var errAuditWrite = errors.New("audit write failed")

func (m *warehouseMemory) CreateInventoryTransaction(ctx context.Context, entry *domain.InventoryTransaction) error {
	m.requireTx(ctx)
	if entry.ProductID == m.failProduct {
		return errAuditWrite
	}
	entry.ID = len(m.log) + 1
	m.log = append(m.log, *entry)
	return nil
}

func (m *warehouseMemory) ListInventoryTransactions(_ context.Context, filter domain.InventoryTransactionFilter) ([]domain.InventoryTransaction, int, error) {
	m.historyFilter, m.historyStaff = filter, 0
	return m.log, len(m.log), nil
}

func (m *warehouseMemory) ListStaffInventoryTransactions(_ context.Context, userID int, filter domain.InventoryTransactionFilter) ([]domain.InventoryTransaction, int, error) {
	m.historyFilter, m.historyStaff = filter, userID
	return m.log, len(m.log), nil
}

func warehouseFixture() (*WarehouseUsecase, *warehouseMemory) {
	m := &warehouseMemory{
		warehouses: map[int]domain.Warehouse{1: {ID: 1, Name: "Central"}, 2: {ID: 2, Name: "West"}},
		stock:      map[int]domain.Inventory{1: {ID: 1, WarehouseID: 1, ProductID: 1, Quantity: 10, ReservedQuantity: 7}},
		staff:      map[domain.WarehouseStaff]bool{{WarehouseID: 1, UserID: 22}: true},
	}
	products := &productMemory{products: map[int]domain.Product{
		1: {ID: 1, Code: "P-1", Name: "Carton", UnitPrice: 125}, 2: {ID: 2, Code: "P-2", Name: "Tape"},
	}}
	return NewWarehouseUsecase(m, products, m), m
}

var warehouseStaff = Actor{UserID: 22, Role: "STAFF"}
var warehouseAdmin = Actor{UserID: 90, Role: "ADMIN"}

func TestImportStock_CreatesOrIncrementsInventoryAndLogsTransaction(t *testing.T) {
	uc, m := warehouseFixture()
	req := dto.ImportStockReq{WarehouseID: 1, Items: []dto.StockItem{{ProductID: 2, Quantity: 4}, {ProductID: 1, Quantity: 3}}}

	result, err := uc.ImportStock(t.Context(), warehouseStaff, req)
	if err != nil {
		t.Fatal(err)
	}
	if m.stock[1].Quantity != 13 || m.stock[1].ReservedQuantity != 7 || m.stock[2].Quantity != 4 || len(m.log) != 2 {
		t.Fatalf("stock = %+v, log = %+v", m.stock, m.log)
	}
	for i, entry := range m.log {
		item := req.Items[i]
		if entry.TransactionType != "IMPORT" || entry.WarehouseID != 1 || entry.PerformedBy != 22 ||
			entry.ProductID != item.ProductID || entry.Quantity != item.Quantity || entry.ShipmentID != nil {
			t.Fatalf("unexpected import entry: %+v", entry)
		}
	}
	if len(result.Transactions) != 2 || result.Transactions[0].NewStockQuantity != 4 || result.Transactions[1].NewStockQuantity != 13 {
		t.Fatalf("unexpected import result: %+v", result)
	}
}

func TestImportStockRollsBackBatchOnAuditError(t *testing.T) {
	uc, m := warehouseFixture()
	m.failProduct = 2
	req := dto.ImportStockReq{WarehouseID: 1, Items: []dto.StockItem{{ProductID: 1, Quantity: 3}, {ProductID: 2, Quantity: 4}}}
	if _, err := uc.ImportStock(t.Context(), warehouseAdmin, req); !errors.Is(err, errAuditWrite) {
		t.Fatalf("import error = %v", err)
	}
	if m.stock[1].Quantity != 10 || len(m.stock) != 1 || len(m.log) != 0 {
		t.Fatalf("partial import: stock = %+v, log = %+v", m.stock, m.log)
	}
}

func TestExportManualStock_FailsWhenExceedsAvailableStock(t *testing.T) {
	uc, m := warehouseFixture()
	req := dto.ExportStockReq{WarehouseID: 1, Items: []dto.StockItem{{ProductID: 1, Quantity: 2}, {ProductID: 1, Quantity: 2}}}
	if _, err := uc.ExportManualStock(t.Context(), warehouseStaff, req); !errors.Is(err, apperror.ErrInsufficientStock) {
		t.Fatalf("export error = %v", err)
	}
	if m.stock[1].Quantity != 10 || len(m.log) != 0 {
		t.Fatal("insufficient export changed stock")
	}
}

func TestExportManualStockLogsNegativeQuantityWithNoShipment(t *testing.T) {
	uc, m := warehouseFixture()
	req := dto.ExportStockReq{WarehouseID: 1, Items: []dto.StockItem{{ProductID: 1, Quantity: 3}}}
	if _, err := uc.ExportManualStock(t.Context(), warehouseAdmin, req); err != nil {
		t.Fatal(err)
	}
	if m.stock[1].Quantity != 7 || m.stock[1].ReservedQuantity != 7 || len(m.log) != 1 {
		t.Fatalf("stock = %+v, log = %+v", m.stock, m.log)
	}
	entry := m.log[0]
	if entry.TransactionType != "EXPORT" || entry.Quantity != -3 || entry.ShipmentID != nil || entry.PerformedBy != 90 {
		t.Fatalf("unexpected export entry: %+v", entry)
	}
}

func TestAdjustStock_FailsWhenBelowReservedQuantity(t *testing.T) {
	uc, m := warehouseFixture()
	req := dto.AdjustStockReq{WarehouseID: 1, ProductID: 1, ActualQuantity: 6}
	if _, err := uc.AdjustStock(t.Context(), warehouseStaff, req); !errors.Is(err, apperror.ErrBelowReservedStock) {
		t.Fatalf("adjust error = %v", err)
	}
	if m.stock[1].Quantity != 10 || len(m.log) != 0 {
		t.Fatal("rejected count changed stock")
	}
}

func TestAdjustStockLogsSignedDifferenceAtReservedBoundary(t *testing.T) {
	uc, m := warehouseFixture()
	req := dto.AdjustStockReq{WarehouseID: 1, ProductID: 1, ActualQuantity: 7}
	if _, err := uc.AdjustStock(t.Context(), warehouseStaff, req); err != nil {
		t.Fatal(err)
	}
	if m.stock[1].Quantity != 7 || m.stock[1].ReservedQuantity != 7 || len(m.log) != 1 ||
		m.log[0].TransactionType != "ADJUST" || m.log[0].Quantity != -3 {
		t.Fatalf("stock = %+v, log = %+v", m.stock, m.log)
	}
}

func TestStaffWarehouseAccess_DeniedWhenNotAssigned(t *testing.T) {
	uc, m := warehouseFixture()
	ctx := t.Context()
	items := []dto.StockItem{{ProductID: 1, Quantity: 1}}
	id := 2
	_, importErr := uc.ImportStock(ctx, warehouseStaff, dto.ImportStockReq{WarehouseID: id, Items: items})
	_, exportErr := uc.ExportManualStock(ctx, warehouseStaff, dto.ExportStockReq{WarehouseID: id, Items: items})
	_, adjustErr := uc.AdjustStock(ctx, warehouseStaff, dto.AdjustStockReq{WarehouseID: id, ProductID: 1, ActualQuantity: 9})
	_, _, inventoryErr := uc.GetWarehouseInventory(ctx, warehouseStaff, id, dto.InventoryListQuery{})
	_, _, historyErr := uc.ListInventoryTransactions(ctx, warehouseStaff, dto.InventoryTxFilter{WarehouseID: &id})
	for name, err := range map[string]error{"import": importErr, "export": exportErr, "adjust": adjustErr, "inventory": inventoryErr, "history": historyErr} {
		if !errors.Is(err, apperror.ErrWarehouseAccessDenied) {
			t.Errorf("%s: %v", name, err)
		}
	}
	if len(m.log) != 0 {
		t.Fatal("denied mutations wrote transactions")
	}
	if _, _, err := uc.GetWarehouseInventory(ctx, warehouseAdmin, id, dto.InventoryListQuery{}); err != nil {
		t.Fatalf("unassigned administrator: %v", err)
	}
}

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
	if err := uc.RemoveStaff(ctx, warehouseAdmin, 3, 22); err != nil || m.staff[domain.WarehouseStaff{WarehouseID: 3, UserID: 22}] {
		t.Fatalf("remove staff: %v", err)
	}
}

func TestWarehouseInventoryIncludesProductAndAvailableQuantity(t *testing.T) {
	uc, m := warehouseFixture()
	m.scopeInventoryRead = true
	items, total, err := uc.GetWarehouseInventory(t.Context(), warehouseStaff, 1, dto.InventoryListQuery{})
	if err != nil || total != 1 || len(items) != 1 || items[0].AvailableQuantity != 3 || items[0].WarehouseName != "Central" ||
		items[0].Product.ProductCode != "P-1" || items[0].Product.UnitPrice != 1.25 {
		t.Fatalf("inventory = %+v, %d, %v", items, total, err)
	}
}

func TestTransactionHistoryScopesUnfilteredStaffAndIncludesReferenceDetails(t *testing.T) {
	uc, m := warehouseFixture()
	m.log = []domain.InventoryTransaction{{ID: 10, WarehouseID: 1, ProductID: 1, Quantity: 3, TransactionType: "IMPORT"}}
	filter := dto.InventoryTxFilter{FromDate: "2026-11-23", ToDate: "2026-11-24", TransactionType: "IMPORT"}
	rows, total, err := uc.ListInventoryTransactions(t.Context(), warehouseStaff, filter)
	if err != nil || total != 1 || len(rows) != 1 || rows[0].Warehouse.WarehouseName != "Central" || rows[0].Product.ProductCode != "P-1" {
		t.Fatalf("history = %+v, %d, %v", rows, total, err)
	}
	if m.historyStaff != 22 || m.historyFilter.WarehouseID != nil || m.historyFilter.Limit != 20 ||
		m.historyFilter.From == nil || m.historyFilter.Before == nil ||
		m.historyFilter.From.Format(time.RFC3339) != "2026-11-23T00:00:00Z" ||
		m.historyFilter.Before.Format(time.RFC3339) != "2026-11-25T00:00:00Z" {
		t.Fatalf("staff = %d; filter = %+v", m.historyStaff, m.historyFilter)
	}
	if _, _, err := uc.ListInventoryTransactions(t.Context(), warehouseAdmin, filter); err != nil || m.historyStaff != 0 {
		t.Fatalf("admin history: %v; staff scope = %d", err, m.historyStaff)
	}
}
