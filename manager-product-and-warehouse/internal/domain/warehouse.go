package domain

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

type WarehouseParcel struct {
	Shipment
	StatusCode                  string
	CurrentWarehouseName        string
	PendingReceiveWarehouseName string
	NextWarehouseName           string
}

type WarehouseEvent struct {
	ShipmentTrackingEvent
	TrackingCode  string
	WarehouseName string
	StatusCode    string
	StatusName    string
}
