package models

import (
	"time"

	"gorm.io/gorm"
)

type Role struct {
	RoleID   uint   `gorm:"primaryKey;column:role_id" json:"role_id"`
	RoleName string `gorm:"size:100;uniqueIndex;not null" json:"role_name"`
	Users    []User `gorm:"many2many:user_roles;joinForeignKey:RoleID;JoinReferences:UserID" json:"-"`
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
	Roles     []Role    `gorm:"many2many:user_roles;joinForeignKey:UserID;JoinReferences:RoleID" json:"roles,omitempty"`
}

type Shop struct {
	ShopID    uint      `gorm:"primaryKey;column:shop_id" json:"shop_id"`
	UserID    uint      `gorm:"uniqueIndex;not null" json:"user_id"`
	ShopName  string    `gorm:"size:255;not null" json:"shop_name"`
	OwnerName string    `gorm:"size:255" json:"owner_name"`
	Notes     string    `gorm:"type:text" json:"notes"`
	CreatedAt time.Time `json:"created_at"`
	UpdatedAt time.Time `json:"updated_at"`
	User      User      `gorm:"belongsTo:User;foreignKey:UserID;references:UserID" json:"user,omitempty"`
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

type Warehouse struct {
	WarehouseID   uint      `gorm:"primaryKey;column:warehouse_id" json:"warehouse_id"`
	WarehouseName string    `gorm:"size:255;not null" json:"warehouse_name"`
	Address       string    `gorm:"size:500;not null" json:"address"`
	Phone         string    `gorm:"size:30" json:"phone"`
	Area          string    `gorm:"size:255" json:"area"`
	Status        string    `gorm:"size:30;not null;default:active" json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

type WarehouseStaff struct {
	WarehouseID uint      `gorm:"primaryKey;autoIncrement:false" json:"warehouse_id"`
	UserID      uint      `gorm:"primaryKey;autoIncrement:false" json:"user_id"`
	Warehouse   Warehouse `gorm:"belongsTo:Warehouse;foreignKey:WarehouseID;references:WarehouseID" json:"-"`
	User        User      `gorm:"belongsTo:User;foreignKey:UserID;references:UserID" json:"-"`
}

func (WarehouseStaff) TableName() string { return "warehouse_staff" }

type OrderStatus struct {
	StatusID   uint   `gorm:"primaryKey;column:status_id" json:"status_id"`
	StatusCode string `gorm:"size:100;uniqueIndex;not null" json:"status_code"`
	StatusName string `gorm:"size:255;not null" json:"status_name"`
}

type ShipmentStatus struct {
	StatusID   uint   `gorm:"primaryKey;column:status_id" json:"status_id"`
	StatusCode string `gorm:"size:100;uniqueIndex;not null" json:"status_code"`
	StatusName string `gorm:"size:255;not null" json:"status_name"`
}

type Order struct {
	OrderID         uint        `gorm:"primaryKey;column:order_id" json:"order_id"`
	SenderName      string      `gorm:"size:255" json:"sender_name"`
	SenderPhone     string      `gorm:"size:30" json:"sender_phone"`
	SenderAddress   string      `gorm:"size:500" json:"sender_address"`
	ReceiverName    string      `gorm:"size:255" json:"receiver_name"`
	ReceiverPhone   string      `gorm:"size:30" json:"receiver_phone"`
	ReceiverAddress string      `gorm:"size:500" json:"receiver_address"`
	Area            string      `gorm:"size:255" json:"area"`
	Goods           string      `gorm:"size:255" json:"goods"`
	Weight          float64     `gorm:"type:numeric(12,3)" json:"weight"`
	Note            string      `gorm:"type:text" json:"note"`
	OrderCode       string      `gorm:"size:255;uniqueIndex;not null" json:"order_code"`
	CustomerID      uint        `gorm:"not null;index" json:"customer_id"`
	StatusID        uint        `gorm:"not null;index" json:"status_id"`
	TotalAmount     float64     `gorm:"type:numeric(15,2);not null;default:0" json:"total_amount"`
	PaymentMethod   string      `gorm:"size:100" json:"payment_method"`
	CreatedAt       time.Time   `json:"created_at"`
	Customer        User        `gorm:"belongsTo:User;foreignKey:CustomerID;references:UserID" json:"customer,omitempty"`
	Status          OrderStatus `gorm:"belongsTo:OrderStatus;foreignKey:StatusID;references:StatusID" json:"status,omitempty"`
	Shipment        Shipment    `gorm:"foreignKey:OrderID;references:OrderID" json:"shipment,omitempty"`
}
type OrderItem struct {
	OrderItemID uint    `gorm:"primaryKey" json:"order_item_id"`
	OrderID     uint    `gorm:"index;not null" json:"order_id"`
	ProductID   uint    `gorm:"index" json:"product_id"`
	ItemName    string  `gorm:"size:255" json:"item_name"`
	Quantity    int     `gorm:"not null" json:"quantity"`
	UnitPrice   float64 `gorm:"type:numeric(15,2)" json:"unit_price"`
	Product     Product `gorm:"belongsTo:Product;foreignKey:ProductID;references:ProductID" json:"-"`
}

func (OrderItem) TableName() string { return "order_items" }

type Shipment struct {
	ShipmentID         uint           `gorm:"primaryKey;column:shipment_id" json:"shipment_id"`
	OrderID            uint           `gorm:"uniqueIndex;not null" json:"order_id"`
	TrackingCode       string         `gorm:"size:255;uniqueIndex;not null" json:"tracking_code"`
	ShipperID          *uint          `gorm:"index" json:"shipper_id"`
	StatusID           uint           `gorm:"index" json:"status_id"`
	CurrentWarehouseID *uint          `gorm:"index" json:"current_warehouse_id"`
	CODAmount          float64        `gorm:"type:numeric(15,2);default:0" json:"cod_amount"`
	DeliveredAt        *time.Time     `json:"delivered_at"`
	Status             ShipmentStatus `gorm:"belongsTo:ShipmentStatus;foreignKey:StatusID;references:StatusID" json:"status,omitempty"`
	Shipper            User           `gorm:"belongsTo:User;foreignKey:ShipperID;references:UserID" json:"shipper,omitempty"`
	CurrentWarehouse   Warehouse      `gorm:"belongsTo:Warehouse;foreignKey:CurrentWarehouseID;references:WarehouseID" json:"current_warehouse,omitempty"`
}
type Payment struct {
	PaymentID       uint       `gorm:"primaryKey" json:"payment_id"`
	OrderID         uint       `gorm:"index;not null" json:"order_id"`
	Amount          float64    `gorm:"type:numeric(15,2)" json:"amount"`
	PaymentMethod   string     `gorm:"size:255" json:"payment_method"`
	PaymentStatus   string     `gorm:"size:100" json:"payment_status"`
	TransactionCode string     `gorm:"size:255" json:"transaction_code"`
	PaidAt          *time.Time `json:"paid_at"`
	Order           Order      `gorm:"belongsTo:Order;foreignKey:OrderID;references:OrderID" json:"-"`
}
type Refund struct {
	RefundID     uint      `gorm:"primaryKey" json:"refund_id"`
	PaymentID    uint      `gorm:"index;not null" json:"payment_id"`
	RefundAmount float64   `gorm:"type:numeric(15,2)" json:"refund_amount"`
	RefundStatus string    `gorm:"size:255" json:"refund_status"`
	CreatedAt    time.Time `json:"created_at"`
	Payment      Payment   `gorm:"belongsTo:Payment;foreignKey:PaymentID;references:PaymentID" json:"-"`
}
type OrderStatusHistory struct {
	HistoryID   uint        `gorm:"primaryKey" json:"history_id"`
	OrderID     uint        `gorm:"index;not null" json:"order_id"`
	OldStatusID *uint       `json:"old_status_id"`
	NewStatusID uint        `gorm:"not null" json:"new_status_id"`
	ChangedBy   *uint       `json:"changed_by"`
	ChangedAt   time.Time   `json:"changed_at"`
	Note        string      `gorm:"type:text" json:"note"`
	Order       Order       `gorm:"belongsTo:Order;foreignKey:OrderID;references:OrderID" json:"-"`
	OldStatus   OrderStatus `gorm:"belongsTo:OrderStatus;foreignKey:OldStatusID;references:StatusID" json:"-"`
	NewStatus   OrderStatus `gorm:"belongsTo:OrderStatus;foreignKey:NewStatusID;references:StatusID" json:"new_status"`
	Changer     User        `gorm:"belongsTo:User;foreignKey:ChangedBy;references:UserID" json:"changer"`
}

func (OrderStatusHistory) TableName() string { return "order_status_history" }

type Product struct {
	ProductID   uint    `gorm:"primaryKey" json:"product_id"`
	ProductCode string  `gorm:"size:255;uniqueIndex" json:"product_code"`
	ProductName string  `gorm:"size:255;not null" json:"product_name"`
	UnitPrice   float64 `gorm:"type:numeric(15,2)" json:"unit_price"`
}
type Inventory struct {
	InventoryID      uint      `gorm:"primaryKey" json:"inventory_id"`
	WarehouseID      uint      `gorm:"index;not null" json:"warehouse_id"`
	ProductID        uint      `gorm:"index;not null" json:"product_id"`
	Quantity         int       `gorm:"not null;default:0" json:"quantity"`
	ReservedQuantity int       `gorm:"not null;default:0" json:"reserved_quantity"`
	Warehouse        Warehouse `gorm:"belongsTo:Warehouse;foreignKey:WarehouseID;references:WarehouseID" json:"-"`
	Product          Product   `gorm:"belongsTo:Product;foreignKey:ProductID;references:ProductID" json:"-"`
}

func (Inventory) TableName() string { return "inventory" }

type ShipmentItem struct {
	ShipmentItemID uint      `gorm:"primaryKey" json:"shipment_item_id"`
	ShipmentID     uint      `gorm:"index;not null" json:"shipment_id"`
	OrderItemID    uint      `gorm:"index;not null" json:"order_item_id"`
	Quantity       int       `json:"quantity"`
	Shipment       Shipment  `gorm:"belongsTo:Shipment;foreignKey:ShipmentID;references:ShipmentID" json:"-"`
	OrderItem      OrderItem `gorm:"belongsTo:OrderItem;foreignKey:OrderItemID;references:OrderItemID" json:"-"`
}

func (ShipmentItem) TableName() string { return "shipment_items" }

type ShipmentTrackingEvent struct {
	EventID         uint           `gorm:"primaryKey" json:"event_id"`
	ShipmentID      uint           `gorm:"index;not null" json:"shipment_id"`
	StatusID        uint           `json:"status_id"`
	WarehouseID     *uint          `json:"warehouse_id"`
	ScannedBy       *uint          `json:"scanned_by"`
	FromWarehouseID *uint          `json:"from_warehouse_id"`
	ScannedAt       time.Time      `json:"scanned_at"`
	Note            string         `gorm:"type:text" json:"note"`
	Shipment        Shipment       `gorm:"belongsTo:Shipment;foreignKey:ShipmentID;references:ShipmentID" json:"-"`
	Status          ShipmentStatus `gorm:"belongsTo:ShipmentStatus;foreignKey:StatusID;references:StatusID" json:"-"`
	Warehouse       Warehouse      `gorm:"belongsTo:Warehouse;foreignKey:WarehouseID;references:WarehouseID" json:"-"`
	FromWarehouse   Warehouse      `gorm:"belongsTo:Warehouse;foreignKey:FromWarehouseID;references:WarehouseID" json:"-"`
	Scanner         User           `gorm:"belongsTo:User;foreignKey:ScannedBy;references:UserID" json:"-"`
}

func (ShipmentTrackingEvent) TableName() string { return "shipment_tracking_events" }

type InventoryTransaction struct {
	TransactionID   uint      `gorm:"primaryKey" json:"transaction_id"`
	ProductID       uint      `json:"product_id"`
	WarehouseID     uint      `json:"warehouse_id"`
	ShipmentID      *uint     `json:"shipment_id"`
	PerformedBy     *uint     `json:"performed_by"`
	TransactionType string    `gorm:"size:255" json:"transaction_type"`
	Quantity        int       `json:"quantity"`
	CreatedAt       time.Time `json:"created_at"`
	Product         Product   `gorm:"belongsTo:Product;foreignKey:ProductID;references:ProductID" json:"-"`
	Warehouse       Warehouse `gorm:"belongsTo:Warehouse;foreignKey:WarehouseID;references:WarehouseID" json:"-"`
	Shipment        Shipment  `gorm:"belongsTo:Shipment;foreignKey:ShipmentID;references:ShipmentID" json:"-"`
	Performer       User      `gorm:"belongsTo:User;foreignKey:PerformedBy;references:UserID" json:"-"`
}

func (InventoryTransaction) TableName() string { return "inventory_transactions" }

// ShipperLocation stores only the latest GPS position for each shipper.
// Historical delivery events remain in shipment_tracking_events.
type ShipperLocation struct {
	LocationID uint      `gorm:"primaryKey;column:location_id" json:"location_id"`
	UserID     uint      `gorm:"uniqueIndex;not null;column:user_id" json:"user_id"`
	Latitude   float64   `gorm:"type:double precision;not null" json:"latitude"`
	Longitude  float64   `gorm:"type:double precision;not null" json:"longitude"`
	AccuracyM  *float64  `gorm:"type:double precision" json:"accuracy_m,omitempty"`
	SpeedMPS   *float64  `gorm:"type:double precision" json:"speed_mps,omitempty"`
	HeadingDeg *float64  `gorm:"type:double precision" json:"heading_deg,omitempty"`
	RecordedAt time.Time `gorm:"not null;index" json:"recorded_at"`
	ReceivedAt time.Time `gorm:"not null;index" json:"received_at"`
}

func (ShipperLocation) TableName() string { return "shipper_locations" }
