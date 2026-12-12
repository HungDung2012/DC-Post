package models

import (
	"time"

	"gorm.io/gorm"
)

type Role struct {
	RoleID   uint   `gorm:"primaryKey;column:role_id" json:"role_id"`
	RoleName string `gorm:"size:100;uniqueIndex;not null" json:"role_name"`
	Users    []User `gorm:"many2many:staff_account_roles;joinForeignKey:RoleID;JoinReferences:UserID" json:"-"`
}

type User struct {
	UserID    uint      `gorm:"primaryKey;column:user_id" json:"user_id"`
	FullName  string    `gorm:"size:255;not null" json:"full_name"`
	Email     string    `gorm:"size:255;uniqueIndex;not null" json:"email"`
	Phone     string    `gorm:"size:30;uniqueIndex:idx_users_phone,where:phone <> ''" json:"phone"`
	Password  string    `gorm:"size:255;not null" json:"-"`
	Address   string    `gorm:"size:500" json:"address"`
	Status    string    `gorm:"size:30;not null;default:active;index" json:"status"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
	Roles     []Role    `gorm:"many2many:staff_account_roles;joinForeignKey:UserID;JoinReferences:RoleID" json:"roles,omitempty"`
}

type Shipper struct {
	ShipperID      uint           `gorm:"primaryKey;column:shipper_id" json:"shipper_id"`
	UserID         uint           `gorm:"uniqueIndex;not null" json:"user_id"`
	Area           string         `gorm:"size:255" json:"area"`
	VehiclePlate   string         `gorm:"size:50" json:"vehicle_plate"`
	IdentityNumber string         `gorm:"size:20;uniqueIndex:idx_shippers_identity,where:identity_number <> ''" json:"identity_number"`
	Notes          string         `gorm:"type:text" json:"notes"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
	DeletedAt      gorm.DeletedAt `gorm:"index" json:"-"`
	User           User           `gorm:"belongsTo:User;foreignKey:UserID;references:UserID" json:"user,omitempty"`
}

// ShipperLocation stores only the latest GPS position for each shipper.
// Historical delivery events remain in shipment_tracking_events.
type ShipperLocation struct {
	LocationID uint       `gorm:"primaryKey;column:location_id" json:"location_id"`
	UserID     uint       `gorm:"uniqueIndex;not null;column:user_id" json:"user_id"`
	Latitude   float64    `gorm:"type:double precision;not null" json:"latitude"`
	Longitude  float64    `gorm:"type:double precision;not null" json:"longitude"`
	AccuracyM  *float64   `gorm:"type:double precision" json:"accuracy_m,omitempty"`
	SpeedMPS   *float64   `gorm:"type:double precision" json:"speed_mps,omitempty"`
	HeadingDeg *float64   `gorm:"type:double precision" json:"heading_deg,omitempty"`
	RecordedAt time.Time  `gorm:"not null;index" json:"recorded_at"`
	ReceivedAt time.Time  `gorm:"not null;index" json:"received_at"`
	IsSharing  bool       `gorm:"not null;default:true;index" json:"is_sharing"`
	StoppedAt  *time.Time `json:"stopped_at,omitempty"`
}

func (ShipperLocation) TableName() string { return "shipper_locations" }

func (User) TableName() string { return "staff_accounts" }
func (Role) TableName() string { return "staff_roles" }
