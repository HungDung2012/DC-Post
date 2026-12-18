package usecase

import (
	"context"
	"errors"
	"strings"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
	"dc-post/manager-product-and-warehouse/internal/dto"
	"dc-post/manager-product-and-warehouse/internal/owner"
	"dc-post/manager-product-and-warehouse/pkg/apperror"
)

type Operation struct {
	dto.ShipmentRouteResponse
	ShipmentID         int        `json:"shipment_id"`
	TrackingCode       string     `json:"tracking_code"`
	StatusID           int        `json:"status_id"`
	CurrentStatus      string     `json:"current_status"`
	CurrentWarehouseID *int       `json:"current_warehouse_id"`
	ShipperID          *int       `json:"shipper_id"`
	AssignmentStatus   string     `json:"assignment_status"`
	OfferedShipperID   *int       `json:"offered_shipper_id"`
	OfferedAt          *time.Time `json:"offered_at"`
	DeliveredAt        *time.Time `json:"delivered_at"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}
type ComposedParcel struct {
	Customer  owner.Parcel `json:"customer"`
	Operation *Operation   `json:"operation"`
}
type Pagination struct {
	Page  int `json:"page"`
	Limit int `json:"limit"`
	Total int `json:"total"`
}
type ParcelPage struct {
	Items         []ComposedParcel     `json:"items"`
	Pagination    Pagination           `json:"pagination"`
	Summary       map[string]int       `json:"summary,omitzero"`
	PendingOffers []PendingParcelOffer `json:"pending_offers,omitzero"`
}
type PendingParcelOffer struct {
	ComposedParcel
	OfferID   int       `json:"offer_id"`
	OfferedAt time.Time `json:"offered_at"`
}
type AssignmentStatusRequest struct {
	Status     string `json:"status"`
	Note       string `json:"note"`
	RequestKey string `json:"request_key"`
}
type ShipperReferences struct {
	OpenAssignments      int   `json:"open_assignments"`
	HasHistory           bool  `json:"has_history"`
	WarehouseAssignments int64 `json:"warehouse_assignments"`
}
type staffWarehouseCounter interface {
	CountStaffWarehouses(context.Context, int) (int64, error)
}
type operationsStore interface {
	ListOperations(context.Context, *int) ([]domain.Shipment, error)
	ShipperHasHistory(context.Context, int) (bool, error)
}

func (uc *ShipmentUsecase) SetOwners(customer *owner.Customer, staff *owner.StaffClient) {
	uc.customer = customer
	uc.staff = staff
}
func (uc *ShipmentUsecase) requireShipper(ctx context.Context, id int) error {
	if uc.staff == nil {
		return owner.ErrUnavailable
	}
	s, err := uc.staff.Get(ctx, id)
	if err != nil {
		return err
	}
	if !s.Active {
		return apperror.ErrForbidden
	}
	for _, r := range s.Roles {
		if strings.EqualFold(r, "Shipper") {
			return nil
		}
	}
	return apperror.ErrForbidden
}
func (uc *ShipmentUsecase) operation(ctx context.Context, s *domain.Shipment) (*Operation, error) {
	status, err := uc.shipments.GetStatusByID(ctx, s.StatusID)
	if err != nil {
		return nil, err
	}
	route, err := uc.shipmentRoute(ctx, s)
	if err != nil {
		return nil, err
	}
	assignment := s.AssignmentStatus
	if assignment == "" {
		assignment = domain.AssignmentUnassigned
		if s.ShipperID != nil {
			assignment = domain.AssignmentAccepted
		}
	}
	return &Operation{
		ShipmentRouteResponse: route,
		ShipmentID:            s.ID, TrackingCode: s.TrackingCode, StatusID: s.StatusID, CurrentStatus: status.Code,
		CurrentWarehouseID: s.CurrentWarehouseID, ShipperID: s.ShipperID, AssignmentStatus: assignment,
		OfferedShipperID: s.OfferedShipperID, OfferedAt: s.OfferedAt, DeliveredAt: s.DeliveredAt,
		CreatedAt: s.CreatedAt, UpdatedAt: s.UpdatedAt,
	}, nil
}
func (uc *ShipmentUsecase) compose(ctx context.Context, p owner.Parcel) (ComposedParcel, error) {
	result := ComposedParcel{Customer: p}
	s, err := uc.shipments.GetByTrackingCode(ctx, p.Shipment.TrackingCode)
	if errors.Is(err, apperror.ErrResourceNotFound) {
		return result, nil
	}
	if err != nil {
		return result, err
	}
	result.Operation, err = uc.operation(ctx, s)
	return result, err
}
func validPage(page, limit int) bool { return page > 0 && limit > 0 && limit <= 100 }
func (uc *ShipmentUsecase) ListCustomerParcels(ctx context.Context, actor Actor, page, limit int, q string) (ParcelPage, error) {
	result := ParcelPage{Items: []ComposedParcel{}, Pagination: Pagination{Page: page, Limit: limit}}
	if err := requireWarehouseRole(actor); err != nil {
		return result, err
	}
	if !validPage(page, limit) {
		return result, apperror.ErrInvalidRequest
	}
	if uc.customer == nil {
		return result, owner.ErrUnavailable
	}
	p, err := uc.customer.List(ctx, page-1, limit, q, nil)
	if err != nil {
		return result, err
	}
	result.Pagination.Total = p.TotalElements
	for _, item := range p.Items {
		c, err := uc.compose(ctx, item)
		if err != nil {
			return ParcelPage{}, err
		}
		result.Items = append(result.Items, c)
	}
	return result, nil
}

func (uc *ShipmentUsecase) ListCustomerParcelsFiltered(ctx context.Context, actor Actor, page, limit int, q, status, assignment string) (ParcelPage, error) {
	result := ParcelPage{Items: []ComposedParcel{}, Pagination: Pagination{Page: page, Limit: limit}}
	if err := requireWarehouseRole(actor); err != nil {
		return result, err
	}
	switch assignment {
	case "", domain.AssignmentUnassigned, domain.AssignmentPending, domain.AssignmentManual, domain.AssignmentAccepted:
	default:
		return result, apperror.ErrInvalidRequest
	}
	if !validPage(page, limit) || (status != "" && status != "UNREGISTERED" && !validStatus(status)) {
		return result, apperror.ErrInvalidRequest
	}
	if uc.customer == nil {
		return result, owner.ErrUnavailable
	}
	// Canonical search and ordering belong to Customer. Apply the operation
	// filter before paginating the matches returned to the portal.
	const batchSize = 100
	for index := 0; ; index++ {
		batch, err := uc.customer.List(ctx, index, batchSize, q, nil)
		if err != nil {
			return ParcelPage{}, err
		}
		for _, parcel := range batch.Items {
			item, err := uc.compose(ctx, parcel)
			if err != nil {
				return ParcelPage{}, err
			}
			operationStatus, assignmentStatus := "UNREGISTERED", ""
			if item.Operation != nil {
				operationStatus, assignmentStatus = item.Operation.CurrentStatus, item.Operation.AssignmentStatus
			}
			if (status != "" && operationStatus != status) || (assignment != "" && assignmentStatus != assignment) {
				continue
			}
			if result.Pagination.Total/limit == page-1 {
				result.Items = append(result.Items, item)
			}
			result.Pagination.Total++
		}
		if len(batch.Items) == 0 || index+1 >= batch.TotalPages {
			return result, nil
		}
	}
}
func (uc *ShipmentUsecase) GetCustomerParcel(ctx context.Context, actor Actor, code string) (ComposedParcel, error) {
	if err := requireWarehouseRole(actor); err != nil {
		return ComposedParcel{}, err
	}
	if !validParcelTrackingCode(code) {
		return ComposedParcel{}, apperror.ErrInvalidRequest
	}
	if uc.customer == nil {
		return ComposedParcel{}, owner.ErrUnavailable
	}
	p, err := uc.customer.Get(ctx, code)
	if err != nil {
		return ComposedParcel{}, err
	}
	return uc.compose(ctx, p)
}
func validStatus(s string) bool {
	switch s {
	case "CREATED", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_FAILED", "RETURNED", "CANCELLED":
		return true
	}
	return false
}
func terminal(s string) bool { return s == "DELIVERED" || s == "RETURNED" || s == "CANCELLED" }
func allowedTransition(from, to string) bool {
	switch from {
	case "CREATED":
		return to == "IN_TRANSIT"
	case "IN_TRANSIT":
		return to == "OUT_FOR_DELIVERY" || to == "RETURNED"
	case "OUT_FOR_DELIVERY":
		return to == "DELIVERED" || to == "DELIVERY_FAILED"
	case "DELIVERY_FAILED":
		return to == "OUT_FOR_DELIVERY" || to == "RETURNED"
	}
	return false
}
func (uc *ShipmentUsecase) ListAssignments(ctx context.Context, staffID, page, limit int, q, status string) (ParcelPage, error) {
	result := ParcelPage{Items: []ComposedParcel{}, Pagination: Pagination{Page: page, Limit: limit}, Summary: map[string]int{}, PendingOffers: []PendingParcelOffer{}}
	if !validID(staffID) || !validPage(page, limit) || (status != "" && !validStatus(status)) {
		return result, apperror.ErrInvalidRequest
	}
	if err := uc.requireShipper(ctx, staffID); err != nil {
		return result, err
	}
	if uc.customer == nil {
		return result, owner.ErrUnavailable
	}
	store, ok := uc.shipments.(operationsStore)
	if !ok {
		return result, owner.ErrUnavailable
	}
	all, err := store.ListOperations(ctx, &staffID)
	if err != nil {
		return result, err
	}
	codes := make([]string, 0, len(all))
	for _, s := range all {
		codes = append(codes, s.TrackingCode)
	}
	owners, err := batchCustomerParcels(ctx, uc.customer, codes)
	if err != nil {
		return result, err
	}
	if offers, ok := uc.shipments.(domain.ShipmentAssignmentRepository); ok {
		result.PendingOffers, err = uc.pendingParcelOffers(ctx, offers, staffID)
		if err != nil {
			return result, err
		}
	}
	matches := []ComposedParcel{}
	q = strings.ToLower(strings.TrimSpace(q))
	for i := range all {
		op, err := uc.operation(ctx, &all[i])
		if err != nil {
			return result, err
		}
		p, exists := owners[op.TrackingCode]
		if !exists {
			return result, owner.ErrUnavailable
		}
		if q != "" && !strings.Contains(strings.ToLower(string(p.Raw)), q) {
			continue
		}
		result.Summary[op.CurrentStatus]++
		if status != "" && op.CurrentStatus != status {
			continue
		}
		matches = append(matches, ComposedParcel{Customer: p, Operation: op})
	}
	result.Pagination.Total = len(matches)
	if page-1 > len(matches)/limit {
		return result, nil
	}
	start := (page - 1) * limit
	if start < len(matches) {
		end := start + limit
		if end > len(matches) {
			end = len(matches)
		}
		result.Items = matches[start:end]
	}
	return result, nil
}

func batchCustomerParcels(ctx context.Context, customer *owner.Customer, codes []string) (map[string]owner.Parcel, error) {
	owners := make(map[string]owner.Parcel, len(codes))
	for offset := 0; offset < len(codes); offset += 100 {
		items, err := customer.Batch(ctx, codes[offset:min(offset+100, len(codes))])
		if err != nil {
			return nil, err
		}
		for _, p := range items {
			owners[p.Shipment.TrackingCode] = p
		}
	}
	return owners, nil
}

func (uc *ShipmentUsecase) pendingParcelOffers(ctx context.Context, store domain.ShipmentAssignmentRepository, staffID int) ([]PendingParcelOffer, error) {
	offers, err := store.ListPendingOffersByShipper(ctx, staffID)
	if err != nil {
		return nil, err
	}
	result := make([]PendingParcelOffer, 0, len(offers))
	codes := make([]string, 0, len(offers))
	for _, offer := range offers {
		shipment, err := uc.shipments.GetByID(ctx, offer.ShipmentID)
		if err != nil {
			return nil, err
		}
		if shipment.AssignmentStatus != domain.AssignmentPending || shipment.OfferedShipperID == nil ||
			*shipment.OfferedShipperID != staffID || shipment.OfferedAt == nil || !shipment.OfferedAt.Equal(offer.OfferedAt) {
			continue
		}
		op, err := uc.operation(ctx, shipment)
		if err != nil {
			return nil, err
		}
		if !terminal(op.CurrentStatus) {
			codes = append(codes, op.TrackingCode)
			result = append(result, PendingParcelOffer{ComposedParcel: ComposedParcel{Operation: op}, OfferID: offer.ID, OfferedAt: offer.OfferedAt})
		}
	}
	owners, err := batchCustomerParcels(ctx, uc.customer, codes)
	if err != nil {
		return nil, err
	}
	for i := range result {
		parcel, ok := owners[result[i].Operation.TrackingCode]
		if !ok {
			return nil, owner.ErrUnavailable
		}
		result[i].Customer = parcel
	}
	return result, nil
}

func (uc *ShipmentUsecase) GetShipperReferences(ctx context.Context, id int) (ShipperReferences, error) {
	var result ShipperReferences
	if !validID(id) {
		return result, apperror.ErrInvalidRequest
	}
	store, ok := uc.shipments.(operationsStore)
	if !ok {
		return result, owner.ErrUnavailable
	}
	all, err := store.ListOperations(ctx, &id)
	if err != nil {
		return result, err
	}
	for i := range all {
		op, err := uc.operation(ctx, &all[i])
		if err != nil {
			return result, err
		}
		if !terminal(op.CurrentStatus) {
			result.OpenAssignments++
		}
	}
	if offers, ok := uc.shipments.(domain.ShipmentAssignmentRepository); ok {
		pending, err := offers.ListPendingOffersByShipper(ctx, id)
		if err != nil {
			return result, err
		}
		result.OpenAssignments += len(pending)
	}
	result.HasHistory, err = store.ShipperHasHistory(ctx, id)
	if err != nil {
		return result, err
	}
	if counter, ok := uc.warehouses.(staffWarehouseCounter); ok {
		result.WarehouseAssignments, err = counter.CountStaffWarehouses(ctx, id)
	}
	return result, err
}
func (uc *ShipmentUsecase) UpdateAssignmentStatus(ctx context.Context, staffID, id int, req AssignmentStatusRequest) (*Operation, error) {
	if !validID(id) || !validID(staffID) || !validParcelKey(req.RequestKey) || !validStatus(req.Status) || req.Status == "CANCELLED" || (req.Status == "DELIVERY_FAILED" && strings.TrimSpace(req.Note) == "") {
		return nil, apperror.ErrInvalidRequest
	}
	if err := uc.requireShipper(ctx, staffID); err != nil {
		return nil, err
	}
	var result *Operation
	err := uc.tx.WithTransaction(ctx, func(ctx context.Context) error {
		s, err := uc.shipments.GetByIDForUpdate(ctx, id)
		if err != nil {
			return err
		}
		if s.ShipperID == nil || *s.ShipperID != staffID {
			return apperror.ErrForbidden
		}
		hash, _ := parcelPayloadHash(struct {
			ID, Actor    int
			Status, Note string
		}{id, staffID, req.Status, req.Note})
		record, err := uc.shipments.GetIdempotencyRecord(ctx, "STATUS", s.TrackingCode, req.RequestKey)
		if err == nil {
			if record.PayloadHash != hash {
				return apperror.ErrDuplicateCode
			}
			result, err = uc.operation(ctx, s)
			return err
		}
		if !errors.Is(err, apperror.ErrResourceNotFound) {
			return err
		}
		current, err := uc.shipments.GetStatusByID(ctx, s.StatusID)
		if err != nil {
			return err
		}
		if !allowedTransition(current.Code, req.Status) || routeBlocksStatus(s, req.Status) {
			return apperror.ErrInvalidStatusTransition
		}
		next, err := uc.shipments.GetStatusByCode(ctx, req.Status)
		if err != nil {
			return err
		}
		event := domain.ShipmentTrackingEvent{ShipmentID: s.ID, StatusID: next.ID, WarehouseID: s.CurrentWarehouseID, ScannedBy: staffID, AssignedShipperID: &staffID, Note: req.Note}
		if err = uc.shipments.CreateTrackingEvent(ctx, &event); err != nil {
			return err
		}
		s.StatusID = next.ID
		if terminal(req.Status) {
			if err := uc.closePendingAssignment(ctx, s); err != nil {
				return err
			}
		}
		if req.Status == "DELIVERED" {
			s.DeliveredAt = &event.ScannedAt
		}
		if err = uc.shipments.Update(ctx, s); err != nil {
			return err
		}
		record = &domain.ShipmentIdempotencyRecord{OperationType: "STATUS", TrackingCode: s.TrackingCode, IdempotencyKey: req.RequestKey, PayloadHash: hash, Outcome: domain.OutcomeConfirmed}
		if err = uc.shipments.CreateIdempotencyRecord(ctx, record); err != nil {
			return err
		}
		result, err = uc.operation(ctx, s)
		return err
	})
	return result, err
}
