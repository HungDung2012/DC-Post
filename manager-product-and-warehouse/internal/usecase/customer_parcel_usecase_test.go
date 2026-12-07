package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type parcelStore struct {
	uc01Shipments
	detail  *domain.CustomerParcelDetail
	records map[[3]string]domain.ShipmentIdempotencyRecord
	locked  bool
}

func (s *parcelStore) Create(ctx context.Context, shipment *domain.Shipment) error {
	if s.shipment.TrackingCode == shipment.TrackingCode {
		return apperror.ErrDuplicateCode
	}
	shipment.CreatedAt = time.Date(2026, 12, 4, 0, 0, 0, 0, time.UTC)
	shipment.UpdatedAt = shipment.CreatedAt
	return s.uc01Shipments.Create(ctx, shipment)
}

func (s *parcelStore) GetByTrackingCode(ctx context.Context, code string) (*domain.Shipment, error) {
	if s.shipment.TrackingCode != code {
		return nil, apperror.ErrResourceNotFound
	}
	return s.GetByID(ctx, s.shipment.ID)
}

func (s *parcelStore) GetByTrackingCodeForUpdate(ctx context.Context, code string) (*domain.Shipment, error) {
	if ctx.Value(uc01TxKey{}) != true {
		panic("shipment lock outside transaction")
	}
	s.locked = true
	return s.GetByTrackingCode(ctx, code)
}

func (s *parcelStore) CreateParcelDetail(_ context.Context, detail *domain.CustomerParcelDetail) error {
	s.detail = detail
	return nil
}

func (s *parcelStore) GetIdempotencyRecord(_ context.Context, operation, code, key string) (*domain.ShipmentIdempotencyRecord, error) {
	record, ok := s.records[[3]string{operation, code, key}]
	if !ok {
		return nil, apperror.ErrResourceNotFound
	}
	return &record, nil
}

func (s *parcelStore) CreateIdempotencyRecord(_ context.Context, record *domain.ShipmentIdempotencyRecord) error {
	if s.records == nil {
		s.records = make(map[[3]string]domain.ShipmentIdempotencyRecord)
	}
	s.records[[3]string{record.OperationType, record.TrackingCode, record.IdempotencyKey}] = *record
	return nil
}

func parcelRequest() dto.CustomerParcelSubmitReq {
	return dto.CustomerParcelSubmitReq{
		TrackingCode: "CP-42", ExternalCustomerID: 123, PickupMethod: "HOME_PICKUP",
		SenderName: "Sender", SenderPhone: "0123", SenderAddress: "First street",
		RecipientName: "Recipient", RecipientPhone: "0456", RecipientAddress: "Second street",
		WeightKg: 1.25,
	}
}

func TestCounterParcelWithoutCustomerIdentity(t *testing.T) {
	for _, identity := range []string{"", `,"external_customer_id":null`, `,"external_customer_id":0`} {
		_, _, _, _, tx := setupUC01()
		store := &parcelStore{}
		uc := NewShipmentUsecase(store, nil, nil, nil, tx)
		req := parcelRequest()
		req.ExternalCustomerID = 0
		if err := json.Unmarshal([]byte(`{"creation_channel":"COUNTER"`+identity+`}`), &req); err != nil {
			t.Fatal(err)
		}
		result, err := uc.SubmitCustomerParcel(t.Context(), "counter-1", req)
		if err != nil || result.Status != "CONFIRMED" || store.shipment.ExternalCustomerID != nil {
			t.Fatalf("counter identity=%s result=%+v err=%v shipment=%+v", identity, result, err, store.shipment)
		}
		if _, err := uc.GetShipmentByTrackingCode(t.Context(), Actor{Role: RoleCustomer, UserID: 123}, req.TrackingCode); !errors.Is(err, apperror.ErrResourceNotFound) {
			t.Fatalf("customer must not own anonymous counter parcel: %v", err)
		}
		if replay, err := uc.SubmitCustomerParcel(t.Context(), "counter-1", req); err != nil || replay != result || len(store.events) != 1 {
			t.Fatalf("counter replay: %+v %v", replay, err)
		}
	}
}

func TestParcelCreationChannelIdentityValidation(t *testing.T) {
	for _, test := range []struct {
		channel    string
		customerID int64
	}{
		{"", 0}, {"ONLINE", 0}, {"ONLINE", -1}, {"COUNTER", -1}, {"INVALID", 123}, {"online", 123},
	} {
		_, _, _, _, tx := setupUC01()
		store := &parcelStore{}
		uc := NewShipmentUsecase(store, nil, nil, nil, tx)
		req := parcelRequest()
		req.CreationChannel, req.ExternalCustomerID = test.channel, test.customerID
		if _, err := uc.SubmitCustomerParcel(t.Context(), "invalid-1", req); !errors.Is(err, apperror.ErrInvalidRequest) || store.shipment.ID != 0 || len(store.records) != 0 {
			t.Errorf("channel=%s customer=%d accepted: %v", test.channel, test.customerID, err)
		}
	}
}

func TestDefaultOnlineChannelPreservesLegacyIdempotencyHash(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{}
	uc := NewShipmentUsecase(store, nil, nil, nil, tx)
	req := parcelRequest()
	req.Items = []json.RawMessage{}
	first, err := uc.SubmitCustomerParcel(t.Context(), "online-1", req)
	if err != nil {
		t.Fatal(err)
	}
	legacyHash, err := parcelPayloadHash(req)
	if err != nil {
		t.Fatal(err)
	}
	if record := store.records[[3]string{"SUBMIT", req.TrackingCode, "online-1"}]; record.PayloadHash != legacyHash {
		t.Fatal("default channel changed legacy hash")
	}
	req.CreationChannel = "ONLINE"
	if replay, err := uc.SubmitCustomerParcel(t.Context(), "online-1", req); err != nil || replay != first || len(store.events) != 1 {
		t.Fatalf("explicit ONLINE replay: %+v %v", replay, err)
	}
	req.CreationChannel = "COUNTER"
	if _, err := uc.SubmitCustomerParcel(t.Context(), "online-1", req); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("channel mutation must conflict: %v", err)
	}
}

func TestCustomerParcelSubmitAndLookup(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{}
	uc := NewShipmentUsecase(store, nil, nil, nil, tx)
	ctx := t.Context()
	req := parcelRequest()
	missing, err := uc.LookupCustomerParcel(ctx, req.TrackingCode)
	if err != nil || missing.Status != "NOT_FOUND" {
		t.Fatalf("missing lookup: %+v, %v", missing, err)
	}

	for range 2 {
		got, err := uc.SubmitCustomerParcel(ctx, "submit-1", req)
		if err != nil || got.Status != "CONFIRMED" {
			t.Fatalf("submit: %+v, %v", got, err)
		}
	}
	if store.shipment.OrderID != nil || store.shipment.SourceType != "CUSTOMER_PARCEL" ||
		store.shipment.ExternalCustomerID == nil || *store.shipment.ExternalCustomerID != 123 ||
		store.shipment.CurrentWarehouseID != nil || store.detail == nil || store.detail.ShipmentID != 70 ||
		store.detail.RecipientPhone != "0456" || len(store.events) != 1 || store.events[0].StatusID != 1 ||
		store.events[0].ScannedBy != 0 || len(store.records) != 1 {
		t.Fatalf("wrong persisted parcel: shipment=%+v detail=%+v events=%+v", store.shipment, store.detail, store.events)
	}
	found, err := uc.LookupCustomerParcel(ctx, req.TrackingCode)
	if err != nil || found.Status != "FOUND" || found.ShipmentID != 70 || found.CurrentStatus != "CREATED" ||
		found.UpdatedAt == nil || !found.UpdatedAt.Equal(store.shipment.UpdatedAt) {
		t.Fatalf("found lookup: %+v, %v", found, err)
	}
	if _, err := uc.SubmitCustomerParcel(ctx, "submit-2", req); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("duplicate tracking code: %v", err)
	}
	req.WeightKg = 2
	if _, err := uc.SubmitCustomerParcel(ctx, "submit-1", req); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("different payload: %v", err)
	}
}

func TestCustomerParcelDropOffRequiresEligibleWarehouse(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{}
	req := parcelRequest()
	req.PickupMethod = "DROP_OFF"
	id := 3
	warehouses := &warehouseMemory{warehouses: map[int]domain.Warehouse{3: {ID: 3}}}
	uc := NewShipmentUsecase(store, nil, nil, parcelWarehouseStore{warehouse: warehouses}, tx)
	if _, err := uc.SubmitCustomerParcel(t.Context(), "drop-off", req); !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("missing warehouse ID: %v", err)
	}
	req.DropOffWarehouseID = &id
	if _, err := uc.SubmitCustomerParcel(t.Context(), "drop-off", req); !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("ineligible warehouse: %v", err)
	}
	warehouses.warehouses[id] = domain.Warehouse{ID: id, IsDropOff: true}
	result, err := uc.SubmitCustomerParcel(t.Context(), "drop-off", req)
	if err != nil || result.Status != "CONFIRMED" || store.shipment.CurrentWarehouseID == nil ||
		*store.shipment.CurrentWarehouseID != id || store.shipment.DropOffWarehouseID == nil || *store.shipment.DropOffWarehouseID != id {
		t.Fatalf("drop-off result: %+v, %v, shipment=%+v", result, err, store.shipment)
	}
}

type parcelWarehouseStore struct {
	OrderWarehouseStore
	warehouse *warehouseMemory
}

func (s parcelWarehouseStore) GetWarehouseByID(ctx context.Context, id int) (*domain.Warehouse, error) {
	return s.warehouse.GetWarehouseByID(ctx, id)
}

func TestCustomerParcelCancellationPersistsOutcome(t *testing.T) {
	for _, test := range []struct {
		current int
		want    string
	}{
		{1, "CONFIRMED"}, {2, "REJECTED"}, {3, "REJECTED"}, {4, "REJECTED"}, {5, "REJECTED"}, {6, "REJECTED"}, {7, "REJECTED"},
	} {
		t.Run(uc01ShipmentCodes[test.current], func(t *testing.T) {
			_, _, _, _, tx := setupUC01()
			store := &parcelStore{}
			store.shipment = domain.Shipment{ID: 70, TrackingCode: "CP-42", SourceType: "CUSTOMER_PARCEL", StatusID: test.current}
			uc := NewShipmentUsecase(store, nil, nil, nil, tx)
			ctx := t.Context()
			before, err := uc.LookupCancellation(ctx, "CP-42", "cancel-1")
			if err != nil || before.Status != "NOT_FOUND" {
				t.Fatalf("lookup before cancellation: %+v, %v", before, err)
			}
			for range 2 {
				got, err := uc.CancelCustomerParcel(ctx, "CP-42", "cancel-1", dto.CustomerParcelCancelReq{Reason: "Customer request"})
				if err != nil || got.Status != test.want {
					t.Fatalf("cancellation: %+v, %v, want %s", got, err, test.want)
				}
			}
			if !store.locked || len(store.records) != 1 {
				t.Fatal("cancellation must lock the shipment and store one idempotency outcome")
			}
			if test.want == "CONFIRMED" {
				if store.shipment.StatusID != 7 || len(store.events) != 1 || store.events[0].StatusID != 7 || store.events[0].ScannedBy != 0 {
					t.Fatalf("cancelled status or event missing: %+v, %+v", store.shipment, store.events)
				}
			} else if store.shipment.StatusID != test.current || len(store.events) != 0 {
				t.Fatal("rejected cancellation changed shipment or events")
			}
			got, err := uc.LookupCancellation(ctx, "CP-42", "cancel-1")
			if err != nil || got.Status != test.want {
				t.Fatalf("stored outcome: %+v, %v", got, err)
			}
		})
	}
}

func TestScanCustomerParcelWithoutOrderRepositories(t *testing.T) {
	for _, code := range []string{"IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_FAILED", "RETURNED"} {
		t.Run(code, func(t *testing.T) {
			_, _, stock, _, tx := setupUC01()
			store := &uc01Shipments{shipment: domain.Shipment{ID: 70, SourceType: "CUSTOMER_PARCEL", StatusID: 1}}
			uc := NewShipmentUsecase(store, nil, nil, stock, tx)
			id := 3
			req := dto.ScanTrackingEventReq{StatusCode: code, WarehouseID: &id}
			if _, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req); !errors.Is(err, apperror.ErrWarehouseAccessDenied) {
				t.Fatalf("unassigned staff: %v", err)
			}
			stock.assigned = true
			got, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req)
			if err != nil || got.StatusCode != code || len(store.events) != 1 || len(stock.transactions) != 0 ||
				(code == "DELIVERED") != (store.shipment.DeliveredAt != nil) {
				t.Fatalf("scan: %+v, %v, shipment=%+v", got, err, store.shipment)
			}
			store.shipment.StatusID = 7
			if _, err := uc.ScanTrackingEvent(t.Context(), uc01Staff, 70, req); !errors.Is(err, apperror.ErrInvalidStatusTransition) || len(store.events) != 1 {
				t.Fatalf("cancelled parcel scan: %v", err)
			}
		})
	}
}

func TestScanOrderDeliveryFailedDefersRestockUntilReturn(t *testing.T) {
	orders, payments, stock, shipments, tx := setupUC01()
	uc := NewShipmentUsecase(shipments, orders, payments, stock, tx)
	ctx := t.Context()
	if _, err := uc.CreateShipment(ctx, uc01Admin, dto.CreateShipmentReq{OrderID: 42}); err != nil {
		t.Fatal(err)
	}
	id := 5
	scan := dto.ScanTrackingEventReq{StatusCode: "DELIVERY_FAILED", WarehouseID: &id}
	if _, err := uc.ScanTrackingEvent(ctx, uc01Admin, 70, scan); err != nil || len(stock.transactions) != 2 || orders.order.StatusID != 4 || payments.payment.PaymentStatus != "PENDING" {
		t.Fatalf("failed delivery should preserve stock, order status and payment: %v", err)
	}
	scan.StatusCode = "RETURNED"
	if _, err := uc.ScanTrackingEvent(ctx, uc01Admin, 70, scan); err != nil || len(stock.transactions) != 4 || orders.order.StatusID != 7 {
		t.Fatalf("return must restore stock: %v", err)
	}
}

func (s *parcelStore) GetSubmissionByKeyForUpdate(ctx context.Context, key string) (*domain.ShipmentIdempotencyRecord, error) {
	if ctx.Value(uc01TxKey{}) != true {
		panic("submission key lock outside transaction")
	}
	for _, record := range s.records {
		if record.OperationType == "SUBMIT" && record.IdempotencyKey == key {
			return &record, nil
		}
	}
	return nil, apperror.ErrResourceNotFound
}

func TestCustomerParcelRejectsReusingSubmitKeyForAnotherTrackingCode(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &parcelStore{}
	uc := NewShipmentUsecase(store, nil, nil, nil, tx)
	req := parcelRequest()
	if _, err := uc.SubmitCustomerParcel(t.Context(), "submit-1", req); err != nil {
		t.Fatal(err)
	}
	req.TrackingCode = "CP-43"
	if _, err := uc.SubmitCustomerParcel(t.Context(), "submit-1", req); !errors.Is(err, apperror.ErrDuplicateCode) {
		t.Fatalf("key reuse with a different tracking code: %v", err)
	}
	if store.shipment.TrackingCode != "CP-42" || len(store.events) != 1 {
		t.Fatal("key reuse created a second parcel")
	}
}

func TestGetInternalTrackingUsesTheTrackingProjection(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	store := &assignmentStore{parcelStore: parcelStore{uc01Shipments: uc01Shipments{shipment: domain.Shipment{ID: 1, TrackingCode: "CP-42", SourceType: domain.ShipmentSourceCustomerParcel, StatusID: 1}}}}
	uc := NewShipmentUsecase(store, nil, nil, nil, tx)
	got, err := uc.GetInternalTracking(t.Context(), "CP-42")
	if err != nil || got.TrackingCode != "CP-42" || got.CurrentStatus != "CREATED" {
		t.Fatalf("internal tracking: %+v, %v", got, err)
	}
}

func TestCustomerParcelRejectsUnaddressablePathValues(t *testing.T) {
	_, _, _, _, tx := setupUC01()
	uc := NewShipmentUsecase(&parcelStore{}, nil, nil, nil, tx)
	for _, value := range []string{".", "..", "part/part", "part\\part"} {
		t.Run(value, func(t *testing.T) {
			req := parcelRequest()
			req.TrackingCode = value
			if _, err := uc.SubmitCustomerParcel(t.Context(), "valid-key", req); !errors.Is(err, apperror.ErrInvalidRequest) {
				t.Errorf("submit unaddressable tracking code: %v", err)
			}
			if _, err := uc.CancelCustomerParcel(t.Context(), "CP-42", value, dto.CustomerParcelCancelReq{}); !errors.Is(err, apperror.ErrInvalidRequest) {
				t.Errorf("cancel with unaddressable key: %v", err)
			}
		})
	}
}

func TestCustomerParcelRejectsNamesExceedingStoredSize(t *testing.T) {
	req := parcelRequest()
	for _, request := range []dto.CustomerParcelSubmitReq{
		func() dto.CustomerParcelSubmitReq {
			copy := req
			copy.SenderName += strings.Repeat(" ", 255)
			return copy
		}(),
		func() dto.CustomerParcelSubmitReq {
			copy := req
			copy.RecipientName += strings.Repeat(" ", 255)
			return copy
		}(),
	} {
		store := &parcelStore{}
		_, _, _, _, tx := setupUC01()
		uc := NewShipmentUsecase(store, nil, nil, nil, tx)
		if _, err := uc.SubmitCustomerParcel(t.Context(), "submit-1", request); !errors.Is(err, apperror.ErrInvalidRequest) || store.shipment.ID != 0 {
			t.Errorf("oversized name was accepted: %v", err)
		}
	}
}

func TestScanCancelledHomePickupWithoutWarehouse(t *testing.T) {
	_, _, stock, _, tx := setupUC01()
	store := &uc01Shipments{shipment: domain.Shipment{ID: 70, SourceType: "CUSTOMER_PARCEL", StatusID: 7}}
	uc := NewShipmentUsecase(store, nil, nil, stock, tx)
	request := dto.ScanTrackingEventReq{StatusCode: "IN_TRANSIT"}
	if _, err := uc.ScanTrackingEvent(t.Context(), uc01Admin, 70, request); !errors.Is(err, apperror.ErrInvalidStatusTransition) {
		t.Fatalf("cancelled shipment with no warehouse: %v", err)
	}
}
