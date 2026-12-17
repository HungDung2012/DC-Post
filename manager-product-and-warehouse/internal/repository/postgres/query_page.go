package postgres

import (
	"context"
	"errors"
	"fmt"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"github.com/jackc/pgx/v5"
)

func repositoryRowError(err error) error {
	if errors.Is(err, pgx.ErrNoRows) {
		return apperror.ErrResourceNotFound
	}
	return err
}

// queryPage reads the total and page from one snapshot. The left join preserves
// the total when the offset is beyond the last matching row.
func queryPage[T any](ctx context.Context, db DBTX, columns, matching, order string, page domain.Page, scan pgx.RowToFunc[T], args ...any) ([]T, int, error) {
	query := "WITH matched AS NOT MATERIALIZED (SELECT " + columns + matching + ")," +
		" paged AS (SELECT * FROM matched ORDER BY " + order +
		fmt.Sprintf(" LIMIT $%d OFFSET $%d)", len(args)+1, len(args)+2) +
		" SELECT totals.total, paged.* FROM (SELECT count(*) AS total FROM matched) totals" +
		" LEFT JOIN paged ON true ORDER BY " + order
	rows, err := db.Query(ctx, query, append(args, page.Limit, page.Offset)...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var total int
	items := make([]T, 0)
	for rows.Next() {
		// Each projection starts with a non-null ID. A null ID marks an empty page.
		raw := rows.RawValues()
		if raw[1] == nil {
			dest := make([]any, len(raw))
			dest[0] = &total
			if err := rows.Scan(dest...); err != nil {
				return nil, 0, err
			}
			continue
		}
		item, err := scan(pageRow{Rows: rows, total: &total})
		if err != nil {
			return nil, 0, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	return items, total, nil
}

// pageRow consumes the total column before the normal entity projection.
type pageRow struct {
	pgx.Rows
	total *int
}

func (r pageRow) Scan(dest ...any) error {
	return r.Rows.Scan(append([]any{r.total}, dest...)...)
}
