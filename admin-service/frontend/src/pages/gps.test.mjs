import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeLocations, createGPSGate, GPS_INTERVAL_MS } from './gps.ts'
import * as gps from './gps.ts'

const point = (id, timestamp, latitude = 10) => ({ shipper_user_id: id, latitude, longitude: 106, recorded_at: timestamp, received_at: '2026-12-06T12:00:00Z' })
test('a stop event removes only the identified shipper', () => {
  assert.equal(typeof gps.removeLocation, 'function')
  const stopped = point(7, '2026-12-06T11:00:00Z')
  const other = point(8, '2026-12-06T11:00:01Z')
  const active = [stopped, other]
  assert.deepEqual(gps.removeLocation(active, 7), [other])
  assert.deepEqual(gps.removeLocation(active, 99), active)
  assert.deepEqual(active, [stopped, other])
})
test('a reconnect snapshot cannot overwrite a newer socket event, regardless of receipt time', () => {
  const live = point(7, '2026-12-06T11:00:00Z', 11)
  const snapshot = { ...point(7, '2026-12-06T10:00:00Z'), received_at: '2026-12-06T13:00:00Z' }
  assert.deepEqual(mergeLocations([live], [snapshot]), [live])
  assert.deepEqual(mergeLocations([snapshot], [live]), [live])
})
test('a tracking snapshot removes absent shippers while preserving fresher locations', () => {
  const live = point(7, '2026-12-06T11:00:00Z', 11)
  const stopped = point(8, '2026-12-06T11:00:01Z')
  const snapshot = point(7, '2026-12-06T10:00:00Z')
  assert.equal(typeof gps.reconcileLocationSnapshot, 'function')
  assert.deepEqual(gps.reconcileLocationSnapshot([live, stopped], [snapshot]), [live])
  assert.deepEqual(gps.reconcileLocationSnapshot([live], []), [])
})
test('stale and duplicate events do not move the marker backwards', () => {
  const live = point(7, '2026-12-06T11:00:00.123456Z', 11)
  assert.deepEqual(mergeLocations([live], [point(7, '2026-12-06T11:00:00.123455Z')]), [live])
  assert.deepEqual(mergeLocations([live], [point(7, '2026-12-06T11:00:00.123456Z')]), [live])
})
test('new shippers merge and invalid coordinates/timestamps are ignored', () => {
  const live = point(7, '2026-12-06T11:00:00Z')
  const other = point(8, '2026-12-06T11:00:01Z')
  assert.deepEqual(mergeLocations([live], [other, point(9, 'bad'), point(10, '2026-12-06T11:00:02Z', 91)]), [other, live])
})
test('GPS minimum interval holds for moving, failed, and overlapping submissions', () => {
  const gate = createGPSGate()
  assert.ok(GPS_INTERVAL_MS >= 15000)
  assert.equal(gate.start(100), true)
  assert.equal(gate.start(100 + GPS_INTERVAL_MS), false, 'in-flight blocks even after interval')
  gate.finish()
  assert.equal(gate.start(101), false, 'a failed attempt still counts for rate limit')
  assert.equal(gate.start(99 + GPS_INTERVAL_MS), false)
  assert.equal(gate.start(100 + GPS_INTERVAL_MS), true)
})
