package domain

import (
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
	TrackingCode       string
	ShipperID          *int
	StatusID           int
	CurrentWarehouseID *int
	DeliveredAt        *time.Time
	SourceType         string
	CreatedAt          time.Time
	UpdatedAt          time.Time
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

type ShipmentStatus struct {
	ID   int
	Code string
	Name string
}

type ShipmentTrackingEvent struct {
	Note              string
	AssignedShipperID *int
	ID                int
	ShipmentID        int
	StatusID          int
	WarehouseID       *int
	ScannedBy         int
	FromWarehouseID   *int
	ScannedAt         time.Time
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
	StatusCode     string
	StatusName     string
	Warehouse      *PublicWarehouseLocation
	OccurredAt     time.Time
	AssignmentOnly bool
}
