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

type CreateShipmentReq struct {
	OrderID   int  `json:"order_id"`
	ShipperID *int `json:"shipper_id"`
}
type ScanTrackingEventReq struct {
	StatusCode      string `json:"status_code"`
	FromWarehouseID *int   `json:"from_warehouse_id"`
	WarehouseID     *int   `json:"warehouse_id"`
}
type ShipmentResponse struct {
	ShipmentID         int            `json:"shipment_id"`
	OrderID            int            `json:"order_id"`
	TrackingCode       string         `json:"tracking_code"`
	ShipperID          *int           `json:"shipper_id"`
	Status             StatusResponse `json:"status"`
	CurrentWarehouseID *int           `json:"current_warehouse_id"`
	CODAmount          float64        `json:"cod_amount"`
	DeliveredAt        *time.Time     `json:"delivered_at"`
}
type ShipmentTrackingResponse struct {
	ShipmentID       int                     `json:"shipment_id"`
	TrackingCode     string                  `json:"tracking_code"`
	OrderID          int                     `json:"order_id"`
	CurrentStatus    string                  `json:"current_status"`
	CurrentWarehouse *WarehouseSummary       `json:"current_warehouse"`
	DeliveredAt      *time.Time              `json:"delivered_at"`
	Events           []TrackingEventResponse `json:"events"`
}
type TrackingEventResponse struct {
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
