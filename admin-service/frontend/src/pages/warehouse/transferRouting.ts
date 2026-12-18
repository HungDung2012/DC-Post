import type { ShipmentOperation, WarehouseTransferRequest } from '../../types/warehouse'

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

function atDestination(current?: number | null, destination?: number | null, next?: number | null) {
  return current != null && current === destination && next == null
}

export function warehouseRouteActions(operation: ShipmentOperation, pickupMethod?: string, dropOffWarehouseId?: number | null) {
  const { current_status: status, current_warehouse_id: current, destination_warehouse_id: destination,
    next_warehouse_id: next, pending_receive_warehouse_id: pending } = operation
  const arrived = atDestination(current, destination, next)
  const canPlanRoute = ['CREATED', 'IN_TRANSIT'].includes(status) && pending == null && !arrived
  const blocked = ['DELIVERED', 'RETURNED', 'CANCELLED', 'OUT_FOR_DELIVERY'].includes(status)
  const canReceive = !blocked && (pending != null || (status === 'CREATED' && pickupMethod === 'DROP_OFF'))
  const lockedReceiveWarehouseId = canReceive ? pending ?? dropOffWarehouseId ?? current ?? null : null

  let statusNote = 'Chờ Shipper bàn giao trước khi tiếp nhận.'
  if (blocked) statusNote = status === 'OUT_FOR_DELIVERY' ? 'Đang giao đến người nhận.' : 'Vận đơn đã kết thúc.'
  else if (pending != null) statusNote = 'Chờ tiếp nhận tại kho #' + pending
  else if (canReceive) statusNote = 'Tiếp nhận tại kho gửi hàng đã đăng ký.'
  else if (status === 'DELIVERY_FAILED') statusNote = 'Chờ Shipper bàn giao hàng giao thất bại.'
  else if (arrived) statusNote = 'Đã đến kho đích. Chuyển sang giao cho người nhận.'
  return { canPlanRoute, canReceive, lockedReceiveWarehouseId, statusNote }
}

export function shipperWarehouseActions(
  status?: string, nextWarehouseID?: number | null, pendingWarehouseID?: number | null,
  currentWarehouseID?: number | null, destinationWarehouseID?: number | null,
) {
  const available = pendingWarehouseID == null
  const pickedUp = available && status === 'PICKED_UP'
  const failed = available && (status === 'DELIVERY_FAILED' || status === 'FAILED')
  return {
    handover: failed || (pickedUp && !atDestination(currentWarehouseID, destinationWarehouseID, nextWarehouseID)),
    lastMile: pickedUp && nextWarehouseID == null,
  }
}

export function shipmentScanStatuses<T extends string>(statuses: T[], nextWarehouseID?: number | null, pendingWarehouseID?: number | null) {
  if (pendingWarehouseID != null) return []
  if (nextWarehouseID == null) return statuses
  return statuses.filter(status => status !== 'OUT_FOR_DELIVERY' && status !== 'DELIVERED' && status !== 'DELIVERY_FAILED')
}
