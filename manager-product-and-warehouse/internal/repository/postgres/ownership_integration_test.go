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

	"dc-post/manager-product-and-warehouse/internal/domain"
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
	t.Run("warehouse edits preserve omitted location fields and clear explicit values", func(t *testing.T) {
		repository := NewWarehouseRepository(pool)
		warehouses := usecase.NewWarehouseUsecase(repository, nil, nil)
		actor := usecase.Actor{UserID: 1, Role: usecase.RoleAdmin}
		lat, lng := 0.0, 105.8542
		created, err := warehouses.CreateWarehouse(ctx, actor, dto.WarehouseReq{
			WarehouseName: "Kho thử nghiệm", Address: "Hà Nội", Latitude: &lat, Longitude: &lng,
			AddressNote: "Cổng số 2", WarehouseType: "HUB", RegionCode: "HN",
		})
		if err != nil {
			t.Fatal(err)
		}
		updated, err := warehouses.UpdateWarehouse(ctx, actor, created.WarehouseID,
			dto.WarehouseReq{WarehouseName: "Kho đã đổi tên", Address: "Hà Nội"})
		if err != nil || updated.Latitude == nil || *updated.Latitude != lat || updated.Longitude == nil ||
			*updated.Longitude != lng || updated.AddressNote != "Cổng số 2" || updated.WarehouseType != "HUB" || updated.RegionCode != "HN" {
			t.Fatalf("legacy update lost location fields: %+v, %v", updated, err)
		}
		var clear dto.WarehouseReq
		if err := json.Unmarshal([]byte(`{"warehouse_name":"Kho đã đổi tên","address":"Hà Nội","latitude":null,"longitude":null,"address_note":""}`), &clear); err != nil {
			t.Fatal(err)
		}
		updated, err = warehouses.UpdateWarehouse(ctx, actor, created.WarehouseID, clear)
		if err != nil || updated.Latitude != nil || updated.Longitude != nil || updated.AddressNote != "" || updated.WarehouseType != "HUB" {
			t.Fatalf("explicit clear changed the wrong fields: %+v, %v", updated, err)
		}
		stored, err := repository.GetWarehouseByID(ctx, created.WarehouseID)
		if err != nil || stored.Latitude != nil || stored.Longitude != nil || stored.AddressNote != "" || stored.WarehouseType != "HUB" {
			t.Fatalf("warehouse did not persist the update: %+v, %v", stored, err)
		}
	})
	canonical := func(code string) map[string]any {
		if code == "CP-TRANSFER" {
			return map[string]any{"customerId": int64(9000000000), "shipment": map[string]any{
				"trackingCode": code, "pickupMethod": "HOME_PICKUP",
				"sender":    map[string]string{"address": "Quận Hoàn Kiếm, Hà Nội"},
				"recipient": map[string]string{"address": "Quận Ngô Quyền, Hải Phòng"},
			}}
		}
		return map[string]any{"customerId": int64(9000000000), "shipment": map[string]any{"trackingCode": code, "createdAt": "2026-12-04T00:00:00Z", "sender": map[string]any{"name": "Owner contact"}, "items": []any{map[string]any{"name": "Canonical cargo"}}}}
	}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != "secret" {
			w.WriteHeader(401)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/internal/shippers/candidates" {
			fmt.Fprint(w, `{"data":[{"user_id":45}]}`)
			return
		}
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
	t.Run("reassignment stores an offer and releases the old assignment", func(t *testing.T) {
		result, err := uc.AutoAssignCustomerParcel(ctx, usecase.Actor{UserID: 1, Role: usecase.RoleAdmin}, "CP-LIVE")
		if err != nil || result.AssignmentStatus != "PENDING_ACCEPTANCE" || result.ShipperID != nil || result.OfferedShipperID == nil || *result.OfferedShipperID != 45 || result.OfferedAt == nil {
			t.Fatalf("offer: %+v %v", result, err)
		}
		loads, err := repo.CountActiveShipperLoads(ctx)
		if err != nil || loads[45] != 1 {
			t.Fatalf("pending load: %+v %v", loads, err)
		}
		page, err := uc.ListAssignments(ctx, 45, 1, 10, "search misses offer", "CREATED")
		if err != nil || len(page.Items) != 0 || len(page.PendingOffers) != 1 ||
			page.PendingOffers[0].Customer.Shipment.TrackingCode != "CP-LIVE" || page.PendingOffers[0].OfferID == 0 {
			t.Fatalf("shipper offer list: %+v %v", page, err)
		}
		filtered, err := uc.ListCustomerParcelsFiltered(ctx, usecase.Actor{UserID: 1, Role: usecase.RoleAdmin}, 1, 100, "", "DELIVERY_FAILED", "PENDING_ACCEPTANCE")
		if err != nil || filtered.Pagination.Total != 1 || len(filtered.Items) != 1 || filtered.Items[0].Customer.Shipment.TrackingCode != "CP-LIVE" {
			t.Fatalf("combined filters: %+v %v", filtered, err)
		}
		accepted, err := uc.AcceptShipperOffer(ctx, 45, shipment.ID)
		if err != nil || accepted.AssignmentStatus != "ACCEPTED" || accepted.ShipperID == nil || *accepted.ShipperID != 45 || accepted.OfferedShipperID != nil {
			t.Fatalf("accepted: %+v %v", accepted, err)
		}
		page, err = uc.ListAssignments(ctx, 45, 1, 10, "", "")
		if err != nil || len(page.Items) != 1 || len(page.PendingOffers) != 0 {
			t.Fatalf("accepted list: %+v %v", page, err)
		}
	})
	t.Run("warehouse transfer persists the route receipt and shipper release", func(t *testing.T) {
		warehouses := NewWarehouseRepository(pool)
		hub := domain.Warehouse{Name: "Kho trung chuyển Bắc", Address: "Bắc Ninh", WarehouseType: "HUB"}
		if err := warehouses.CreateWarehouse(ctx, &hub); err != nil {
			t.Fatal(err)
		}
		origin := domain.Warehouse{Name: "Kho Hoàn Kiếm", Address: "Quận Hoàn Kiếm, Hà Nội", WarehouseType: "BRANCH", ParentHubID: &hub.ID}
		dest := domain.Warehouse{Name: "Kho Ngô Quyền", Address: "Quận Ngô Quyền, Hải Phòng", WarehouseType: "BRANCH", ParentHubID: &hub.ID}
		for _, wh := range []*domain.Warehouse{&origin, &dest} {
			if err := warehouses.CreateWarehouse(ctx, wh); err != nil {
				t.Fatal(err)
			}
		}
		const receiver, shipper = 8, 45
		if err := warehouses.AssignStaff(ctx, domain.WarehouseStaff{WarehouseID: hub.ID, UserID: receiver}); err != nil {
			t.Fatal(err)
		}
		status, err := repo.GetStatusByCode(ctx, domain.ShipmentStatusInTransit)
		if err != nil {
			t.Fatal(err)
		}
		shipperID := shipper
		shipment := domain.Shipment{TrackingCode: "CP-TRANSFER", CurrentWarehouseID: &origin.ID, StatusID: status.ID, ShipperID: &shipperID}
		if err := repo.Create(ctx, &shipment); err != nil {
			t.Fatal(err)
		}
		admin := usecase.Actor{Role: usecase.RoleAdmin, UserID: 9}
		route, err := uc.PlanShipmentRoute(ctx, admin, shipment.ID)
		if err != nil || route.NextWarehouseID == nil || *route.NextWarehouseID != hub.ID || len(route.TransferLegs) != 2 {
			t.Fatalf("plan: %+v, %v", route, err)
		}
		handedOver, err := uc.HandoverAssignmentToWarehouse(ctx, shipper, shipment.ID, dto.WarehouseTransferRequest{RequestKey: "handover-pg"})
		if err != nil || handedOver.PendingReceiveWarehouseID == nil || *handedOver.PendingReceiveWarehouseID != hub.ID ||
			handedOver.TransferLegs[0].Status != domain.LegInProgress {
			t.Fatalf("handover: %+v, %v", handedOver, err)
		}
		offer := domain.ShipmentAssignmentOffer{ShipmentID: shipment.ID, ShipperID: 46, Status: domain.OfferPending}
		if err := repo.CreateAssignmentOffer(ctx, &offer); err != nil {
			t.Fatal(err)
		}
		actor := usecase.Actor{Role: usecase.RoleStaff, UserID: receiver}
		for range 2 {
			received, err := uc.ReceiveShipmentAtWarehouse(ctx, actor, shipment.ID, dto.WarehouseTransferRequest{WarehouseID: hub.ID, RequestKey: "receipt-pg"})
			if err != nil || received.NextWarehouseID == nil || *received.NextWarehouseID != dest.ID ||
				received.PendingReceiveWarehouseID != nil || received.ShipperID != nil || received.AssignmentStatus != domain.AssignmentUnassigned {
				t.Fatalf("receipt: %+v, %v", received, err)
			}
		}
		replanned, err := uc.PlanShipmentRoute(ctx, admin, shipment.ID)
		if err != nil || len(replanned.TransferLegs) != 2 || replanned.TransferLegs[0].ID != route.TransferLegs[0].ID ||
			replanned.TransferLegs[0].CompletedAt == nil || replanned.TransferLegs[0].Status != domain.LegCompleted ||
			replanned.TransferLegs[1].ToWarehouseName != dest.Name {
			t.Fatalf("replan must preserve completed history: %+v, %v", replanned, err)
		}
		public, err := uc.GetPublicTracking(ctx, shipment.TrackingCode)
		if err != nil || len(public.Events) != 2 || !strings.Contains(public.Events[0].Area, hub.Name) {
			t.Fatalf("public tracking: %+v, %v", public, err)
		}
		var offerStatus string
		if err := pool.QueryRow(ctx, "SELECT status FROM shipment_assignment_offers WHERE offer_id=$1", offer.ID).Scan(&offerStatus); err != nil || offerStatus != domain.OfferCancelled {
			t.Fatalf("offer status=%q err=%v", offerStatus, err)
		}
	})
	t.Run("warehouse inventory and history read operational tables", func(t *testing.T) {
		verifyWarehouseInventoryQueries(t, pool)
	})
}
