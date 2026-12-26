import assert from 'node:assert/strict'
import test from 'node:test'

const client = () => import('../../api/warehouseClient.ts')

test('Warehouse access denials explain the assignment rule in Vietnamese', async () => {
  const { createWarehouseClient } = await client()
  const message = 'Bạn chưa được phân công vào kho xử lý vận đơn này hoặc vận đơn chưa thuộc kho nào.'
  for (const [status, error] of [
    [403, { code: 'ERR_WAREHOUSE_ACCESS_DENIED', message: 'Access denied' }],
    [403, { code: 'ERR_FORBIDDEN', message: 'Warehouse access denied' }],
    [200, { code: 'ERR_WAREHOUSE_ACCESS_DENIED', message: 'Warehouse access denied' }],
  ]) {
    const api = createWarehouseClient('https://example.test', {
      getToken: () => 'staff-token', expire: () => assert.fail('A denial should keep the session'),
    }, async () => {
      const response = { status, data: { success: false, error } }
      if (status === 200) return response
      throw { response }
    })
    await assert.rejects(api.scanTrackingEvent(17, { status_code: 'IN_TRANSIT', request_key: 'scan-1' }), {
      status, code: error.code, message,
    })
  }
})

test('Warehouse client sends the Warehouse URLs, bearer token and Go DTOs', async () => {
  const { createWarehouseClient } = await client()
  const calls = []
  const meta = { page: 2, limit: 10, total_items: 12, total_pages: 2 }
  const warehouse = { warehouse_id: 7, warehouse_name: 'Kho Hà Nội', address: 'Hà Nội', is_drop_off: true }
  const adapter = async config => {
    calls.push([config.method, config.url, config.params, config.data && JSON.parse(config.data), config.headers.get('Authorization')])
    return { data: { success: true, message: 'OK', data: [warehouse], meta } }
  }
  const api = createWarehouseClient('http://example.test:8082/api/v1', {
    getToken: () => 'staff-token', expire: () => assert.fail('Session should remain active'),
  }, adapter)
  assert.deepEqual(await api.listWarehouses({ page: 2, limit: 10 }), { items: [warehouse], meta })
  await api.createWarehouse({ warehouse_name: 'Kho A', address: 'Hà Nội', is_drop_off: false })
  await api.listStaff(7)
  await api.removeStaff(7, 9)
  await api.listCustomerParcels({ q: 'CP-42', page: 1, limit: 10 })
  await api.getCustomerParcel('CP #2')
  await api.listWarehouseInventory(7, { mode: 'pending_receive', search: 'CP-42' })
  await api.listAllWarehouseInventory({ mode: 'stored', page: 1, limit: 10 })
  assert.equal(api.importStock, undefined)
  assert.equal(api.listProducts, undefined)
  await api.listWarehouseEvents(7, { tracking_code: 'CP-42', from_date: '2026-12-01', to_date: '2026-12-16', page: 2 })
  await api.listAllWarehouseEvents({ page: 1, limit: 10 })
  await api.scanTrackingEvent(17, { status_code: 'IN_TRANSIT', request_key: 'scan-1' })
  assert.deepEqual(calls, [
    ['get', '/warehouses', { page: 2, limit: 10 }, undefined, 'Bearer staff-token'],
    ['post', '/warehouses', undefined, { warehouse_name: 'Kho A', address: 'Hà Nội', is_drop_off: false }, 'Bearer staff-token'],
    ['get', '/warehouses/7/staff', undefined, undefined, 'Bearer staff-token'],
    ['delete', '/warehouses/7/staff/9', undefined, undefined, 'Bearer staff-token'],
    ['get', '/customer-parcels', { q: 'CP-42', page: 1, limit: 10 }, undefined, 'Bearer staff-token'],
    ['get', '/customer-parcels/CP%20%232', undefined, undefined, 'Bearer staff-token'],
    ['get', '/warehouses/7/inventory', { mode: 'pending_receive', search: 'CP-42' }, undefined, 'Bearer staff-token'],
    ['get', '/inventory', { mode: 'stored', page: 1, limit: 10 }, undefined, 'Bearer staff-token'],
    ['get', '/warehouses/7/events', { tracking_code: 'CP-42', from_date: '2026-12-01', to_date: '2026-12-16', page: 2 }, undefined, 'Bearer staff-token'],
    ['get', '/warehouse-events', { page: 1, limit: 10 }, undefined, 'Bearer staff-token'],
    ['post', '/shipments/17/tracking-events', undefined, { status_code: 'IN_TRANSIT', request_key: 'scan-1' }, 'Bearer staff-token'],
  ])
})

test('a Warehouse 401 expires the shared session and propagates the Go error', async () => {
  const { createWarehouseClient } = await client()
  let expired = 0
  const api = createWarehouseClient('http://example.test:8082/api/v1', {
    getToken: () => 'expired', expire: () => expired++,
  }, async () => {
    throw { response: { status: 401, data: { success: false, error: { code: 'ERR_UNAUTHORIZED', message: 'Expired' } } } }
  })
  await assert.rejects(api.listWarehouses(), { status: 401, code: 'ERR_UNAUTHORIZED', message: 'Expired' })
  assert.equal(expired, 1)
})

