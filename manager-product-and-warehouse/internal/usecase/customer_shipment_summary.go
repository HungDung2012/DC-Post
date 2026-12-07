package usecase

import (
	"context"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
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

	counts, err := uc.shipments.CountByExternalCustomerStatus(ctx, customerID, from, before)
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
