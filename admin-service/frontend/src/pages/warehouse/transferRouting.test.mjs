import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

test('Staff route planning and receipt use Warehouse commands and the bearer token', async () => {
  const { createWarehouseClient } = await import('../../api/warehouseClient.ts')
  const calls = []
  const operation = { shipment_id: 51, next_warehouse_id: 14 }
  const client = createWarehouseClient('http://example.test/api/v1', {
    getToken: () => 'staff-token', expire: () => assert.fail('Session should remain active'),
  }, async config => {
    calls.push([config.method, config.url, config.data && JSON.parse(config.data), config.headers.get('Authorization')])
    return { status: 200, data: { success: true, message: 'OK', data: operation } }
  })
  const receipt = { warehouse_id: 12, note: 'Kiện nguyên vẹn', request_key: 'receive-51' }
  assert.deepEqual(await client.planShipmentRoute(51), operation)
  assert.deepEqual(await client.receiveShipmentAtWarehouse(51, receipt), operation)
  assert.deepEqual(calls, [
    ['post', '/shipments/51/plan-route', undefined, 'Bearer staff-token'],
    ['post', '/shipments/51/receive-warehouse', receipt, 'Bearer staff-token'],
  ])
})

test('Shipper warehouse lookup and handover go through the Admin API', async () => {
  const { createShipperWarehouseClient } = await import('../../api/warehouseClient.ts')
  const calls = []
  const warehouses = [{ warehouse_id: 12, warehouse_name: 'Kho trung chuyển' }]
  const client = createShipperWarehouseClient({
    async get(url, config) {
      calls.push(['get', url, config?.signal])
      return { data: { data: warehouses } }
    },
    async post(url, body) {
      calls.push(['post', url, body])
      return { data: { data: { shipment_id: 51, pending_receive_warehouse_id: 12 } } }
    },
  })
  const signal = new AbortController().signal
  const handover = { warehouse_id: 12, request_key: 'handover-51' }
  assert.deepEqual(await client.listWarehouses(signal), warehouses)
  assert.deepEqual(await client.handoverToWarehouse(51, handover), { shipment_id: 51, pending_receive_warehouse_id: 12 })
  assert.deepEqual(calls, [
    ['get', '/shipper/warehouses', signal],
    ['post', '/shipper/orders/51/handover-warehouse', handover],
  ])
})

test('A pending receipt blocks shipper actions and the last mile opens after the final warehouse', async () => {
  const { shipperWarehouseActions } = await import('./transferRouting.ts')
  assert.deepEqual(shipperWarehouseActions('PICKED_UP', 12, undefined), { handover: true, lastMile: false })
  assert.deepEqual(shipperWarehouseActions('PICKED_UP', 12, 12), { handover: false, lastMile: false })
  assert.deepEqual(shipperWarehouseActions('PICKED_UP', null, null), { handover: true, lastMile: true })
  for (const status of ['PENDING_PICKUP', 'DELIVERING', 'DELIVERED', 'RETURNED', 'CANCELLED']) {
    assert.deepEqual(shipperWarehouseActions(status, null, null), { handover: false, lastMile: false })
  }
})

test('Warehouse movement retries reuse the request key for the same target and note', async () => {
  const { warehouseTransferRequest } = await import('./transferRouting.ts')
  let keys = 0
  const createKey = () => `transfer-${++keys}`
  const first = warehouseTransferRequest({ warehouse_id: 12, note: '  Đã nhận  ' }, undefined, createKey)
  assert.deepEqual(first, { warehouse_id: 12, note: 'Đã nhận', request_key: 'transfer-1' })
  assert.deepEqual(warehouseTransferRequest({ warehouse_id: 12, note: 'Đã nhận' }, first, createKey), first)
  assert.equal(warehouseTransferRequest({ warehouse_id: 13, note: 'Đã nhận' }, first, createKey).request_key, 'transfer-2')
})

test('Staff scans cannot bypass a planned transfer or outstanding receipt', async () => {
  const { shipmentScanStatuses } = await import('./transferRouting.ts')
  const statuses = ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'RETURNED']
  assert.deepEqual(shipmentScanStatuses(statuses, 12, null), ['IN_TRANSIT', 'RETURNED'])
  assert.deepEqual(shipmentScanStatuses(statuses, 12, 12), [])
  assert.deepEqual(shipmentScanStatuses(statuses, null, null), statuses)
})

test('Unified portal exposes warehouse topology, the receipt dialog and handover feedback', async () => {
  const [warehouses, parcels, shipper] = await Promise.all(
    ['./WarehousesPage.tsx', './ParcelsPage.tsx', '../ShipperOrders.tsx'].map(path => readFile(new URL(path, import.meta.url), 'utf8')),
  )
  for (const label of ['Loại kho', 'Mã khu vực', 'Kho trung chuyển cấp trên']) assert.ok(warehouses.includes(label), label)
  for (const label of ['Tuyến trung chuyển kho', 'Tính tuyến trung chuyển', 'Tiếp nhận vào kho', 'Chờ tiếp nhận tại']) {
    assert.ok(parcels.includes(label), label)
  }
  for (const label of ['Giao đến kho', 'chờ kho tiếp nhận', 'Bắt đầu giao người nhận']) assert.ok(shipper.includes(label), label)
})

test('Warehouse route and receipt depend on intake, handover and final destination', async () => {
  const { warehouseRouteActions } = await import('./transferRouting.ts')
  assert.equal(typeof warehouseRouteActions, 'function')
  const created = { current_status: 'CREATED', current_warehouse_id: 1 }
  const transit = { ...created, current_status: 'IN_TRANSIT', destination_warehouse_id: 3 }
  const pending = { ...transit, pending_receive_warehouse_id: 2 }
  const destination = { ...transit, current_warehouse_id: 3 }
  for (const [op, method, dropOff, plan, receive, target] of [
    [created, 'HOME_PICKUP', null, true, false, null],
    [created, 'DROP_OFF', 2, true, true, 2],
    [created, 'DROP_OFF', null, true, true, 1],
    [{ current_status: 'CREATED' }, 'DROP_OFF', null, true, true, null],
    [transit, 'DROP_OFF', 1, true, false, null],
    [pending, 'DROP_OFF', 1, false, true, 2],
    [{ ...pending, current_status: 'DELIVERY_FAILED' }, 'HOME_PICKUP', null, false, true, 2],
    [{ ...transit, current_status: 'DELIVERY_FAILED' }, 'HOME_PICKUP', null, false, false, null],
    [destination, 'HOME_PICKUP', null, false, false, null],
    [{ ...destination, next_warehouse_id: 4 }, 'HOME_PICKUP', null, true, false, null],
    ...['DELIVERED', 'RETURNED', 'CANCELLED', 'OUT_FOR_DELIVERY'].flatMap(current_status =>
      [pending, transit].map(op => [{ ...op, current_status }, 'DROP_OFF', 1, false, false, null])),
  ]) {
    const { statusNote, ...actions } = warehouseRouteActions(op, method, dropOff)
    assert.deepEqual(actions, { canPlanRoute: plan, canReceive: receive, lockedReceiveWarehouseId: target }, JSON.stringify(op))
    assert.ok(statusNote.trim())
  }
})

test('Shippers start last mile at destination and can hand back failed deliveries', async () => {
  const { shipperWarehouseActions } = await import('./transferRouting.ts')
  assert.deepEqual(shipperWarehouseActions('PICKED_UP', null, null, 3, 3), { handover: false, lastMile: true })
  assert.deepEqual(shipperWarehouseActions('PICKED_UP', 2, null, 3, 3), { handover: true, lastMile: false })
  for (const code of ['DELIVERY_FAILED', 'FAILED']) {
    assert.deepEqual(shipperWarehouseActions(code, null, null, 3, 3), { handover: true, lastMile: false })
    assert.deepEqual(shipperWarehouseActions(code, null, 3, 3, 3), { handover: false, lastMile: false })
  }
})
