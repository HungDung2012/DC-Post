package dto

import "time"

type InventoryListQuery struct {
	Mode   string `form:"mode"`
	Search string `form:"search"`
	Page   int    `form:"page"`
	Limit  int    `form:"limit"`
}

type WarehouseParcelOperation struct {
	ShipmentID                int       `json:"shipment_id"`
	TrackingCode              string    `json:"tracking_code"`
	CurrentStatus             string    `json:"current_status"`
	CurrentWarehouseID          *int      `json:"current_warehouse_id"`
	CurrentWarehouseName        string    `json:"current_warehouse_name"`
	NextWarehouseID             *int      `json:"next_warehouse_id"`
	NextWarehouseName           string    `json:"next_warehouse_name"`
	PendingReceiveWarehouseID   *int      `json:"pending_receive_warehouse_id"`
	PendingReceiveWarehouseName string    `json:"pending_receive_warehouse_name"`
	ShipperID                 *int      `json:"shipper_id"`
	AssignmentStatus          string    `json:"assignment_status"`
	UpdatedAt                 time.Time `json:"updated_at"`
}

type WarehouseEventQuery struct {
	TrackingCode string `form:"tracking_code"`
	FromDate     string `form:"from_date"`
	ToDate       string `form:"to_date"`
	Page         int    `form:"page"`
	Limit        int    `form:"limit"`
}

type WarehouseEvent struct {
	EventID           int       `json:"event_id"`
	ShipmentID        int       `json:"shipment_id"`
	TrackingCode      string    `json:"tracking_code"`
	WarehouseID       *int      `json:"warehouse_id"`
	WarehouseName     string    `json:"warehouse_name"`
	FromWarehouseID   *int      `json:"from_warehouse_id"`
	StatusCode        string    `json:"status_code"`
	StatusName        string    `json:"status_name"`
	ScannedBy         int       `json:"scanned_by"`
	AssignedShipperID *int      `json:"assigned_shipper_id"`
	Note              string    `json:"note"`
	ScannedAt         time.Time `json:"scanned_at"`
}
