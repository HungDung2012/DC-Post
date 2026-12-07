import test from 'node:test';
import assert from 'node:assert/strict';
import { shipmentSchema, emptyShipment } from '../../client/src/features/shipments/schemas.ts';
import { createShipmentBody, shipmentRefreshInterval, publicTrackingRefreshInterval } from '../../client/src/features/shipments/workflow.ts';

function validShipment() {
  return {
    ...structuredClone(emptyShipment),
    sender: { name: 'Người gửi', phone: '0901234567', address: 'Địa chỉ gửi' },
    recipient: { name: 'Người nhận', phone: '0912345678', address: 'Địa chỉ nhận' },
    parcel: { weightKg: '1', lengthCm: '10', widthCm: '10', heightCm: '10' },
    items: [{ name: 'Sách', category: 'Sách', quantity: 1, declaredValue: '10000', note: '' }],
  };
}

test('khách chọn bưu cục được đưa warehouse ID hợp lệ vào dữ liệu tạo đơn', () => {
  const parsed = shipmentSchema.safeParse({ ...validShipment(), pickupMethod: 'DROP_OFF', dropOffWarehouseId: 7 });
  assert.equal(parsed.success, true);
  assert.equal(parsed.data.dropOffWarehouseId, 7);
});

test('không cho tạo đơn gửi bưu cục khi chưa chọn bưu cục', () => {
  const parsed = shipmentSchema.safeParse({ ...validShipment(), pickupMethod: 'DROP_OFF', dropOffWarehouseId: null });
  assert.equal(parsed.success, false);
  assert.ok(parsed.error.issues.some(issue => issue.path.includes('dropOffWarehouseId')));
});

test('không nhận ID bưu cục âm, số lẻ hoặc vượt miền INT của warehouse', () => {
  for (const dropOffWarehouseId of [-1, 1.5, 2147483648]) {
    assert.equal(shipmentSchema.safeParse({ ...validShipment(), pickupMethod: 'DROP_OFF', dropOffWarehouseId }).success, false);
  }
});

test('đổi về lấy tận nơi không gửi lại bưu cục của lựa chọn trước', () => {
  const body = createShipmentBody({ ...validShipment(), pickupMethod: 'HOME_PICKUP', dropOffWarehouseId: 7 }, '25000');
  assert.equal(body.dropOffWarehouseId, null);
  assert.equal(body.confirmedFee, '25000');
  assert.equal(createShipmentBody({ ...validShipment(), pickupMethod: 'DROP_OFF', dropOffWarehouseId: 7 }, '25000').dropOffWarehouseId, 7);
});

test('tiếp tục theo dõi đơn đã đồng bộ nhưng đang vận chuyển', () => {
  assert.equal(shipmentRefreshInterval({ shipment: { syncStatus: 'SYNCED', cancellationStatus: 'NONE' }, tracking: { sourceStatus: 'IN_TRANSIT' } }), 15000);
});

test('ngừng poll khi kết thúc vận chuyển hoặc server giới hạn tần suất', () => {
  for (const sourceStatus of ['DELIVERED', 'RETURNED', 'CANCELLED']) {
    assert.equal(publicTrackingRefreshInterval(sourceStatus), false);
  }
  assert.equal(shipmentRefreshInterval({ shipment: { syncStatus: 'SYNCED', cancellationStatus: 'NONE' }, tracking: { sourceStatus: 'IN_TRANSIT' } }, 429), false);
  assert.equal(publicTrackingRefreshInterval('IN_TRANSIT', 429), false);
});

test('vẫn đối soát yêu cầu hủy chưa rõ kết quả, dừng khi xác nhận hủy', () => {
  assert.equal(shipmentRefreshInterval({ shipment: { syncStatus: 'SYNCED', cancellationStatus: 'UNKNOWN' }, tracking: { sourceStatus: 'IN_TRANSIT' } }), 15000);
  assert.equal(shipmentRefreshInterval({ shipment: { syncStatus: 'SYNCED', cancellationStatus: 'CONFIRMED' }, tracking: { sourceStatus: 'IN_TRANSIT' } }), false);
});
