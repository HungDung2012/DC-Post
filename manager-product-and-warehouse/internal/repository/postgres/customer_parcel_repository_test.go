package postgres

import (
	"context"
	"errors"
	"testing"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

type parcelDetailErrorRow struct{ err error }

func (r parcelDetailErrorRow) Scan(...any) error { return r.err }

type customerParcelTx struct {
	fakeTx
	rowError error
	args     []any
}

func (tx *customerParcelTx) QueryRow(context.Context, string, ...any) pgx.Row {
	return parcelDetailErrorRow{err: tx.rowError}
}

func (tx *customerParcelTx) Query(_ context.Context, _ string, args ...any) (pgx.Rows, error) {
	tx.args = args
	return emptyInventoryRows{}, nil
}

func TestCreateParcelDetailMapsUnrepresentableInput(t *testing.T) {
	for _, code := range []string{"22P05", "22003", "23505"} {
		t.Run(code, func(t *testing.T) {
			pgErr := &pgconn.PgError{Code: code}
			tx := &customerParcelTx{rowError: pgErr}
			ctx := context.WithValue(t.Context(), txContextKey{}, tx)
			err := NewShipmentRepository(nil).CreateParcelDetail(ctx, &domain.CustomerParcelDetail{})
			want := error(apperror.ErrInvalidRequest)
			if code == "23505" {
				want = pgErr
			}
			if !errors.Is(err, want) {
				t.Fatalf("got %v, wanted %v", err, want)
			}
		})
	}
}

func TestCountByExternalCustomerStatusRespectsSubMicrosecondBounds(t *testing.T) {
	tx := &customerParcelTx{}
	ctx := context.WithValue(t.Context(), txContextKey{}, tx)
	ts := time.Date(2026, 12, 4, 12, 0, 0, 0, time.UTC)
	from := ts.Add(time.Nanosecond)
	before := ts.Add(time.Second + 999*time.Nanosecond)
	const customerID int64 = 9_000_000_000
	_, err := NewShipmentRepository(nil).CountByExternalCustomerStatus(ctx, customerID, &from, &before)
	if err != nil || len(tx.args) != 3 || tx.args[0] != customerID {
		t.Fatalf("query failed or missing args: %v, %v", err, tx.args)
	}
	if got := tx.args[1].(*time.Time); !got.Equal(ts.Add(time.Microsecond)) {
		t.Errorf("from bound %s must exclude the previous microsecond", got.Format(time.RFC3339Nano))
	}
	if got := tx.args[2].(*time.Time); !got.Equal(ts.Add(time.Second + time.Microsecond)) {
		t.Errorf("before bound %s must include the previous microsecond", got.Format(time.RFC3339Nano))
	}
}
