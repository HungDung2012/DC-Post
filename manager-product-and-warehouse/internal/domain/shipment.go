package domain

import (
	"encoding/json"
	"time"
)

const (
	ShipmentStatusCreated        = "CREATED"
	ShipmentStatusInTransit      = "IN_TRANSIT"
	ShipmentStatusOutForDelivery = "OUT_FOR_DELIVERY"
	ShipmentStatusDelivered      = "DELIVERED"
	ShipmentStatusReturned       = "RETURNED"
	ShipmentStatusDeliveryFailed = "DELIVERY_FAILED"
	ShipmentStatusCancelled      = "CANCELLED"

	ShipmentSourceOrder          = "ORDER"
	ShipmentSourceCustomerParcel = "CUSTOMER_PARCEL"
	PickupMethodHomePickup       = "HOME_PICKUP"
	PickupMethodDropOff          = "DROP_OFF"

	OperationSubmit  = "SUBMIT"
	OperationCancel  = "CANCEL"
	OutcomeConfirmed = "CONFIRMED"
	OutcomeRejected  = "REJECTED"
)

type Shipment struct {
	ID                 int
	OrderID            *int
	TrackingCode       string
	ShipperID          *int
	StatusID           int
	CurrentWarehouseID *int
	CODAmount          int64
	DeliveredAt        *time.Time
	SourceType         string
	ExternalCustomerID *int64
	PickupMethod       string
	DropOffWarehouseID *int
	CreatedAt          time.Time
	UpdatedAt          time.Time
}

type CustomerParcelDetail struct {
	ShipmentID       int
	SenderName       string
	SenderPhone      string
	SenderAddress    string
	RecipientName    string
	RecipientPhone   string
	RecipientAddress string
	WeightKg         float64
	LengthCm         float64
	WidthCm          float64
	HeightCm         float64
	Note             string
	ItemsJSON        json.RawMessage
	CreatedAt        time.Time
}

type ShipmentIdempotencyRecord struct {
	ID             int
	OperationType  string
	TrackingCode   string
	IdempotencyKey string
	PayloadHash    string
	Outcome        string
	Reason         string
	CreatedAt      time.Time
}

type ShipmentItem struct {
	ID          int
	ShipmentID  int
	OrderItemID int
	Quantity    int
}

type ShipmentStatus struct {
	ID   int
	Code string
	Name string
}

type ShipmentTrackingEvent struct {
	ID              int
	ShipmentID      int
	StatusID        int
	WarehouseID     *int
	ScannedBy       int
	FromWarehouseID *int
	ScannedAt       time.Time
}

// PublicShipmentTracking is a read projection shared by both shipment sources.
type PublicShipmentTracking struct {
	TrackingCode      string
	CurrentStatus     string
	CurrentStatusName string
	UpdatedAt         time.Time
	DeliveredAt       *time.Time
	CurrentWarehouse  *PublicWarehouseLocation
	Events            []PublicTrackingEvent
}

type PublicWarehouseLocation struct {
	Name    string
	Address string
}

type PublicTrackingEvent struct {
	StatusCode string
	StatusName string
	Warehouse  *PublicWarehouseLocation
	OccurredAt time.Time
}
