package dto

import (
	"encoding/json"
	"time"
)

// InternalShipmentTrackingResponse must never be used by the public route.
type InternalShipmentTrackingResponse struct {
	PublicShipmentTrackingResponse
	SourceType         string `json:"source_type"`
	ExternalCustomerID *int64 `json:"external_customer_id"`
	ShipperUserID      *int   `json:"shipper_user_id"`
}
type AssignCustomerParcelShipperReq struct {
	ShipperUserID int `json:"shipper_user_id"`
}

type ScanTrackingEventReq struct {
	Note            string `json:"note"`
	RequestKey      string `json:"request_key"`
	StatusCode      string `json:"status_code"`
	FromWarehouseID *int   `json:"from_warehouse_id"`
	WarehouseID     *int   `json:"warehouse_id"`
}
type ShipmentTrackingResponse struct {
	ShipmentRouteResponse
	ShipmentID       int                     `json:"shipment_id"`
	TrackingCode     string                  `json:"tracking_code"`
	CurrentStatus    string                  `json:"current_status"`
	CurrentWarehouse *WarehouseSummary       `json:"current_warehouse"`
	DeliveredAt      *time.Time              `json:"delivered_at"`
	Events           []TrackingEventResponse `json:"events"`
}

type WarehouseTransferRequest struct {
	WarehouseID int    `json:"warehouse_id"`
	Note        string `json:"note"`
	RequestKey  string `json:"request_key"`
}

type ShipmentRouteResponse struct {
	DestinationWarehouseID    *int                  `json:"destination_warehouse_id"`
	NextWarehouseID           *int                  `json:"next_warehouse_id"`
	PendingReceiveWarehouseID *int                  `json:"pending_receive_warehouse_id"`
	NextWarehouse             *WarehouseSummary     `json:"next_warehouse"`
	PendingReceiveWarehouse   *WarehouseSummary     `json:"pending_receive_warehouse"`
	TransferLegs              []TransferLegResponse `json:"transfer_legs"`
}

type TransferLegResponse struct {
	ID                int        `json:"leg_id"`
	ShipmentID        int        `json:"shipment_id"`
	SequenceNo        int        `json:"sequence_no"`
	LegType           string     `json:"leg_type"`
	FromWarehouseID   *int       `json:"from_warehouse_id"`
	FromWarehouseName string     `json:"from_warehouse_name"`
	ToWarehouseID     *int       `json:"to_warehouse_id"`
	ToWarehouseName   string     `json:"to_warehouse_name"`
	Status            string     `json:"status"`
	ShipperID         *int       `json:"shipper_id"`
	CompletedAt       *time.Time `json:"completed_at"`
	CreatedAt         time.Time  `json:"created_at"`
}
type TrackingEventResponse struct {
	Note            string    `json:"note"`
	EventID         int       `json:"event_id"`
	StatusCode      string    `json:"status_code"`
	StatusName      string    `json:"status_name"`
	FromWarehouseID *int      `json:"from_warehouse_id"`
	WarehouseID     *int      `json:"warehouse_id"`
	ScannedBy       int       `json:"scanned_by"`
	ScannedAt       time.Time `json:"scanned_at"`
}

type PublicShipmentTrackingResponse struct {
	TrackingCode      string                        `json:"tracking_code"`
	CurrentStatus     string                        `json:"current_status"`
	CurrentStatusName string                        `json:"current_status_name"`
	UpdatedAt         time.Time                     `json:"updated_at"`
	DeliveredAt       *time.Time                    `json:"delivered_at"`
	CurrentWarehouse  *PublicWarehouseLocation      `json:"current_warehouse"`
	Events            []PublicTrackingEventResponse `json:"events"`
}

type PublicWarehouseLocation struct {
	WarehouseName string `json:"warehouse_name"`
	Address       string `json:"address"`
}

type PublicTrackingEventResponse struct {
	StatusCode string    `json:"status_code"`
	StatusName string    `json:"status_name"`
	Area       string    `json:"area"`
	OccurredAt time.Time `json:"occurred_at"`
}

type CustomerParcelSubmitReq struct {
	TrackingCode       string            `json:"tracking_code"`
	ExternalCustomerID int64             `json:"external_customer_id"`
	CreationChannel    string            `json:"creation_channel,omitempty"`
	PickupMethod       string            `json:"pickup_method"`
	DropOffWarehouseID *int              `json:"drop_off_warehouse_id"`
	SenderName         string            `json:"sender_name"`
	SenderPhone        string            `json:"sender_phone"`
	SenderAddress      string            `json:"sender_address"`
	RecipientName      string            `json:"recipient_name"`
	RecipientPhone     string            `json:"recipient_phone"`
	RecipientAddress   string            `json:"recipient_address"`
	WeightKg           float64           `json:"weight_kg"`
	LengthCm           float64           `json:"length_cm"`
	WidthCm            float64           `json:"width_cm"`
	HeightCm           float64           `json:"height_cm"`
	Note               string            `json:"note"`
	Items              []json.RawMessage `json:"items"`
}

type CustomerParcelCancelReq struct {
	Reason string `json:"reason"`
}

type CustomerParcelOperationResp struct {
	Status       string `json:"status"`
	TrackingCode string `json:"tracking_code"`
	RequestKey   string `json:"request_key"`
	Reason       string `json:"reason,omitempty"`
}

type CustomerParcelLookupResp struct {
	Status        string     `json:"status"`
	TrackingCode  string     `json:"tracking_code"`
	ShipmentID    int        `json:"shipment_id,omitempty"`
	CurrentStatus string     `json:"current_status,omitempty"`
	UpdatedAt     *time.Time `json:"updated_at,omitempty"`
}

type CancellationLookupResp struct {
	Status       string `json:"status"`
	TrackingCode string `json:"tracking_code"`
	RequestKey   string `json:"request_key"`
	Reason       string `json:"reason,omitempty"`
}

type CustomerDashboardSummaryResp struct {
	CustomerID     int64            `json:"customer_id"`
	From           *time.Time       `json:"from"`
	Before         *time.Time       `json:"before"`
	Total          int64            `json:"total"`
	Created        int64            `json:"created"`
	InTransit      int64            `json:"in_transit"`
	Delivered      int64            `json:"delivered"`
	Failed         int64            `json:"failed"`
	Cancelled      int64            `json:"cancelled"`
	CountsByStatus map[string]int64 `json:"counts_by_status"`
}

type StatusResponse struct {
	StatusID   int    `json:"status_id"`
	StatusCode string `json:"status_code"`
	StatusName string `json:"status_name"`
}
