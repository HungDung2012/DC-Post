package domain

import (
	"context"
	"time"
)

// Page describes a repository list window. Paginated repository methods return
// the rows and the total matching count before pagination.
type Page struct {
	Limit  int
	Offset int
}

type ProductFilter struct {
	Page
	Search string
}

type InventoryFilter struct {
	Page
	Search   string
	LowStock bool
}

type InventoryTransactionFilter struct {
	Page
	WarehouseID     *int
	ProductID       *int
	ShipmentID      *int
	PerformedBy     *int
	TransactionType string
	From            *time.Time // Inclusive.
	Before          *time.Time // Exclusive.
}

type ProductRepository interface {
	Create(ctx context.Context, product *Product) error
	GetByID(ctx context.Context, id int) (*Product, error)
	List(ctx context.Context, filter ProductFilter) ([]Product, int, error)
	Update(ctx context.Context, product *Product) error
}

type WarehouseRepository interface {
	CreateWarehouse(ctx context.Context, warehouse *Warehouse) error
	GetWarehouseByID(ctx context.Context, id int) (*Warehouse, error)
	ListWarehouses(ctx context.Context, page Page) ([]Warehouse, int, error)
	ListDropOffWarehouses(ctx context.Context) ([]Warehouse, error)
	// UpdateWarehouse preserves the stored drop-off flag when isDropOff is nil.
	UpdateWarehouse(ctx context.Context, warehouse *Warehouse, isDropOff *bool) error

	AssignStaff(ctx context.Context, staff WarehouseStaff) error
	RemoveStaff(ctx context.Context, staff WarehouseStaff) error
	HasStaff(ctx context.Context, warehouseID, userID int) (bool, error)

	ListInventory(ctx context.Context, warehouseID int, filter InventoryFilter) ([]Inventory, int, error)
	// LockInventoryForUpdate requires a transaction and locks existing rows
	// in ascending product ID order. Missing products are omitted.
	LockInventoryForUpdate(ctx context.Context, warehouseID int, productIDs []int) (map[int]*Inventory, error)
	// EnsureInventory creates an empty row if absent and preserves any existing row.
	EnsureInventory(ctx context.Context, warehouseID, productID int) error
	UpdateInventory(ctx context.Context, inventory *Inventory) error
	CreateInventoryTransaction(ctx context.Context, transaction *InventoryTransaction) error
	ListInventoryTransactions(ctx context.Context, filter InventoryTransactionFilter) ([]InventoryTransaction, int, error)
}

type ShipmentRepository interface {
	Create(ctx context.Context, shipment *Shipment) error
	GetByIDForUpdate(ctx context.Context, id int) (*Shipment, error)
	GetByTrackingCode(ctx context.Context, trackingCode string) (*Shipment, error)
	GetByTrackingCodeForUpdate(ctx context.Context, trackingCode string) (*Shipment, error)
	// GetSubmissionByKeyForUpdate serializes submissions sharing the key,
	// including before the first submission record exists.
	GetSubmissionByKeyForUpdate(ctx context.Context, key string) (*ShipmentIdempotencyRecord, error)
	GetIdempotencyRecord(ctx context.Context, opType, trackingCode, key string) (*ShipmentIdempotencyRecord, error)
	CreateIdempotencyRecord(ctx context.Context, record *ShipmentIdempotencyRecord) error
	GetPublicTracking(ctx context.Context, trackingCode string) (PublicShipmentTracking, error)
	Update(ctx context.Context, shipment *Shipment) error
	GetStatusByID(ctx context.Context, id int) (*ShipmentStatus, error)
	GetStatusByCode(ctx context.Context, code string) (*ShipmentStatus, error)

	CreateTrackingEvent(ctx context.Context, event *ShipmentTrackingEvent) error
	ListTrackingEvents(ctx context.Context, shipmentID int) ([]ShipmentTrackingEvent, error)
}

type ShipmentTransferRepository interface {
	// ReplaceTransferLegs retains legs whose IDs appear in the new route.
	// Callers must lock the shipment in the same transaction before writing legs.
	ReplaceTransferLegs(ctx context.Context, shipmentID int, legs []ShipmentTransferLeg) error
	ListTransferLegs(ctx context.Context, shipmentID int) ([]ShipmentTransferLeg, error)
	UpdateTransferLeg(ctx context.Context, leg *ShipmentTransferLeg) error
}

type ShipmentAssignmentRepository interface {
	CreateAssignmentOffer(context.Context, *ShipmentAssignmentOffer) error
	GetPendingOfferByShipmentAndShipper(ctx context.Context, shipmentID, shipperID int) (*ShipmentAssignmentOffer, error)
	UpdateAssignmentOffer(context.Context, *ShipmentAssignmentOffer) error
	ListDeclinedShipperIDs(context.Context, int) ([]int, error)
	ListPendingOffersByShipper(context.Context, int) ([]ShipmentAssignmentOffer, error)
	CancelPendingOffersForShipment(context.Context, int) error
	CountActiveShipperLoads(context.Context) (map[int]int, error)
}

type TxManager interface {
	WithTransaction(ctx context.Context, fn func(txCtx context.Context) error) error
}
