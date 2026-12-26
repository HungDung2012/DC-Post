import test from 'node:test'
import assert from 'node:assert/strict'
import * as gps from './gps.ts'

test('GPS sharing follows active deliveries or explicit manual sharing', () => {
  assert.equal(typeof gps.shouldAutoShareGPS, 'function')
  for (const [count, manual, expected] of [[0, false, false], [1, false, true], [2, true, true], [0, true, true]]) {
    assert.equal(gps.shouldAutoShareGPS(count, manual), expected, `count=${count}, manual=${manual}`)
  }
})
