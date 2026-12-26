import assert from 'node:assert/strict'
import test from 'node:test'
import axios from 'axios'

test('assignment actions use Warehouse routes, the shared JWT, and the manual shipper body', async () => {
  const { createWarehouseClient } = await import('../api/warehouseClient.ts')
  const calls = []
  const api = createWarehouseClient('http://warehouse.test/api/v1', {
    getToken: () => 'staff-token', expire: () => assert.fail('Session should remain active'),
  }, async config => {
    calls.push([config.method, config.url, config.params, config.data && JSON.parse(config.data), config.headers.get('Authorization')])
    const data = config.method === 'get' ? { items: [], pagination: { page: 1, limit: 100, total: 0 } } :
      { assignment_status: config.method === 'post' ? 'MANUAL_REQUIRED' : 'ACCEPTED' }
    return { data: { success: true, message: 'OK', data } }
  })
  await api.listCustomerParcels({ page: 1, limit: 100, status: 'CREATED', assignment_status: 'MANUAL_REQUIRED' })
  assert.equal((await api.autoAssignCustomerParcel('CP #7')).assignment_status, 'MANUAL_REQUIRED')
  assert.equal((await api.manualAssignCustomerParcel('CP #7', 42)).assignment_status, 'ACCEPTED')
  assert.deepEqual(calls, [
    ['get', '/customer-parcels', { page: 1, limit: 100, status: 'CREATED', assignment_status: 'MANUAL_REQUIRED' }, undefined, 'Bearer staff-token'],
    ['post', '/customer-parcels/CP%20%237/auto-assign', undefined, undefined, 'Bearer staff-token'],
    ['put', '/customer-parcels/CP%20%237/shipper', undefined, { shipper_user_id: 42 }, 'Bearer staff-token'],
  ])
})

test('shipper responses use the shipment ID and send an optional trimmed decline reason', async () => {
  const { respondToShipperOffer } = await import('../api/shipperOffers.ts')
  const calls = []
  const client = axios.create({ adapter: async config => {
    calls.push([config.method, config.url, config.data && JSON.parse(config.data)])
    return { data: { message: config.url.endsWith('/accept') ? 'Đã chấp nhận đơn hàng' : 'Đã từ chối đơn hàng' } }
  } })
  assert.equal(await respondToShipperOffer(client, 51, 'accept'), 'Đã chấp nhận đơn hàng')
  assert.equal(await respondToShipperOffer(client, 52, 'decline', ' Ngoài khu vực '), 'Đã từ chối đơn hàng')
  await respondToShipperOffer(client, 53, 'decline')
  assert.deepEqual(calls, [
    ['post', '/shipper/orders/51/accept', undefined],
    ['post', '/shipper/orders/52/decline', { reason: 'Ngoài khu vực' }],
    ['post', '/shipper/orders/53/decline', {}],
  ])
})
