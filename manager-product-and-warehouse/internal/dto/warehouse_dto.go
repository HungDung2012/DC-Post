package dto

import (
	"encoding/json"
	"errors"
	"strings"
	"time"

	"dc-post/manager-product-and-warehouse/internal/domain"
)

type WarehouseReq struct {
	WarehouseName  string   `json:"warehouse_name" binding:"required,max=255"`
	Address        string   `json:"address" binding:"required,max=255"`
	IsDropOff      *bool    `json:"is_drop_off"`
	Latitude       *float64 `json:"latitude,omitempty"`
	Longitude      *float64 `json:"longitude,omitempty"`
	AddressNote    string   `json:"address_note,omitempty"`
	WarehouseType  string   `json:"warehouse_type,omitempty"`
	RegionCode     string   `json:"region_code,omitempty"`
	ParentHubID    *int     `json:"parent_hub_id,omitempty"`
	locationFields domain.WarehouseUpdateFields
}

func (req *WarehouseReq) UnmarshalJSON(data []byte) error {
	type request WarehouseReq
	var decoded request
	if err := json.Unmarshal(data, &decoded); err != nil {
		return err
	}
	var fields map[string]json.RawMessage
	if err := json.Unmarshal(data, &fields); err != nil {
		return err
	}
	for field := range fields {
		switch strings.ToLower(field) {
		case "latitude", "longitude":
			decoded.locationFields.Coordinates = true
		case "address_note":
			decoded.locationFields.AddressNote = true
		case "warehouse_type":
			decoded.locationFields.WarehouseType = true
		case "region_code":
			decoded.locationFields.RegionCode = true
		case "parent_hub_id":
			decoded.locationFields.ParentHubID = true
		}
	}
	*req = WarehouseReq(decoded)
	return nil
}

func (req WarehouseReq) LocationFields() domain.WarehouseUpdateFields {
	fields := req.locationFields
	return domain.WarehouseUpdateFields{
		Coordinates:   fields.Coordinates || req.Latitude != nil || req.Longitude != nil,
		AddressNote:   fields.AddressNote || req.AddressNote != "",
		WarehouseType: fields.WarehouseType || req.WarehouseType != "",
		RegionCode:    fields.RegionCode || req.RegionCode != "",
		ParentHubID:   fields.ParentHubID || req.ParentHubID != nil,
	}
}

type WarehouseListQuery struct {
	Page  int `form:"page"`
	Limit int `form:"limit"`
}

type AssignStaffReq struct {
	UserID int `json:"user_id" binding:"required,gt=0"`
}

type WarehouseSummary struct {
	WarehouseID   int      `json:"warehouse_id"`
	WarehouseName string   `json:"warehouse_name"`
	Address       string   `json:"address,omitempty"`
	Latitude      *float64 `json:"latitude,omitempty"`
	Longitude     *float64 `json:"longitude,omitempty"`
	AddressNote   string   `json:"address_note,omitempty"`
	WarehouseType string   `json:"warehouse_type,omitempty"`
	RegionCode    string   `json:"region_code,omitempty"`
	ParentHubID   *int     `json:"parent_hub_id,omitempty"`
}

type WarehouseResponse struct {
	WarehouseSummary
	Address   string `json:"address"`
	IsDropOff bool   `json:"is_drop_off"`
}

type DropOffWarehouseResponse struct {
	WarehouseID   int      `json:"warehouse_id"`
	WarehouseName string   `json:"warehouse_name"`
	Address       string   `json:"address"`
	Latitude      *float64 `json:"latitude,omitempty"`
	Longitude     *float64 `json:"longitude,omitempty"`
	AddressNote   string   `json:"address_note,omitempty"`
	WarehouseType string   `json:"warehouse_type,omitempty"`
	RegionCode    string   `json:"region_code,omitempty"`
	ParentHubID   *int     `json:"parent_hub_id,omitempty"`
}

type InventoryListQuery struct {
	Search   string `form:"search"`
	LowStock bool   `form:"low_stock"`
	Page     int    `form:"page"`
	Limit    int    `form:"limit"`
}

type InventoryResponse struct {
	InventoryID       int             `json:"inventory_id"`
	WarehouseID       int             `json:"warehouse_id"`
	WarehouseName     string          `json:"warehouse_name"`
	Product           ProductResponse `json:"product"`
	Quantity          int             `json:"quantity"`
	ReservedQuantity  int             `json:"reserved_quantity"`
	AvailableQuantity int             `json:"available_quantity"`
}

type StockItem struct {
	ProductID int `json:"product_id" binding:"required,gt=0"`
	Quantity  int `json:"quantity" binding:"required,gt=0"`
}

type ImportStockReq struct {
	WarehouseID int         `json:"warehouse_id" binding:"required,gt=0"`
	Items       []StockItem `json:"items" binding:"required,min=1,dive"`
}

type ExportStockReq struct {
	WarehouseID int         `json:"warehouse_id" binding:"required,gt=0"`
	Items       []StockItem `json:"items" binding:"required,min=1,dive"`
}

type AdjustStockReq struct {
	WarehouseID    int `json:"warehouse_id" binding:"required,gt=0"`
	ProductID      int `json:"product_id" binding:"required,gt=0"`
	ActualQuantity int `json:"actual_quantity" binding:"gte=0"`
}

// UnmarshalJSON keeps zero a valid count while detecting an omitted or null count.
func (req *AdjustStockReq) UnmarshalJSON(data []byte) error {
	type request AdjustStockReq
	payload := struct {
		*request
		ActualQuantity *int `json:"actual_quantity"`
	}{request: (*request)(req)}
	if err := json.Unmarshal(data, &payload); err != nil {
		return err
	}
	if payload.ActualQuantity == nil {
		return errors.New("actual_quantity is required")
	}
	req.ActualQuantity = *payload.ActualQuantity
	return nil
}

type StockChange struct {
	TransactionID    int       `json:"transaction_id"`
	ProductID        int       `json:"product_id"`
	TransactionType  string    `json:"transaction_type"`
	Quantity         int       `json:"quantity"`
	NewStockQuantity int       `json:"new_stock_quantity"`
	CreatedAt        time.Time `json:"created_at"`
}

type StockChangeResponse struct {
	WarehouseID  int           `json:"warehouse_id"`
	PerformedBy  int           `json:"performed_by"`
	Transactions []StockChange `json:"transactions"`
}

type InventoryTxFilter struct {
	WarehouseID     *int   `form:"warehouse_id"`
	ProductID       *int   `form:"product_id"`
	ShipmentID      *int   `form:"shipment_id"`
	PerformedBy     *int   `form:"performed_by"`
	TransactionType string `form:"transaction_type"`
	FromDate        string `form:"from_date"`
	ToDate          string `form:"to_date"`
	Page            int    `form:"page"`
	Limit           int    `form:"limit"`
}

type InventoryTransactionResponse struct {
	TransactionID   int              `json:"transaction_id"`
	Warehouse       WarehouseSummary `json:"warehouse"`
	Product         ProductSummary   `json:"product"`
	ShipmentID      *int             `json:"shipment_id"`
	PerformedBy     int              `json:"performed_by"`
	TransactionType string           `json:"transaction_type"`
	Quantity        int              `json:"quantity"`
	CreatedAt       time.Time        `json:"created_at"`
}
