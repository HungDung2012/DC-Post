package usecase

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type uc01Shipments struct {
	domain.ShipmentRepository
	shipment domain.Shipment
	events   []domain.ShipmentTrackingEvent
}

type publicTrackingStore struct {
	ShipmentStore
	tracking map[string]domain.PublicShipmentTracking
}

func (r publicTrackingStore) GetPublicTracking(_ context.Context, code string) (domain.PublicShipmentTracking, error) {
	tracking, ok := r.tracking[code]
	if !ok {
		return domain.PublicShipmentTracking{}, apperror.ErrResourceNotFound
	}
	return tracking, nil
}

func TestGetPublicTracking(t *testing.T) {
	deliveredAt := time.Date(2026, 12, 4, 9, 0, 0, 0, time.UTC)
	createdAt := deliveredAt.Add(-time.Hour)
	for _, code := range []string{"ORDER-123", "CUSTOMER-PARCEL-123"} {
		t.Run(code, func(t *testing.T) {
			store := publicTrackingStore{tracking: map[string]domain.PublicShipmentTracking{
				code: {
					TrackingCode: code, CurrentStatus: "DELIVERED", CurrentStatusName: "Delivered",
					UpdatedAt: deliveredAt, DeliveredAt: &deliveredAt,
					CurrentWarehouse: &domain.PublicWarehouseLocation{Name: "Central Office", Address: "10 Central Street"},
					Events: []domain.PublicTrackingEvent{
						{StatusCode: "DELIVERED", StatusName: "Delivered", OccurredAt: deliveredAt},
						{StatusCode: "CREATED", StatusName: "Created", OccurredAt: createdAt,
							Warehouse: &domain.PublicWarehouseLocation{Name: "Dispatch Office", Address: "20 Dispatch Road"}},
					},
				},
			}}
			uc := NewShipmentUsecase(store, nil, nil)
			got, err := uc.GetPublicTracking(t.Context(), " "+code+" ")
			want := dto.PublicShipmentTrackingResponse{
				TrackingCode: code, CurrentStatus: "DELIVERED", CurrentStatusName: "Delivered",
				UpdatedAt: deliveredAt, DeliveredAt: &deliveredAt,
				CurrentWarehouse: &dto.PublicWarehouseLocation{WarehouseName: "Central Office", Address: "10 Central Street"},
				Events: []dto.PublicTrackingEventResponse{
					{StatusCode: "DELIVERED", StatusName: "Delivered", OccurredAt: deliveredAt},
					{StatusCode: "CREATED", StatusName: "Created", Area: "Dispatch Office, 20 Dispatch Road", OccurredAt: createdAt},
				},
			}
			if err != nil || !reflect.DeepEqual(got, want) {
				t.Fatalf("got %+v, %v, want %+v", got, err, want)
			}
		})
	}
}

func TestGetPublicTrackingRejectsBlankAndUnknownCodes(t *testing.T) {
	uc := NewShipmentUsecase(publicTrackingStore{}, nil, nil)
	if _, err := uc.GetPublicTracking(t.Context(), " \t"); !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("blank tracking code: %v", err)
	}
	if _, err := uc.GetPublicTracking(t.Context(), "unknown"); !errors.Is(err, apperror.ErrResourceNotFound) {
		t.Fatalf("unknown tracking code: %v", err)
	}
}

func TestStaffCanReadTrackingWithoutWarehouseMembership(t *testing.T) {
	otherWarehouse := 3
	for _, tc := range []struct {
		name        string
		warehouseID *int
	}{
		{"no current warehouse", nil},
		{"different warehouse", &otherWarehouse},
	} {
		t.Run(tc.name, func(t *testing.T) {
			_, _, stock, _, tx := setupUC01()
			store := &parcelStore{uc01Shipments: uc01Shipments{
				shipment: domain.Shipment{ID: 70, TrackingCode: "CP-42", StatusID: 2, CurrentWarehouseID: tc.warehouseID},
				events:   []domain.ShipmentTrackingEvent{{ID: 42, StatusID: 1}},
			}}
			uc := NewShipmentUsecase(store, stock, tx)
			got, err := uc.GetShipmentByTrackingCode(t.Context(), uc01Staff, "CP-42")
			if err != nil || got.TrackingCode != "CP-42" || got.CurrentStatus != "IN_TRANSIT" ||
				len(got.Events) != 1 || got.Events[0].EventID != 42 || got.Events[0].StatusCode != "CREATED" {
				t.Fatalf("staff tracking: %+v, %v", got, err)
			}
		})
	}
}

var uc01ShipmentCodes = []string{"", "CREATED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "RETURNED", "DELIVERY_FAILED", "CANCELLED"}

func (r *uc01Shipments) Create(_ context.Context, s *domain.Shipment) error {
	s.ID = 70
	r.shipment = *s
	return nil
}
func (r *uc01Shipments) getFixtureShipment(context.Context, int) (*domain.Shipment, error) {
	if r.shipment.ID == 0 {
		return nil, apperror.ErrResourceNotFound
	}
	s := r.shipment
	return &s, nil
}
func (r *uc01Shipments) GetByIDForUpdate(ctx context.Context, id int) (*domain.Shipment, error) {
	if ctx.Value(uc01TxKey{}) != true {
		panic("shipment lock outside transaction")
	}
	return r.getFixtureShipment(ctx, id)
}
func (r *uc01Shipments) Update(_ context.Context, s *domain.Shipment) error {
	r.shipment = *s
	return nil
}
func (r *uc01Shipments) GetStatusByID(_ context.Context, id int) (*domain.ShipmentStatus, error) {
	return &domain.ShipmentStatus{ID: id, Code: uc01ShipmentCodes[id]}, nil
}
func (r *uc01Shipments) GetStatusByCode(ctx context.Context, code string) (*domain.ShipmentStatus, error) {
	for id, c := range uc01ShipmentCodes {
		if c == code {
			return r.GetStatusByID(ctx, id)
		}
	}
	return nil, apperror.ErrResourceNotFound
}
func (r *uc01Shipments) CreateTrackingEvent(_ context.Context, e *domain.ShipmentTrackingEvent) error {
	e.ID = len(r.events) + 1
	if e.ScannedAt.IsZero() {
		e.ScannedAt = time.Now()
	}
	r.events = append(r.events, *e)
	return nil
}
func (r *uc01Shipments) GetByID(ctx context.Context, id int) (*domain.Shipment, error) {
	return r.getFixtureShipment(ctx, id)
}

type destinationStaffStock struct {
	*uc01Stock
	warehouseIDs []int
}

func (r *destinationStaffStock) HasStaff(_ context.Context, warehouseID, _ int) (bool, error) {
	r.warehouseIDs = append(r.warehouseIDs, warehouseID)
	return warehouseID == 5, nil
}

func (r *uc01Shipments) ListTrackingEvents(context.Context, int) ([]domain.ShipmentTrackingEvent, error) {
	return r.events, nil
}
