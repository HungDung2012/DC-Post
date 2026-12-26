package usecase

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

type staffReferenceWarehouses struct {
	WarehouseIdentityStore
	count int64
	err   error
}

func (w staffReferenceWarehouses) CountStaffWarehouses(_ context.Context, userID int) (int64, error) {
	if userID != 42 {
		return 0, errors.New("unexpected staff ID")
	}
	return w.count, w.err
}

func TestShipperReferencesIncludeWarehouseAssignments(t *testing.T) {
	lookupErr := errors.New("warehouse count failed")
	for _, tc := range []struct {
		name  string
		count int64
		err   error
	}{
		{name: "unassigned"},
		{name: "assigned", count: 2},
		{name: "lookup error", err: lookupErr},
	} {
		t.Run(tc.name, func(t *testing.T) {
			uc := NewShipmentUsecase(&assignmentListStore{}, staffReferenceWarehouses{count: tc.count, err: tc.err}, nil)
			refs, err := uc.GetShipperReferences(t.Context(), 42)
			if !errors.Is(err, tc.err) {
				t.Fatalf("reference error = %v, want %v", err, tc.err)
			}
			if tc.err != nil {
				return
			}
			payload, err := json.Marshal(refs)
			if err != nil {
				t.Fatal(err)
			}
			var body map[string]json.RawMessage
			if err := json.Unmarshal(payload, &body); err != nil {
				t.Fatal(err)
			}
			var count int64
			if err := json.Unmarshal(body["warehouse_assignments"], &count); err != nil || count != tc.count {
				t.Fatalf("warehouse assignments in %s, want %d", payload, tc.count)
			}
		})
	}
}
