package postgres

import (
	"context"
	"errors"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (r *ShipmentRepository) CreateParcelDetail(ctx context.Context, d *domain.CustomerParcelDetail) error {
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO customer_parcel_details
		(shipment_id, sender_name, sender_phone, sender_address, recipient_name, recipient_phone, recipient_address,
		 weight_kg, length_cm, width_cm, height_cm, note, items_json)
		VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
		RETURNING created_at`,
		d.ShipmentID, d.SenderName, d.SenderPhone, d.SenderAddress, d.RecipientName, d.RecipientPhone, d.RecipientAddress,
		d.WeightKg, d.LengthCm, d.WidthCm, d.HeightCm, d.Note, d.ItemsJSON).Scan(&d.CreatedAt)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && (pgErr.Code == "22P05" || pgErr.Code == "22003") {
		return apperror.ErrInvalidRequest
	}
	return err
}

func (r *ShipmentRepository) GetSubmissionByKeyForUpdate(ctx context.Context, key string) (*domain.ShipmentIdempotencyRecord, error) {
	tx, ok := ctx.Value(txContextKey{}).(pgx.Tx)
	if !ok {
		return nil, errors.New("locking a submission key requires a transaction")
	}
	// Use a separate statement so the read sees the previous lock holder's commit.
	if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended('customer-parcel-submit:' || $1, 0))`, key); err != nil {
		return nil, err
	}
	return r.getIdempotencyRecord(ctx, "operation_type = $1 AND idempotency_key = $2", domain.OperationSubmit, key)
}

func (r *ShipmentRepository) GetIdempotencyRecord(ctx context.Context, operation, code, key string) (*domain.ShipmentIdempotencyRecord, error) {
	return r.getIdempotencyRecord(ctx, "operation_type = $1 AND tracking_code = $2 AND idempotency_key = $3", operation, code, key)
}

func (r *ShipmentRepository) getIdempotencyRecord(ctx context.Context, where string, args ...any) (*domain.ShipmentIdempotencyRecord, error) {
	var rec domain.ShipmentIdempotencyRecord
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `SELECT record_id, operation_type, tracking_code, idempotency_key,
		payload_hash, outcome, reason, created_at FROM shipment_idempotency_records WHERE `+where, args...).
		Scan(&rec.ID, &rec.OperationType, &rec.TrackingCode, &rec.IdempotencyKey, &rec.PayloadHash, &rec.Outcome, &rec.Reason, &rec.CreatedAt)
	if err != nil {
		return nil, repositoryRowError(err)
	}
	return &rec, nil
}

func (r *ShipmentRepository) CreateIdempotencyRecord(ctx context.Context, rec *domain.ShipmentIdempotencyRecord) error {
	err := GetQuerier(ctx, r.pool).QueryRow(ctx, `INSERT INTO shipment_idempotency_records
		(operation_type, tracking_code, idempotency_key, payload_hash, outcome, reason)
		VALUES ($1,$2,$3,$4,$5,$6) RETURNING record_id, created_at`,
		rec.OperationType, rec.TrackingCode, rec.IdempotencyKey, rec.PayloadHash, rec.Outcome, rec.Reason).
		Scan(&rec.ID, &rec.CreatedAt)
	return businessCodeError(err, "uq_shipment_idemp_op_track_key")
}
