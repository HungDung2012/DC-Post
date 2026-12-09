package postgres

import (
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"errors"
	"github.com/jackc/pgx/v5/pgconn"
)

func businessCodeError(err error, constraint string) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == "23505" && pgErr.ConstraintName == constraint {
		return apperror.ErrDuplicateCode
	}
	return err
}
