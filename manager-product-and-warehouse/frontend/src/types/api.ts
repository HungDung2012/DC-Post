export interface PaginationMeta {
  page: number
  limit: number
  total_items: number
  total_pages: number
}

export interface ApiSuccess<T> {
  success: true
  message: string
  data: T
  meta?: PaginationMeta
}

export interface ApiError {
  success: false
  error: {
    code: string
    message: string
    details?: unknown
  }
}

export type PaginatedSuccess<T> = ApiSuccess<T[]> & { meta: PaginationMeta }

export interface HealthResponse {
  status: 'ok'
}

export interface PageQuery {
  page?: number
  limit?: number
}

export interface DateRangeQuery {
  from_date?: string
  to_date?: string
}

export interface CreateProductReq extends UpdateProductReq {
  product_code: string
}

export interface UpdateProductReq {
  product_name: string
  unit_price: number
}

export interface ProductListQuery extends PageQuery {
  search?: string
}

export interface ProductSummary {
  product_id: number
  product_code: string
  product_name: string
}

export interface Product extends ProductSummary {
  unit_price: number
}

export interface WarehouseReq {
  warehouse_name: string
  address: string
}

export type WarehouseListQuery = PageQuery

export interface AssignStaffReq {
  user_id: number
}

export interface WarehouseSummary {
  warehouse_id: number
  warehouse_name: string
}

export interface Warehouse extends WarehouseSummary {
  address: string
}

export interface InventoryListQuery extends PageQuery {
  search?: string
  low_stock?: boolean
}

export interface Inventory extends WarehouseSummary {
  inventory_id: number
  product: Product
  quantity: number
  reserved_quantity: number
  available_quantity: number
}

export interface StockItem {
  product_id: number
  quantity: number
}

export interface ImportStockReq {
  warehouse_id: number
  items: StockItem[]
}

export type ExportStockReq = ImportStockReq

export interface AdjustStockReq {
  warehouse_id: number
  product_id: number
  actual_quantity: number
}

export interface StockChange {
  transaction_id: number
  product_id: number
  transaction_type: string
  quantity: number
  new_stock_quantity: number
  created_at: string
}

export interface StockChangeResponse {
  warehouse_id: number
  performed_by: number
  transactions: StockChange[]
}

export interface InventoryTxFilter extends PageQuery, DateRangeQuery {
  warehouse_id?: number
  product_id?: number
  shipment_id?: number
  performed_by?: number
  transaction_type?: string
}

export interface InventoryTransaction {
  transaction_id: number
  warehouse: WarehouseSummary
  product: ProductSummary
  shipment_id: number | null
  performed_by: number
  transaction_type: string
  quantity: number
  created_at: string
}

export interface CustomerContact {
  name: string
  phone: string
  address: string
}

export interface CustomerShipment {
  shipmentId: number
  trackingCode: string
  sender: CustomerContact
  recipient: CustomerContact
  parcel: { weightKg: number; lengthCm: number; widthCm: number; heightCm: number }
  items: Array<{ itemId: number; name: string; category: string; quantity: number; declaredValue: number; note: string | null }>
  shippingFee: number
  paymentMethod: string
  pickupMethod: string
  dropOffWarehouseId: number | null
  creationChannel: string
  note: string | null
  createdAt: string
  syncStatus: string
  cancellationStatus: string
  cancelReason: string | null
  cancelledAt: string | null
}

export interface ShipmentOperation {
  shipment_id: number
  tracking_code: string
  status_id: number
  current_status: string
  current_warehouse_id: number | null
  shipper_id: number | null
  delivered_at: string | null
  created_at: string
  updated_at: string
}

export interface CustomerParcel {
  customer: { customerId: number | null; shipment: CustomerShipment }
  operation: ShipmentOperation | null
}

export interface CustomerParcelPage {
  items: CustomerParcel[]
  pagination: { page: number; limit: number; total: number }
}

export interface CustomerParcelQuery extends PageQuery {
  q?: string
}

export interface ScanTrackingEventReq {
  status_code: string
  note?: string
  request_key?: string
  from_warehouse_id?: number | null
  warehouse_id?: number | null
}

export interface ShipmentTrackingResponse {
  shipment_id: number
  tracking_code: string
  current_status: string
  current_warehouse: WarehouseSummary | null
  delivered_at: string | null
  events: ShipmentTrackingEvent[]
}

export interface PublicShipmentTrackingResponse {
  tracking_code: string
  current_status: string
  current_status_name: string
  updated_at: string
  delivered_at: string | null
  current_warehouse: { warehouse_name: string; address: string } | null
  events: Array<{ status_code: string; status_name: string; area: string; occurred_at: string }>
}

export interface ShipmentTrackingEvent {
  event_id: number
  status_code: string
  status_name: string
  from_warehouse_id: number | null
  warehouse_id: number | null
  scanned_by: number
  scanned_at: string
  note?: string | null
}

export type ProductResponse = Product
export type WarehouseResponse = Warehouse
export type InventoryResponse = Inventory
export type InventoryTransactionResponse = InventoryTransaction
export type TrackingEventResponse = ShipmentTrackingEvent
