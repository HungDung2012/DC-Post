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

	OperationSubmit   = "SUBMIT"
	OperationCancel   = "CANCEL"
	OperationHandover = "HANDOVER"
	OperationReceive  = "RECEIVE"
	OutcomeConfirmed  = "CONFIRMED"
	OutcomeRejected   = "REJECTED"

	AssignmentUnassigned = "UNASSIGNED"
	AssignmentPending    = "PENDING_ACCEPTANCE"
	AssignmentManual     = "MANUAL_REQUIRED"
	AssignmentAccepted   = "ACCEPTED"

	OfferPending   = "PENDING"
	OfferAccepted  = "ACCEPTED"
	OfferDeclined  = "DECLINED"
	OfferCancelled = "CANCELLED"
)

type Shipment struct {
	ID                        int
	TrackingCode              string
	ShipperID                 *int
	AssignmentStatus          string
	OfferedShipperID          *int
	OfferedAt                 *time.Time
	StatusID                  int
	CurrentWarehouseID        *int
	DestinationWarehouseID    *int
	NextWarehouseID           *int
	PendingReceiveWarehouseID *int
	DeliveredAt               *time.Time
	SourceType                string
	CreatedAt                 time.Time
	UpdatedAt                 time.Time
}

const (
	LegWarehouseTransfer = "WAREHOUSE_TRANSFER"
	LegPlanned           = "PLANNED"
	LegInProgress        = "IN_PROGRESS"
	LegCompleted         = "COMPLETED"
)

type ShipmentTransferLeg struct {
	ID              int
	ShipmentID      int
	SequenceNo      int
	LegType         string
	FromWarehouseID *int
	ToWarehouseID   *int
	Status          string
	ShipperID       *int
	CompletedAt     *time.Time
	CreatedAt       time.Time
}

type ShipmentAssignmentOffer struct {
	ID            int
	ShipmentID    int
	ShipperID     int
	Status        string
	DeclineReason string
	OfferedAt     time.Time
	RespondedAt   *time.Time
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
