import assert from 'node:assert/strict'
import test from 'node:test'

const operations = () => import('./warehouseOperations.ts')

test('parcel filtering loads matches on every source page as table rows', async () => {
  const { findParcelsByStatus } = await operations()
  const parcel = (code, status) => ({
    customer: { shipment: {
      trackingCode: code,
      sender: { name: 'Sender', phone: '09123', address: 'Sender address' },
      recipient: { name: 'Recipient', phone: '09876', address: 'Recipient address' },
      createdAt: '2026-12-10T00:00:00Z',
    } },
    operation: status ? { current_status: status } : null,
  })
  const batches = [
    [parcel('A', 'DELIVERED'), parcel('B', 'CREATED')],
    [parcel('C', 'DELIVERED'), parcel('D')],
    [parcel('E', 'DELIVERED')],
  ]
  const requests = []
  const result = await findParcelsByStatus(async page => {
    requests.push(page)
    return { items: batches[page - 1], pagination: { page, limit: 2, total: 5 } }
  }, 'DELIVERED')
  assert.deepEqual(requests, [1, 2, 3])
  assert.deepEqual(result, ['A', 'C', 'E'].map(code => ({
    code, sender: 'Sender', recipient: 'Recipient', createdAt: '2026-12-10T00:00:00Z', status: 'DELIVERED',
  })))
})
test('unregistered parcels are distinct from CREATED operations', async () => {
  const { parcelStatus, nextScanStatuses } = await operations()
  assert.equal(parcelStatus({ operation: null }), 'UNREGISTERED')
  assert.equal(parcelStatus({ operation: { current_status: 'CREATED' } }), 'CREATED')
  assert.deepEqual(nextScanStatuses('CREATED'), ['IN_TRANSIT'])
  assert.deepEqual(nextScanStatuses('IN_TRANSIT'), ['IN_TRANSIT', 'OUT_FOR_DELIVERY', 'RETURNED'])
  assert.deepEqual(nextScanStatuses('OUT_FOR_DELIVERY'), ['DELIVERED', 'DELIVERY_FAILED'])
  assert.deepEqual(nextScanStatuses('DELIVERY_FAILED'), ['OUT_FOR_DELIVERY', 'RETURNED'])
  assert.deepEqual(nextScanStatuses('CANCELLED'), [])
})

test('shipment charges use the canonical payer and collection amount', async () => {
  const { shipmentCharges } = await operations()
  assert.deepEqual(shipmentCharges({
    shippingFee: 25000, shippingPayer: 'RECIPIENT', codAmount: 150000, recipientCollectAmount: 175000,
  }), {
    shippingFee: 25000, payerLabel: 'Người nhận', codAmount: 150000, recipientCollectAmount: 175000,
  })
  assert.equal(shipmentCharges({
    shippingFee: 25000, shippingPayer: 'RECIPIENT', codAmount: 150000, recipientCollectAmount: 0,
  }).recipientCollectAmount, 0)
})

test('shipment charges support snapshots that omit payer, COD or the total', async () => {
  const { shipmentCharges } = await operations()
  assert.deepEqual(shipmentCharges({ shippingFee: 25000 }), {
    shippingFee: 25000, payerLabel: 'Người gửi', codAmount: 0, recipientCollectAmount: 0,
  })
  assert.equal(shipmentCharges({ shippingFee: 25000, shippingPayer: 'RECIPIENT', codAmount: 150000 }).recipientCollectAmount, 175000)
  assert.equal(shipmentCharges({ shippingFee: 25000, shippingPayer: 'SENDER', codAmount: 150000 }).recipientCollectAmount, 150000)
})

test('stock adjustment preserves zero and stock imports preserve all submitted items', async () => {
  const { stockRequest } = await operations()
  assert.deepEqual(stockRequest('adjust', 12, { product_id: 2, actual_quantity: 0 }), {
    warehouse_id: 12, product_id: 2, actual_quantity: 0,
  })
  const items = [{ product_id: 2, quantity: 3 }, { product_id: 5, quantity: 1 }]
  assert.deepEqual(stockRequest('import', 12, { items }), { warehouse_id: 12, items })
  assert.deepEqual(stockRequest('export', 12, { items }), { warehouse_id: 12, items })
})

test('scan retries reuse the request key only for the same payload', async () => {
  const { scanRequest } = await operations()
  const body = { status_code: 'DELIVERY_FAILED', note: '  Không liên hệ được  ' }
  const initial = scanRequest(body, undefined, () => 'first-key')
  assert.deepEqual(initial, { status_code: 'DELIVERY_FAILED', note: 'Không liên hệ được', request_key: 'first-key' })
  assert.deepEqual(scanRequest(body, initial, () => 'second-key'), initial)
  assert.equal(scanRequest({ ...body, note: 'Đổi lý do' }, initial, () => 'second-key').request_key, 'second-key')
})

