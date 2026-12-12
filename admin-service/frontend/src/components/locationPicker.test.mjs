import assert from 'node:assert/strict'
import { test } from 'node:test'

const picker = () => import('./locationPicker.ts')

test('warehouse and contact pins preserve zero and ignore incomplete or invalid pairs', async () => {
  const { parseCoordinates } = await picker()
  assert.deepEqual(parseCoordinates(0, '105.8542'), { latitude: 0, longitude: 105.8542 })
  for (const pair of [[null, 105], [' ', 105], [21, null], [NaN, 0], [-91, 105], [21, 181], [21, '0x10']]) {
    assert.equal(parseCoordinates(...pair), null)
  }
})

test('Nominatim requests use Vietnam search and exact coordinates for reverse lookup', async () => {
  const { nominatimSearchUrl, nominatimReverseUrl } = await picker()
  assert.equal(nominatimSearchUrl('  Bưu cục & Hà Nội  '),
    'https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=vn&q=B%C6%B0u+c%E1%BB%A5c+%26+H%C3%A0+N%E1%BB%99i')
  assert.equal(nominatimReverseUrl({ latitude: 0, longitude: 105.8542 }),
    'https://nominatim.openstreetmap.org/reverse?format=json&lat=0&lon=105.8542')
})

test('Nominatim results keep Vietnamese labels and discard malformed locations', async () => {
  const { normalizeNominatimResults } = await picker()
  assert.deepEqual(normalizeNominatimResults([
    { lat: '21.0285', lon: '105.8542', display_name: '  Bưu cục Hà Nội  ' },
    { lat: '21', lon: '181', display_name: 'Invalid' }, { lat: '0', lon: '0', display_name: ' ' }, null,
  ]), [{ latitude: 21.0285, longitude: 105.8542, address: 'Bưu cục Hà Nội' }])
  assert.deepEqual(normalizeNominatimResults(null), [])
})
