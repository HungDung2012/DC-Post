package postgres

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/internal/usecase"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

func TestOperationalOwnershipPostgres(t *testing.T) {
	dsn := os.Getenv("OWNERSHIP_TEST_DSN")
	if dsn == "" {
		t.Skip("requires isolated OWNERSHIP_TEST_DSN")
	}
	ctx := context.Background()
	admin, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatal(err)
	}
	defer admin.Close()
	schema := fmt.Sprintf("warehouse_operations_test_%d", time.Now().UnixNano())
	quoted := pgx.Identifier{schema}.Sanitize()
	if _, err = admin.Exec(ctx, "CREATE SCHEMA "+quoted); err != nil {
		t.Fatal(err)
	}
	defer func() {
		if _, err := admin.Exec(ctx, "DROP SCHEMA "+quoted+" CASCADE"); err != nil {
			t.Error(err)
		}
	}()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	files, err := filepath.Glob("../../../migrations/*.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	sort.Strings(files)
	for _, file := range files {
		sql, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = pool.Exec(ctx, string(sql)); err != nil {
			t.Fatalf("migration %s: %v", file, err)
		}
	}
	canonical := func(code string) map[string]any {
		return map[string]any{"customerId": int64(9000000000), "shipment": map[string]any{"trackingCode": code, "createdAt": "2026-12-04T00:00:00Z", "sender": map[string]any{"name": "Owner contact"}, "items": []any{map[string]any{"name": "Canonical cargo"}}}}
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != "secret" {
			w.WriteHeader(401)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if strings.HasPrefix(r.URL.Path, "/internal/staff/") {
			json.NewEncoder(w).Encode(map[string]any{"user_id": 45, "active": true, "roles": []string{"Shipper"}, "full_name": "Canonical shipper"})
			return
		}
		if r.Method == http.MethodPost {
			var req struct {
				TrackingCodes []string `json:"trackingCodes"`
			}
			if json.NewDecoder(r.Body).Decode(&req) != nil || len(req.TrackingCodes) == 0 || len(req.TrackingCodes) > 100 {
				w.WriteHeader(400)
				return
			}
			items := []any{}
			for _, code := range req.TrackingCodes {
				items = append(items, canonical(code))
			}
			json.NewEncoder(w).Encode(map[string]any{"items": items})
			return
		}
		if strings.Contains(r.URL.Path, "by-tracking/") {
			json.NewEncoder(w).Encode(canonical(r.URL.Path[strings.LastIndex(r.URL.Path, "/")+1:]))
			return
		}
		json.NewEncoder(w).Encode(map[string]any{"items": []any{canonical("CP-LIVE"), canonical("CP-CANCEL")}, "totalElements": 2, "totalPages": 1, "page": 0, "size": 100})
	}))
	defer server.Close()
	repo := NewShipmentRepository(pool)
	uc := usecase.NewShipmentUsecase(repo, NewWarehouseRepository(pool), NewTxManager(pool))
	uc.SetOwners(owner.NewCustomer(server.URL, "secret", server.Client()), owner.NewStaff(server.URL, "secret", server.Client()))
	request := dto.CustomerParcelSubmitReq{TrackingCode: "CP-LIVE", ExternalCustomerID: 9000000000, PickupMethod: "HOME_PICKUP", SenderName: "Transient sender", SenderPhone: "0123", SenderAddress: "Sender address", RecipientName: "Transient recipient", RecipientPhone: "0456", RecipientAddress: "Recipient address"}
	for range 2 {
		if _, err = uc.SubmitCustomerParcel(ctx, "submit-live", request); err != nil {
			t.Fatal(err)
		}
	}
	if _, err = uc.AssignCustomerParcelShipper(ctx, "CP-LIVE", dto.AssignCustomerParcelShipperReq{ShipperUserID: 45}); err != nil {
		t.Fatal(err)
	}
	public, err := uc.GetPublicTracking(ctx, "CP-LIVE")
	if err != nil || len(public.Events) != 1 || public.Events[0].StatusCode != "CREATED" {
		t.Fatalf("want one public CREATED event after assignment, got %+v (%v)", public.Events, err)
	}
	shipment, err := repo.GetByTrackingCode(ctx, "CP-LIVE")
	if err != nil {
		t.Fatal(err)
	}
	// Concurrent identical commands serialize on the operation row and append once.
	var wg sync.WaitGroup
	errs := make(chan error, 2)
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := uc.UpdateAssignmentStatus(ctx, 45, shipment.ID, usecase.AssignmentStatusRequest{Status: "IN_TRANSIT", RequestKey: "picked-up"})
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatal(err)
		}
	}
	for _, step := range []usecase.AssignmentStatusRequest{{Status: "OUT_FOR_DELIVERY", RequestKey: "out"}, {Status: "DELIVERY_FAILED", Note: "Recipient unavailable", RequestKey: "failed"}} {
		if _, err = uc.UpdateAssignmentStatus(ctx, 45, shipment.ID, step); err != nil {
			t.Fatal(err)
		}
	}
	events, err := repo.ListTrackingEvents(ctx, shipment.ID)
	if err != nil || len(events) != 5 || events[0].Note != "Recipient unavailable" || events[0].AssignedShipperID == nil || *events[0].AssignedShipperID != 45 {
		t.Fatalf("event history roundtrip: %+v %v", events, err)
	}
	public, err = uc.GetPublicTracking(ctx, "CP-LIVE")
	if err != nil || len(public.Events) != 4 || public.Events[0].StatusCode != "DELIVERY_FAILED" {
		t.Fatalf("want four public milestones including the delivery result, got %+v (%v)", public.Events, err)
	}
	private, err := uc.GetInternalTracking(ctx, "CP-LIVE")
	if err != nil || private.ExternalCustomerID == nil || *private.ExternalCustomerID != 9000000000 || private.ShipperUserID == nil {
		t.Fatalf("GPS bridge: %+v %v", private, err)
	}
	list, err := uc.ListAssignments(ctx, 45, 1, 10, "Owner contact", "")
	if err != nil || len(list.Items) != 1 || list.Items[0].Operation.CurrentStatus != "DELIVERY_FAILED" {
		t.Fatalf("canonical assignment page: %+v %v", list, err)
	}
	request.TrackingCode = "CP-CANCEL"
	if _, err = uc.SubmitCustomerParcel(ctx, "submit-cancel", request); err != nil {
		t.Fatal(err)
	}
	if _, err = uc.CancelCustomerParcel(ctx, "CP-CANCEL", "cancel-1", dto.CustomerParcelCancelReq{Reason: "Customer cancellation"}); err != nil {
		t.Fatal(err)
	}
	summary, err := uc.GetCustomerShipmentSummary(ctx, 9000000000, "2026-12-04T00:00:00Z", "2026-12-05T00:00:00Z")
	if err != nil || summary.Total != 2 || summary.Failed != 1 || summary.Cancelled != 1 {
		t.Fatalf("summary: %+v %v", summary, err)
	}
}
