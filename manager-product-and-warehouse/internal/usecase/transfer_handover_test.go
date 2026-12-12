package usecase

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type transferStore struct {
	offerStore
	legs []domain.ShipmentTransferLeg
}

func (s *transferStore) ReplaceTransferLegs(_ context.Context, _ int, legs []domain.ShipmentTransferLeg) error {
	s.legs = append([]domain.ShipmentTransferLeg(nil), legs...)
	for i := range s.legs {
		if s.legs[i].ID == 0 {
			s.legs[i].ID = i + 1
		}
	}
	return nil
}

func (s *transferStore) ListTransferLegs(context.Context, int) ([]domain.ShipmentTransferLeg, error) {
	return append([]domain.ShipmentTransferLeg(nil), s.legs...), nil
}

func (s *transferStore) UpdateTransferLeg(_ context.Context, leg *domain.ShipmentTransferLeg) error {
	s.legs[leg.ID-1] = *leg
	return nil
}

type transferWarehouses struct {
	*uc01Stock
	locations []domain.Warehouse
	allowed   int
	checked   []int
}

func (w *transferWarehouses) HasStaff(_ context.Context, warehouseID, _ int) (bool, error) {
	w.checked = append(w.checked, warehouseID)
	return warehouseID == w.allowed, nil
}

func (w *transferWarehouses) GetWarehouseByID(_ context.Context, id int) (*domain.Warehouse, error) {
	for _, wh := range w.locations {
		if wh.ID == id {
			return &wh, nil
		}
	}
	return nil, apperror.ErrResourceNotFound
}

func (w *transferWarehouses) ListWarehouses(_ context.Context, page domain.Page) ([]domain.Warehouse, int, error) {
	return w.locations[page.Offset:min(page.Offset+page.Limit, len(w.locations))], len(w.locations), nil
}

func transferFixture(t *testing.T, pickupFields, recipient string) (*ShipmentUsecase, *transferStore, *transferWarehouses) {
	t.Helper()
	_, _, stock, _, tx := setupUC01()
	store := &transferStore{}
	shipper, hub := 45, 2
	store.shipment = domain.Shipment{ID: 70, TrackingCode: "CP-42", StatusID: 1, ShipperID: &shipper, AssignmentStatus: domain.AssignmentAccepted}
	warehouses := &transferWarehouses{uc01Stock: stock, locations: []domain.Warehouse{
		{ID: 1, Name: "Kho Hà Nội", Address: "Hà Nội", WarehouseType: "BRANCH", ParentHubID: &hub},
		{ID: 2, Name: "Kho trung chuyển", Address: "Hải Dương", WarehouseType: "HUB"},
		{ID: 3, Name: "Kho Hải Phòng", Address: "Hải Phòng", WarehouseType: "BRANCH", ParentHubID: &hub},
		{ID: 4, Name: "Kho Đà Nẵng", Address: "Đà Nẵng", WarehouseType: "BRANCH"},
	}}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.URL.Path == "/api/v1/internal/shipments/by-tracking/CP-42":
			fmt.Fprintf(w, `{"customerId":101,"shipment":{"trackingCode":"CP-42",%s,"sender":{"address":"Hà Nội"},"recipient":{"address":%q}}}`, pickupFields, recipient)
		case strings.HasPrefix(r.URL.Path, "/internal/staff/"):
			id := strings.TrimPrefix(r.URL.Path, "/internal/staff/")
			fmt.Fprintf(w, `{"user_id":%s,"active":%t,"roles":["Shipper"]}`, id, id != "47")
		default:
			t.Errorf("unexpected owner endpoint: %s", r.URL.Path)
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	t.Cleanup(server.Close)
	uc := NewShipmentUsecase(store, warehouses, tx)
	uc.SetOwners(owner.NewCustomer(server.URL, "customer-key", server.Client()), owner.NewStaff(server.URL, "staff-key", server.Client()))
	return uc, store, warehouses
}

func TestTransferHandoverAndReceiveAdvancesRouteAndReleasesShipper(t *testing.T) {
	uc, store, warehouses := transferFixture(t, `"pickupMethod":"DROP_OFF","dropOffWarehouseId":1`, "Hải Phòng")
	store.shipment.CurrentWarehouseID = &warehouses.locations[0].ID
	route, err := uc.PlanShipmentRoute(t.Context(), uc01Admin, 70)
	if err != nil || route.NextWarehouse == nil || route.NextWarehouse.WarehouseName != "Kho trung chuyển" || len(route.TransferLegs) != 2 {
		t.Fatalf("route=%+v err=%v", route, err)
	}
	status := AssignmentStatusRequest{Status: "OUT_FOR_DELIVERY", RequestKey: "start-delivery"}
	store.shipment.StatusID = 2
	if _, err := uc.UpdateAssignmentStatus(t.Context(), 45, 70, status); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatalf("last mile started before arrival: %v", err)
	}
	handover := dto.WarehouseTransferRequest{Note: "Kiện nguyên vẹn", RequestKey: "handover-1"}
	for _, unauthorized := range []int{46, 47} {
		if _, err := uc.HandoverAssignmentToWarehouse(t.Context(), unauthorized, 70, handover); !errors.Is(err, apperror.ErrForbidden) {
			t.Fatalf("unauthorized shipper %d: %v", unauthorized, err)
		}
	}
	result, err := uc.HandoverAssignmentToWarehouse(t.Context(), 45, 70, handover)
	if err != nil || result.PendingReceiveWarehouseID == nil || *result.PendingReceiveWarehouseID != 2 ||
		result.PendingReceiveWarehouse.WarehouseName != "Kho trung chuyển" || store.legs[0].Status != "IN_PROGRESS" ||
		*store.legs[0].ShipperID != 45 || len(store.events) != 1 {
		t.Fatalf("handover=%+v legs=%+v events=%+v err=%v", result, store.legs, store.events, err)
	}
	if event := store.events[0]; event.StatusID != 2 || *event.WarehouseID != 2 || *event.FromWarehouseID != 1 ||
		event.Note != "Shipper bàn giao đến kho Kho trung chuyển — chờ kho tiếp nhận — Kiện nguyên vẹn" {
		t.Fatalf("handover event: %+v", event)
	}
	warehouses.allowed = 2
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Admin, 70, dto.WarehouseTransferRequest{WarehouseID: 3, RequestKey: "wrong-target"}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatalf("receipt at a different warehouse: %v", err)
	}
	store.offers = []domain.ShipmentAssignmentOffer{{ShipmentID: 70, ShipperID: 46, Status: domain.OfferPending}}
	store.shipment.OfferedShipperID = &store.offers[0].ShipperID
	receive := dto.WarehouseTransferRequest{WarehouseID: 2, RequestKey: "receive-1"}
	result, err = uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, receive)
	if err != nil || *result.CurrentWarehouseID != 2 || result.PendingReceiveWarehouseID != nil ||
		*result.NextWarehouseID != 3 || result.AssignmentStatus != domain.AssignmentUnassigned || result.ShipperID != nil ||
		result.OfferedShipperID != nil || store.offers[0].Status != domain.OfferCancelled ||
		store.legs[0].Status != "COMPLETED" || store.legs[0].CompletedAt == nil || !reflect.DeepEqual(warehouses.checked, []int{2}) {
		t.Fatalf("receipt=%+v leg=%+v membership=%v err=%v", result, store.legs[0], warehouses.checked, err)
	}
	if event := store.events[1]; event.StatusID != 2 || *event.WarehouseID != 2 || *event.FromWarehouseID != 1 ||
		event.ScannedBy != uc01Staff.UserID || event.Note != "Đã tiếp nhận tại kho Kho trung chuyển" {
		t.Fatalf("receipt event: %+v", event)
	}
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, receive); err != nil || len(store.events) != 2 {
		t.Fatalf("receipt replay: %v, events=%d", err, len(store.events))
	}
	if _, err := uc.HandoverAssignmentToWarehouse(t.Context(), 45, 70, handover); err != nil || len(store.events) != 2 {
		t.Fatalf("handover replay after release: %v, events=%d", err, len(store.events))
	}
	handover.Note = "changed"
	if _, err := uc.HandoverAssignmentToWarehouse(t.Context(), 45, 70, handover); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("changed replay: %v", err)
	}
	warehouses.allowed = 3
	result, err = uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, dto.WarehouseTransferRequest{WarehouseID: 3, RequestKey: "receive-2"})
	if err != nil || result.NextWarehouseID != nil || len(result.TransferLegs) != 2 || store.legs[1].Status != "COMPLETED" {
		t.Fatalf("destination receipt=%+v err=%v", result, err)
	}
	tracking, err := uc.GetShipmentByTrackingCode(t.Context(), uc01Staff, "CP-42")
	if err != nil || *tracking.DestinationWarehouseID != 3 || tracking.TransferLegs[0].ToWarehouseName != "Kho trung chuyển" {
		t.Fatalf("tracking=%+v err=%v", tracking, err)
	}
	shipper := 45
	store.shipment.ShipperID = &shipper
	if result, err := uc.UpdateAssignmentStatus(t.Context(), shipper, 70, status); err != nil || result.CurrentStatus != "OUT_FOR_DELIVERY" {
		t.Fatalf("last-mile start=%+v err=%v", result, err)
	}
}

func TestTransferReceiveAutomaticallyPlansHomePickupAndLocalDelivery(t *testing.T) {
	for _, tc := range []struct {
		recipient string
		next      int
		legs      int
	}{{"Hải Phòng", 2, 2}, {"Hà Nội", 0, 0}} {
		t.Run(tc.recipient, func(t *testing.T) {
			uc, store, warehouses := transferFixture(t, `"pickupMethod":"HOME_PICKUP"`, tc.recipient)
			request := dto.WarehouseTransferRequest{WarehouseID: 1, RequestKey: "home-receive"}
			if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, request); !errors.Is(err, apperror.ErrWarehouseAccessDenied) {
				t.Fatalf("non-member was allowed to receive: %v", err)
			}
			warehouses.allowed = 1
			op, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, request)
			if err != nil || op.CurrentStatus != "IN_TRANSIT" || *op.CurrentWarehouseID != 1 || store.events[0].FromWarehouseID != nil ||
				len(store.legs) != tc.legs || (tc.next == 0 && op.NextWarehouseID != nil) ||
				(tc.next != 0 && (op.NextWarehouseID == nil || *op.NextWarehouseID != tc.next)) {
				t.Fatalf("first receipt=%+v err=%v legs=%+v", op, err, store.legs)
			}
		})
	}
}

func TestPlanShipmentRouteUsesOriginAsFirstHomePickupHandover(t *testing.T) {
	uc, store, _ := transferFixture(t, `"pickupMethod":"HOME_PICKUP"`, "Hà Nội")
	op, err := uc.PlanShipmentRoute(t.Context(), uc01Admin, 70)
	if err != nil || op.NextWarehouseID == nil || *op.NextWarehouseID != 1 || len(store.legs) != 0 {
		t.Fatalf("local pickup route=%+v err=%v legs=%+v", op, err, store.legs)
	}
}

func TestReceiveAtAlternateWarehouseReplansFromActualLocation(t *testing.T) {
	uc, store, warehouses := transferFixture(t, `"pickupMethod":"DROP_OFF","dropOffWarehouseId":1`, "Hải Phòng")
	store.shipment.CurrentWarehouseID = &warehouses.locations[0].ID
	if _, err := uc.PlanShipmentRoute(t.Context(), uc01Admin, 70); err != nil {
		t.Fatal(err)
	}
	req := dto.WarehouseTransferRequest{WarehouseID: 4, RequestKey: "alternate"}
	if _, err := uc.HandoverAssignmentToWarehouse(t.Context(), 45, 70, req); err != nil {
		t.Fatal(err)
	}
	warehouses.allowed = 4
	op, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, req)
	if err != nil || op.NextWarehouseID == nil || *op.NextWarehouseID != 3 || len(store.legs) != 2 ||
		*store.legs[0].FromWarehouseID != 1 || *store.legs[0].ToWarehouseID != 4 || store.legs[0].Status != "COMPLETED" ||
		*store.legs[1].FromWarehouseID != 4 || *store.legs[1].ToWarehouseID != 3 || store.legs[1].Status != "PLANNED" {
		t.Fatalf("alternate receipt=%+v err=%v legs=%+v", op, err, store.legs)
	}
}

func TestPendingTransferCannotBeBypassedByStatusScanOrDispatch(t *testing.T) {
	uc, store, warehouses := transferFixture(t, `"pickupMethod":"DROP_OFF","dropOffWarehouseId":1`, "Hải Phòng")
	store.shipment.SourceType = domain.ShipmentSourceCustomerParcel
	store.shipment.CurrentWarehouseID = &warehouses.locations[0].ID
	store.shipment.StatusID = 2
	if _, err := uc.PlanShipmentRoute(t.Context(), uc01Admin, 70); err != nil {
		t.Fatal(err)
	}
	if _, err := uc.ScanTrackingEvent(t.Context(), uc01Admin, 70, dto.ScanTrackingEventReq{
		StatusCode: "IN_TRANSIT", WarehouseID: &warehouses.locations[1].ID, RequestKey: "legacy-warehouse-scan",
	}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Errorf("legacy scan moved a routed parcel: %v", err)
	}
	if _, err := uc.HandoverAssignmentToWarehouse(t.Context(), 45, 70, dto.WarehouseTransferRequest{
		RequestKey: "handover",
	}); err != nil {
		t.Fatal(err)
	}
	if _, err := uc.UpdateAssignmentStatus(t.Context(), 45, 70, AssignmentStatusRequest{
		Status: "RETURNED", RequestKey: "return",
	}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Errorf("the prior shipper could change the status while receipt was pending: %v", err)
	}
	if _, err := uc.ManualAssignCustomerParcel(t.Context(), uc01Admin, "CP-42", dto.AssignCustomerParcelShipperReq{
		ShipperUserID: 46,
	}); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Errorf("dispatch replaced the shipper before receipt: %v", err)
	}
	if len(store.events) != 1 || store.shipment.CurrentWarehouseID == nil || *store.shipment.CurrentWarehouseID != 1 {
		t.Errorf("bypassed receipt modified warehouse state: %+v events=%+v", store.shipment, store.events)
	}
}

type transactionalReceiptWarehouses struct {
	*transferWarehouses
}

func (w transactionalReceiptWarehouses) HasStaff(ctx context.Context, warehouseID, userID int) (bool, error) {
	if ctx.Value(uc01TxKey{}) != true {
		return false, errors.New("target membership check must use the receipt transaction")
	}
	return w.transferWarehouses.HasStaff(ctx, warehouseID, userID)
}

func TestReceiveChecksTargetMembershipInsideTransactionIncludingReplay(t *testing.T) {
	uc, _, warehouses := transferFixture(t, `"pickupMethod":"HOME_PICKUP"`, "Hải Phòng")
	uc.warehouses = transactionalReceiptWarehouses{warehouses}
	warehouses.allowed = 1
	req := dto.WarehouseTransferRequest{WarehouseID: 1, RequestKey: "in-transaction"}
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, req); err != nil {
		t.Fatalf("receipt failed: %v", err)
	}
	warehouses.allowed = 0
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, req); !errors.Is(err, apperror.ErrWarehouseAccessDenied) {
		t.Fatalf("replay after membership removal: %v", err)
	}
}

func TestDuplicateReceiptWithAnotherKeyKeepsNewShipper(t *testing.T) {
	uc, store, warehouses := transferFixture(t, `"pickupMethod":"DROP_OFF","dropOffWarehouseId":1`, "Hải Phòng")
	store.shipment.SourceType = domain.ShipmentSourceCustomerParcel
	store.shipment.CurrentWarehouseID = &warehouses.locations[0].ID
	warehouses.allowed = 1
	req := dto.WarehouseTransferRequest{WarehouseID: 1, RequestKey: "first-intake"}
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, req); err != nil {
		t.Fatalf("initial receipt at the drop-off warehouse failed: %v", err)
	}
	if _, err := uc.ManualAssignCustomerParcel(t.Context(), uc01Admin, "CP-42", dto.AssignCustomerParcelShipperReq{ShipperUserID: 46}); err != nil {
		t.Fatalf("next leg assignment failed: %v", err)
	}
	req.RequestKey = "duplicate-intake"
	if _, err := uc.ReceiveShipmentAtWarehouse(t.Context(), uc01Staff, 70, req); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Errorf("repeat receipt with a new request key: %v", err)
	}
	if store.shipment.ShipperID == nil || *store.shipment.ShipperID != 46 || len(store.events) != 2 {
		t.Fatalf("duplicate receipt disturbed the next assignment: %+v events=%+v", store.shipment, store.events)
	}
}
