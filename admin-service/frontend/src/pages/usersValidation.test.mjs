import test from 'node:test'
import assert from 'node:assert/strict'

const rules = () => import('./accountRules.ts')

test('optional staff phone accepts blanks and 9–15 ASCII digits after trimming', async () => {
  const { isValidOptionalPhone } = await rules()
  for (const value of [undefined, '', '  ', ' 012345678 ', '012345678901234']) {
    assert.equal(isValidOptionalPhone(value), true)
  }
  for (const value of ['12345678', '0123456789012345', '+012345678', '012 345678', '０１２３４５６７８']) {
    assert.equal(isValidOptionalPhone(value), false)
  }
})

test('delete is disabled for the signed-in account and the last active Admin', async () => {
  const { getUserDeleteState } = await rules()
  const user = { user_id: 7, status: 'active', roles: [{ role_name: 'Shipper' }] }
  const admin = { ...user, roles: [...user.roles, { role_name: 'Admin' }] }
  for (const state of [
    getUserDeleteState(user, 7, 3),
    getUserDeleteState(admin, 9, 1),
    getUserDeleteState({ ...admin, is_last_admin: true }, 9, 3),
  ]) {
    assert.equal(state.disabled, true)
    assert.ok(state.reason)
  }
  assert.equal(getUserDeleteState(admin, 9, 2).disabled, false)
  assert.equal(getUserDeleteState({ ...admin, status: 'inactive' }, 9, 1).disabled, false)
  assert.equal(getUserDeleteState(user, 9, 1).disabled, false)
})

test('shipper profile fields are shown for single-role and multi-role Shippers', async () => {
  const { shouldShowShipperFields } = await rules()
  assert.equal(shouldShowShipperFields(), false)
  assert.equal(shouldShowShipperFields(['Admin']), false)
  assert.equal(shouldShowShipperFields(['Shipper']), true)
  assert.equal(shouldShowShipperFields(['Admin', 'Shipper']), true)
})
