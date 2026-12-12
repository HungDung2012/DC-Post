package domain

import "time"

const (
	TxTypeImport  = "IMPORT"
	TxTypeExport  = "EXPORT"
	TxTypeReserve = "RESERVE"
	TxTypeRelease = "RELEASE"
	TxTypeReturn  = "RETURN"
	TxTypeAdjust  = "ADJUST"
)

type Warehouse struct {
	ID            int
	Name          string
	Address       string
	IsDropOff     bool
	Latitude      *float64
	Longitude     *float64
	AddressNote   string
	WarehouseType string
	RegionCode    string
	ParentHubID   *int
}

type WarehouseUpdateFields struct {
	Coordinates   bool
	AddressNote   bool
	WarehouseType bool
	RegionCode    bool
	ParentHubID   bool
}

type WarehouseStaff struct {
	WarehouseID int
	UserID      int
}

type Inventory struct {
	ID               int
	WarehouseID      int
	ProductID        int
	Quantity         int
	ReservedQuantity int
}

func (i Inventory) AvailableQuantity() int {
	return i.Quantity - i.ReservedQuantity
}

type InventoryTransaction struct {
	ID              int
	ProductID       int
	WarehouseID     int
	ShipmentID      *int
	PerformedBy     int
	TransactionType string
	Quantity        int
	CreatedAt       time.Time
}
