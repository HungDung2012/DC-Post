import type {
  AdjustStockReq, CustomerParcel, CustomerParcelPage, CustomerShipment, ImportStockReq, ScanTrackingEventReq, StockItem,
} from '../../types/warehouse'

export function parcelStatus(parcel: Pick<CustomerParcel, 'operation'>) {
  return parcel.operation?.current_status ?? 'UNREGISTERED'
}

export function parcelListRow(parcel: CustomerParcel) {
  const shipment = parcel.customer.shipment
  return {
    code: shipment.trackingCode,
    sender: shipment.sender.name,
    recipient: shipment.recipient.name,
    createdAt: shipment.createdAt,
    status: parcelStatus(parcel),
  }
}

export type ParcelListRow = ReturnType<typeof parcelListRow>

export function shipmentCharges({
  shippingFee, shippingPayer, codAmount = 0, recipientCollectAmount,
}: Pick<CustomerShipment, 'shippingFee' | 'shippingPayer' | 'codAmount' | 'recipientCollectAmount'>) {
  const recipientPays = shippingPayer === 'RECIPIENT'
  return {
    shippingFee,
    payerLabel: recipientPays ? 'Người nhận' : 'Người gửi',
    codAmount,
    recipientCollectAmount: recipientCollectAmount ?? (recipientPays ? shippingFee : 0) + codAmount,
  }
}

export async function findParcelsByStatus(
  loadPage: (page: number) => Promise<CustomerParcelPage>,
  status: string,
): Promise<ParcelListRow[]> {
  const rows: ParcelListRow[] = []
  for (let page = 1; ; page += 1) {
    const batch = await loadPage(page)
    for (const parcel of batch.items) {
      if (parcelStatus(parcel) === status) rows.push(parcelListRow(parcel))
    }
    if (page * batch.pagination.limit >= batch.pagination.total || batch.items.length === 0) return rows
  }
}
const scanTransitions: Record<string, string[]> = {
  CREATED: ['IN_TRANSIT'],
  IN_TRANSIT: ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'RETURNED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'DELIVERY_FAILED'],
  DELIVERY_FAILED: ['OUT_FOR_DELIVERY', 'RETURNED'],
}

export const nextScanStatuses = (status: string) => scanTransitions[status] ?? []

export type StockMode = 'import' | 'export' | 'adjust'
type Count = Omit<AdjustStockReq, 'warehouse_id'>
type StockItems = { items: StockItem[] }

export function stockRequest(mode: 'adjust', warehouse_id: number, values: Count): AdjustStockReq
export function stockRequest(mode: 'import' | 'export', warehouse_id: number, values: StockItems): ImportStockReq
export function stockRequest(mode: StockMode, warehouse_id: number, values: Count | StockItems) {
  return mode === 'adjust' ? { warehouse_id, ...(values as Count) } : { warehouse_id, items: (values as StockItems).items }
}

export function scanRequest(
  values: Omit<ScanTrackingEventReq, 'request_key'>,
  previous: ScanTrackingEventReq | undefined,
  createKey: () => string,
): ScanTrackingEventReq {
  const body = {
    status_code: values.status_code,
    ...(values.from_warehouse_id === undefined ? {} : { from_warehouse_id: values.from_warehouse_id }),
    ...(values.warehouse_id === undefined ? {} : { warehouse_id: values.warehouse_id }),
    ...(values.note?.trim() ? { note: values.note.trim() } : {}),
  }
  const samePayload = previous
    && body.status_code === previous.status_code
    && body.from_warehouse_id === previous.from_warehouse_id
    && body.warehouse_id === previous.warehouse_id
    && body.note === previous.note
  return { ...body, request_key: samePayload ? previous.request_key : createKey() }
}

