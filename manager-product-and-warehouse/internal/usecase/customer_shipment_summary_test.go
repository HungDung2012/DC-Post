package usecase

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type summaryStore struct {
	ShipmentStore
	customerID int64
	from       *time.Time
	before     *time.Time
	counts     map[string]int64
}

func (s *summaryStore) CountByExternalCustomerStatus(_ context.Context, customerID int64, from, before *time.Time) (map[string]int64, error) {
	s.customerID, s.from, s.before = customerID, from, before
	return s.counts, nil
}

func TestCustomerShipmentSummaryGroupsStatuses(t *testing.T) {
	store := &summaryStore{counts: map[string]int64{
		"CREATED": 2, "IN_TRANSIT": 3, "OUT_FOR_DELIVERY": 5,
		"DELIVERED": 7, "DELIVERY_FAILED": 11, "RETURNED": 13, "CANCELLED": 17,
	}}
	uc := NewShipmentUsecase(store, nil, nil, nil, nil)
	const customerID = int64(9_000_000_000)
	got, err := uc.GetCustomerShipmentSummary(t.Context(), customerID, "2026-12-04T07:00:00+07:00", "2026-12-05T00:00:00Z")
	if err != nil || got.CustomerID != customerID || got.Total != 58 || got.Created != 2 || got.InTransit != 8 ||
		got.Delivered != 7 || got.Failed != 24 || got.Cancelled != 17 || !reflect.DeepEqual(got.CountsByStatus, store.counts) {
		t.Fatalf("summary: %+v, %v", got, err)
	}
	from := time.Date(2026, 12, 4, 0, 0, 0, 0, time.UTC)
	before := from.Add(24 * time.Hour)
	if store.customerID != customerID || store.from == nil || !store.from.Equal(from) || store.before == nil || !store.before.Equal(before) ||
		got.From == nil || !got.From.Equal(from) || got.Before == nil || !got.Before.Equal(before) {
		t.Fatalf("customer or time range was lost: store=%+v, response=%+v", store, got)
	}
}

func TestCustomerShipmentSummaryRejectsInvalidInput(t *testing.T) {
	uc := NewShipmentUsecase(nil, nil, nil, nil, nil)
	const date = "2026-12-04T00:00:00Z"
	for _, test := range []struct {
		id           int64
		from, before string
	}{
		{0, "", ""}, {-1, "", ""}, {1, "2026-12-04", ""}, {1, "", "tomorrow"},
		{1, date, date}, {1, "2026-12-05T00:00:00Z", date},
	} {
		if _, err := uc.GetCustomerShipmentSummary(t.Context(), test.id, test.from, test.before); !errors.Is(err, apperror.ErrInvalidRequest) {
			t.Errorf("input %+v: %v", test, err)
		}
	}
}

func TestCustomerShipmentSummaryWithoutDatesOrShipments(t *testing.T) {
	store := &summaryStore{counts: map[string]int64{}}
	uc := NewShipmentUsecase(store, nil, nil, nil, nil)
	got, err := uc.GetCustomerShipmentSummary(t.Context(), 4, "", "")
	if err != nil || got.Total != 0 || got.CountsByStatus == nil || len(got.CountsByStatus) != 0 ||
		got.From != nil || got.Before != nil || store.from != nil || store.before != nil {
		t.Fatalf("unbounded empty summary: %+v, %v", got, err)
	}
}
