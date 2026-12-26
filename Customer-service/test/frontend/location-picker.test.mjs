import assert from 'node:assert/strict';
import { test } from 'node:test';

const picker = () => import('../../client/src/components/shared/location-picker.ts');

test('coordinate parsing accepts zero and bounds, rejects partial and invalid values', async () => {
  const { parseCoordinates } = await picker();
  assert.deepEqual(parseCoordinates('0', -180), { latitude: 0, longitude: -180 });
  assert.deepEqual(parseCoordinates(-90, '180'), { latitude: -90, longitude: 180 });
  for (const [latitude, longitude] of [[null, 105], [' ', 105], [21, undefined], [91, 105], [21, Infinity], ['0x10', 105]]) {
    assert.equal(parseCoordinates(latitude, longitude), null);
  }
});

test('search uses an encoded Vietnamese query and reverse uses the selected pin', async () => {
  const { nominatimSearchUrl, nominatimReverseUrl } = await picker();
  const search = new URL(nominatimSearchUrl('  Hà Nội & Cầu Giấy  '));
  assert.equal(search.href, 'https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=vn&q=H%C3%A0+N%E1%BB%99i+%26+C%E1%BA%A7u+Gi%E1%BA%A5y');
  assert.equal(nominatimReverseUrl({ latitude: 0, longitude: 105.8542 }),
    'https://nominatim.openstreetmap.org/reverse?format=json&lat=0&lon=105.8542');
});

test('normalization filters malformed locations and preserves readable Vietnamese addresses', async () => {
  const { normalizeNominatimResults } = await picker();
  assert.deepEqual(normalizeNominatimResults([
    { lat: '21.0285', lon: '105.8542', display_name: '  Hồ Hoàn Kiếm, Hà Nội  ' },
    { lat: '91', lon: '105', display_name: 'Invalid pin' }, { lat: '0', lon: '0', display_name: ' ' }, null,
  ]), [{ latitude: 21.0285, longitude: 105.8542, address: 'Hồ Hoàn Kiếm, Hà Nội' }]);
  assert.deepEqual(normalizeNominatimResults({ error: 'Unavailable' }), []);
});
