package dto

import (
	"encoding/json"
	"strings"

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
