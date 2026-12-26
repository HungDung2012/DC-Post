package usecase

import (
	"errors"
	"math"
	"testing"

	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

func TestListPaginationMaximumAndOverflow(t *testing.T) {
	for _, limit := range []int{101, 1000, math.MaxInt} {
		if _, err := listPage(1, limit); !errors.Is(err, apperror.ErrInvalidRequest) {
			t.Errorf("limit %d: got %v, want invalid request", limit, err)
		}
	}
	if page, err := listPage(2, 100); err != nil || page.Limit != 100 || page.Offset != 100 {
		t.Fatalf("maximum allowed page: %+v, %v", page, err)
	}
	if page, err := listPage(0, 0); err != nil || page.Limit != 20 || page.Offset != 0 {
		t.Fatalf("defaults: %+v, %v", page, err)
	}
	if _, err := listPage(math.MaxInt, 100); !errors.Is(err, apperror.ErrInvalidRequest) {
		t.Fatalf("offset overflow: %v", err)
	}
}
