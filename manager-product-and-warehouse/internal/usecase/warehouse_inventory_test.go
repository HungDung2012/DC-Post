package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type inventoryReader struct {
	*warehouseMemory
	parcels func(context.Context, int, bool, *domain.Page) ([]domain.WarehouseParcel, int, error)
	events  func(context.Context, int, domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error)
}

func (m inventoryReader) ListWarehouseParcels(ctx context.Context, id int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error) {
	return m.parcels(ctx, id, pending, page)
}

func (m inventoryReader) ListWarehouseEvents(ctx context.Context, id int, filter domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error) {
	return m.events(ctx, id, filter)
}

func TestWarehouseInventorySearchesCanonicalNamesBeforePagination(t *testing.T) {
	_, memory := warehouseFixture()
	rows := make([]domain.WarehouseParcel, 0, 101)
	for i := range 101 {
		rows = append(rows, domain.WarehouseParcel{
			Shipment:   domain.Shipment{ID: i + 1, TrackingCode: fmt.Sprintf("CP-%03d", i), AssignmentStatus: domain.AssignmentAccepted},
			StatusCode: domain.ShipmentStatusInTransit,
		})
	}
	store := inventoryReader{warehouseMemory: memory, parcels: func(ctx context.Context, id int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error) {
		if ctx != memory.assignmentReadCtx || ctx != memory.txCtx || id != 1 || !pending || page != nil {
			t.Fatalf("expected unpaged search under the warehouse assignment lock: id=%d pending=%t page=%+v", id, pending, page)
		}
		return rows, len(rows), nil
	}}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var query struct{ TrackingCodes []string }
		if r.Method != http.MethodPost || r.URL.Path != "/api/v1/internal/shipments/batch" || r.Header.Get("X-API-Key") != "owner-key" ||
			json.NewDecoder(r.Body).Decode(&query) != nil || len(query.TrackingCodes) == 0 || len(query.TrackingCodes) > 100 {
			t.Error("invalid canonical batch request")
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		items := make([]any, 0, len(query.TrackingCodes))
		for _, code := range query.TrackingCodes {
			name, recipient := "Other cargo", "Other recipient"
			switch code {
			case "CP-000":
				name = "Áo khoác"
			case "CP-100":
				recipient = "Áo Nguyễn"
			}
			items = append(items, map[string]any{"shipment": map[string]any{
				"trackingCode": code, "recipient": map[string]string{"name": recipient}, "recipientCollectAmount": 12000,
				"items": []any{map[string]any{"name": name, "quantity": 2}},
			}})
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"items": items})
	}))
	defer server.Close()
	uc := NewWarehouseUsecase(store, owner.NewCustomer(server.URL, "owner-key", server.Client()), memory)
	items, total, err := uc.GetWarehouseInventory(t.Context(), warehouseStaff, 1, dto.InventoryListQuery{
		Mode: "pending_receive", Search: "  ÁO  ", Page: 2, Limit: 1,
	})
	if err != nil || total != 2 || len(items) != 1 || items[0].Operation.ShipmentID != 101 {
		t.Fatalf("items=%+v total=%d err=%v", items, total, err)
	}
	if raw := string(items[0].Customer.Raw); !strings.Contains(raw, `"recipientCollectAmount":12000`) || !strings.Contains(raw, `"quantity":2`) {
		t.Fatalf("canonical fields lost: %s", raw)
	}
}

func TestWarehouseInventoryFailsClosedForMissingCanonicalParcel(t *testing.T) {
	_, memory := warehouseFixture()
	store := inventoryReader{warehouseMemory: memory, parcels: func(_ context.Context, _ int, pending bool, page *domain.Page) ([]domain.WarehouseParcel, int, error) {
		if pending || page == nil || page.Offset != 0 || page.Limit != 20 {
			t.Fatalf("expected default stored page, pending=%t page=%+v", pending, page)
		}
		return []domain.WarehouseParcel{{Shipment: domain.Shipment{TrackingCode: "CP-MISSING"}}}, 1, nil
	}}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		fmt.Fprint(w, `{"items":[]}`)
	}))
	defer server.Close()
	uc := NewWarehouseUsecase(store, owner.NewCustomer(server.URL, "owner-key", server.Client()), memory)
	items, _, err := uc.GetWarehouseInventory(t.Context(), warehouseAdmin, 1, dto.InventoryListQuery{})
	if items != nil || !errors.Is(err, owner.ErrUnavailable) {
		t.Fatalf("items=%+v err=%v", items, err)
	}
}

func TestWarehouseInventoryAndEventsRejectUnassignedStaffAndUnknownWarehouse(t *testing.T) {
	_, memory := warehouseFixture()
	uc := NewWarehouseUsecase(inventoryReader{warehouseMemory: memory}, nil, memory)
	for _, tc := range []struct {
		actor Actor
		id    int
		want  error
	}{
		{warehouseStaff, 2, apperror.ErrWarehouseAccessDenied},
		{warehouseStaff, 99, apperror.ErrWarehouseAccessDenied},
		{warehouseAdmin, 99, apperror.ErrResourceNotFound},
	} {
		_, _, inventoryErr := uc.GetWarehouseInventory(t.Context(), tc.actor, tc.id, dto.InventoryListQuery{})
		_, _, eventsErr := uc.ListWarehouseEvents(t.Context(), tc.actor, tc.id, dto.WarehouseEventQuery{})
		if !errors.Is(inventoryErr, tc.want) || !errors.Is(eventsErr, tc.want) {
			t.Errorf("actor=%+v warehouse=%d inventory=%v events=%v want=%v", tc.actor, tc.id, inventoryErr, eventsErr, tc.want)
		}
	}
}

func TestWarehouseEventDatesCoverTheSelectedVietnamDay(t *testing.T) {
	_, memory := warehouseFixture()
	store := inventoryReader{warehouseMemory: memory, events: func(ctx context.Context, id int, filter domain.WarehouseEventFilter) ([]domain.WarehouseEvent, int, error) {
		if ctx != memory.assignmentReadCtx || id != 1 || filter.Offset != 10 || filter.TrackingCode != "CP-7" ||
			filter.From.UTC().Format(time.RFC3339) != "2026-12-15T17:00:00Z" || filter.Before.UTC().Format(time.RFC3339) != "2026-12-16T17:00:00Z" {
			t.Fatalf("warehouse=%d filter=%+v", id, filter)
		}
		return nil, 8, nil
	}}
	uc := NewWarehouseUsecase(store, nil, memory)
	items, total, err := uc.ListWarehouseEvents(t.Context(), warehouseStaff, 1, dto.WarehouseEventQuery{
		FromDate: "2026-12-16", ToDate: "2026-12-16", TrackingCode: " CP-7 ", Page: 2, Limit: 10,
	})
	if err != nil || total != 8 || items == nil || len(items) != 0 {
		t.Fatalf("items=%+v total=%d err=%v", items, total, err)
	}
	_, _, err = uc.ListWarehouseEvents(t.Context(), warehouseStaff, 1, dto.WarehouseEventQuery{
		FromDate: "2026-12-16", ToDate: "2026-12-15",
	})
	if !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("inverted date range: %v", err)
	}
}
