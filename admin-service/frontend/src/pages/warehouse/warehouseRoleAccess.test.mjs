import assert from 'node:assert/strict'
import test from 'node:test'

const account = (...names) => ({ roles: names.map(role_name => ({ role_name })) })
const roles = () => import('../../auth/roles.ts')

test('supported accounts land on their role home, with Admin taking precedence', async () => {
  const { canUseSystem, getHomeRoute } = await roles()
  for (const [names, route] of [
    [['Admin'], '/'],
    [['Admin', 'WarehouseStaff', 'Shipper'], '/'],
    [['WarehouseStaff'], '/warehouse'],
    [['WarehouseStaff', 'Shipper'], '/warehouse'],
    [['Shipper'], '/delivery'],
    [['Customer'], '/login'],
    [[], '/login'],
  ]) {
    assert.equal(getHomeRoute(account(...names)), route)
    assert.equal(canUseSystem(account(...names)), route !== '/login')
  }
  assert.equal(getHomeRoute(null), '/login')
  assert.equal(canUseSystem({}), false)
})

test('route and action permissions check exact role membership', async () => {
  const { hasAnyRole, isAdmin, isWarehouseStaff, isShipper } = await roles()
  const staff = account('WarehouseStaff')
  const shipper = account('Shipper')
  assert.equal(hasAnyRole(staff, ['WarehouseStaff']), true)
  assert.equal(hasAnyRole(staff, ['Admin', 'Shipper']), false)
  assert.equal(hasAnyRole(shipper, ['Admin', 'WarehouseStaff']), false)
  assert.equal(hasAnyRole(null, ['Admin']), false)
  assert.equal(isAdmin(account('Admin', 'WarehouseStaff')), true)
  assert.equal(isAdmin(staff), false)
  assert.equal(isWarehouseStaff(staff), true)
  assert.equal(isWarehouseStaff(account('Staff')), false)
  assert.equal(isShipper(shipper), true)
  assert.equal(isShipper(staff), false)
})
test('Admin warehouse bookmarks resolve to the same page in the Admin layout', async () => {
  const { warehouseAdminRedirect } = await roles()
  assert.equal(warehouseAdminRedirect(account('Admin'), '/warehouse'), '/')
  assert.equal(warehouseAdminRedirect(account('Admin', 'WarehouseStaff'), '/warehouse/inventory'), '/inventory')
  assert.equal(warehouseAdminRedirect(account('Admin'), '/warehouse/products'), '/')
  assert.equal(warehouseAdminRedirect(account('WarehouseStaff'), '/warehouse/inventory'), undefined)
  assert.equal(warehouseAdminRedirect(account('Admin'), '/warehouse/parcel-assignment'), '/parcel-assignment')
  assert.equal(warehouseAdminRedirect(account('WarehouseStaff'), '/warehouse/parcel-assignment'), undefined)
})

test('the parcel drawer links both staff roles to the assignment page for their layout', async () => {
  const { parcelAssignmentPath } = await roles()
  assert.equal(parcelAssignmentPath(account('Admin', 'WarehouseStaff')), '/parcel-assignment')
  assert.equal(parcelAssignmentPath(account('WarehouseStaff')), '/warehouse/parcel-assignment')
  assert.equal(parcelAssignmentPath(account('Shipper')), undefined)
})
