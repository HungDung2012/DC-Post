package usecase

import (
	"context"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
	"errors"
)

func (uc *ShipmentUsecase) GetCustomerShipmentSummary(ctx context.Context, customerID int64, fromStr, beforeStr string) (dto.CustomerDashboardSummaryResp, error) {
	if customerID <= 0 {
		return dto.CustomerDashboardSummaryResp{}, apperror.ErrInvalidRequest
	}
	from, err := parseSummaryBound(fromStr)
	if err != nil {
		return dto.CustomerDashboardSummaryResp{}, err
	}
	before, err := parseSummaryBound(beforeStr)
	if err != nil {
		return dto.CustomerDashboardSummaryResp{}, err
	}
	if from != nil && before != nil && !from.Before(*before) {
		return dto.CustomerDashboardSummaryResp{}, apperror.ErrInvalidRequest
	}

	counts := map[string]int64{}
	if uc.customer == nil {
		return dto.CustomerDashboardSummaryResp{}, owner.ErrUnavailable
	}
	for page := 0; ; page++ {
		canonical, lookupErr := uc.customer.List(ctx, page, 100, "", &customerID)
		if lookupErr != nil {
			return dto.CustomerDashboardSummaryResp{}, lookupErr
		}
		for _, p := range canonical.Items {
			created := p.Shipment.CreatedAt
			if (from != nil || before != nil) && created.IsZero() {
				return dto.CustomerDashboardSummaryResp{}, owner.ErrUnavailable
			}
			if from != nil && created.Before(*from) {
				continue
			}
			if before != nil && !created.Before(*before) {
				continue
			}

			if p.CustomerID == nil || *p.CustomerID != customerID {
				return dto.CustomerDashboardSummaryResp{}, owner.ErrUnavailable
			}
			s, lookupErr := uc.shipments.GetByTrackingCode(ctx, p.Shipment.TrackingCode)
			if errors.Is(lookupErr, apperror.ErrResourceNotFound) {
				continue
			}
			if lookupErr != nil {
				return dto.CustomerDashboardSummaryResp{}, lookupErr
			}
			st, lookupErr := uc.shipments.GetStatusByID(ctx, s.StatusID)
			if lookupErr != nil {
				return dto.CustomerDashboardSummaryResp{}, lookupErr
			}
			counts[st.Code]++
		}
		if page+1 >= canonical.TotalPages || len(canonical.Items) == 0 {
			break
		}
	}

	if err != nil {
		return dto.CustomerDashboardSummaryResp{}, err
	}
	result := dto.CustomerDashboardSummaryResp{
		CustomerID: customerID, From: from, Before: before, CountsByStatus: counts,
		Created:   counts[domain.ShipmentStatusCreated],
		InTransit: counts[domain.ShipmentStatusInTransit] + counts[domain.ShipmentStatusOutForDelivery],
		Delivered: counts[domain.ShipmentStatusDelivered],
		Failed:    counts[domain.ShipmentStatusDeliveryFailed] + counts[domain.ShipmentStatusReturned],
		Cancelled: counts[domain.ShipmentStatusCancelled],
	}
	for _, count := range counts {
		result.Total += count
	}
	return result, nil
}

func parseSummaryBound(value string) (*time.Time, error) {
	if value == "" {
		return nil, nil
	}
	parsed, err := time.Parse(time.RFC3339, value)
	if err != nil {
		return nil, apperror.ErrInvalidRequest
	}
	return &parsed, nil
}
