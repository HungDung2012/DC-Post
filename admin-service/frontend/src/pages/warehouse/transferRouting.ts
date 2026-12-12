import type { WarehouseTransferRequest } from '../../types/warehouse'

export type WarehouseTransferValues = Omit<WarehouseTransferRequest, 'request_key'>

export function warehouseTransferRequest(
  values: WarehouseTransferValues,
  previous?: WarehouseTransferRequest,
  createKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''),
): WarehouseTransferRequest {
  const note = values.note?.trim() || undefined
  if (previous && previous.warehouse_id === values.warehouse_id && previous.note === note) return previous
  return { warehouse_id: values.warehouse_id, note, request_key: createKey() }
}

export function shipperWarehouseActions(status?: string, nextWarehouseID?: number | null, pendingWarehouseID?: number | null) {
  const handover = status === 'PICKED_UP' && pendingWarehouseID == null
  return { handover, lastMile: handover && nextWarehouseID == null }
}

export function shipmentScanStatuses<T extends string>(statuses: T[], nextWarehouseID?: number | null, pendingWarehouseID?: number | null) {
  if (pendingWarehouseID != null) return []
  if (nextWarehouseID == null) return statuses
  return statuses.filter(status => status !== 'OUT_FOR_DELIVERY' && status !== 'DELIVERED' && status !== 'DELIVERY_FAILED')
}
