package usecase

import (
	"math"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

const (
	RoleStaff = "STAFF"
	RoleAdmin = "ADMIN"
)

type Actor struct {
	UserID int
	Role   string
}

func validID(id int) bool {
	return id > 0 && id <= math.MaxInt32
}

func requireWarehouseRole(actor Actor) error {
	if !validID(actor.UserID) {
		return apperror.ErrUnauthorized
	}
	if actor.Role != RoleAdmin && actor.Role != RoleStaff {
		return apperror.ErrForbidden
	}
	return nil
}

func requireAdmin(actor Actor) error {
	if err := requireWarehouseRole(actor); err != nil {
		return err
	}
	if actor.Role != RoleAdmin {
		return apperror.ErrForbidden
	}
	return nil
}

func listPage(number, limit int) (domain.Page, error) {
	if number == 0 {
		number = 1
	}
	if limit == 0 {
		limit = 20
	}
	if number < 1 || limit < 1 || limit > 100 || number-1 > math.MaxInt/limit {
		return domain.Page{}, apperror.ErrInvalidRequest
	}
	return domain.Page{Limit: limit, Offset: (number - 1) * limit}, nil
}
