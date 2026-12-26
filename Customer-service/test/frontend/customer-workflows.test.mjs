import test from 'node:test';
import assert from 'node:assert/strict';
import { shipmentSchema, emptyShipment } from '../../client/src/features/shipments/schemas.ts';
import { createShipmentBody, shipmentRefreshInterval, publicTrackingRefreshInterval } from '../../client/src/features/shipments/workflow.ts';
import * as workflow from '../../client/src/features/shipments/workflow.ts';

function validShipment() {
  return {
    ...structuredClone(emptyShipment),
    sender: { name: 'Người gửi', phone: '0901234567', address: 'Địa chỉ gửi' },
    recipient: { name: 'Người nhận', phone: '0912345678', address: 'Địa chỉ nhận' },
    parcel: { weightKg: '1', lengthCm: '10', widthCm: '10', heightCm: '10' },
    items: [{ name: 'Sách', category: 'Sách', quantity: 1, declaredValue: '10000', note: '' }],
  };
}

test('xác nhận giữ nguyên khi đổi thanh toán và đặt lại khi thay đổi nội dung đơn', () => {
  assert.equal(typeof workflow.shipmentContentKey, 'function');
  const initial = { ...validShipment(), paymentMethod: 'CASH' };
  const key = workflow.shipmentContentKey(initial);
  assert.equal(workflow.shipmentContentKey({ ...initial, paymentMethod: 'VNPAY' }), key);
  for (const change of [
    { sender: { ...initial.sender, address: 'Địa chỉ mới' } },
    { recipient: { ...initial.recipient, phone: '0987654321' } },
    { parcel: { ...initial.parcel, weightKg: '2' } },
    { items: [{ ...initial.items[0], quantity: 2 }] },
    { pickupMethod: 'DROP_OFF' },
    { dropOffWarehouseId: 7 },
    { note: 'Hàng dễ vỡ' },
  ]) {
    assert.notEqual(workflow.shipmentContentKey({ ...initial, ...change }), key);
  }
});

test('dữ liệu tạo đơn giữ tọa độ hợp lệ và ghi chú địa chỉ', () => {
  const initial = validShipment();
  const sender = { ...initial.sender, latitude: 0, longitude: 105.8542, addressNote: '  Tầng 2, ngõ 12  ' };
  const recipient = { ...initial.recipient, addressNote: 'Cổng bên phải' };
  const form = shipmentSchema.parse({ ...initial, sender, recipient });
  const body = createShipmentBody(form, '25000');
  assert.deepEqual(body.sender, { ...sender, addressNote: 'Tầng 2, ngõ 12' });
  assert.deepEqual(body.recipient, recipient);
  assert.notEqual(workflow.shipmentContentKey(form), workflow.shipmentContentKey(initial));
});

test('bỏ qua tọa độ và ghi chú địa chỉ để trống', () => {
  const initial = validShipment();
  const emptyLocation = { ...initial.sender, latitude: null, longitude: null, addressNote: '  ' };
  const form = shipmentSchema.parse({ ...initial, sender: emptyLocation });
  assert.deepEqual(createShipmentBody(form, '25000').sender, initial.sender);
  assert.equal(workflow.shipmentContentKey(form), workflow.shipmentContentKey(initial));
});

test('chỉ chấp nhận cặp tọa độ trong phạm vi và ghi chú tối đa 500 ký tự', () => {
  const initial = validShipment();
  for (const location of [
    { latitude: 21 }, { longitude: 105 }, { latitude: 95, longitude: 105 },
    { latitude: 21, longitude: -181 }, { addressNote: 'ệ'.repeat(501) },
  ]) {
    assert.equal(shipmentSchema.safeParse({ ...initial, sender: { ...initial.sender, ...location } }).success, false);
  }
});

test('đổi người trả cước hoặc tiền thu hộ yêu cầu xác nhận lại', () => {
  const initial = validShipment();
  const key = workflow.shipmentContentKey(initial);
  assert.notEqual(workflow.shipmentContentKey({ ...initial, shippingPayer: 'RECIPIENT' }), key);
  assert.notEqual(workflow.shipmentContentKey({ ...initial, hasCod: true, codAmount: '150000' }), key);
  assert.equal(workflow.shipmentContentKey({ ...initial, hasCod: false, codAmount: '150000' }), key);
});

test('mặc định người gửi trả cước và bỏ qua COD khi tắt thu hộ', () => {
  const { shippingPayer, hasCod, codAmount, ...legacy } = validShipment();
  const parsed = shipmentSchema.parse(legacy);
  assert.equal(parsed.shippingPayer, 'SENDER');
  assert.equal(parsed.hasCod, false);
  assert.equal(parsed.codAmount, '0');
  const disabled = shipmentSchema.parse({ ...legacy, codAmount: '150000' });
  assert.equal(disabled.codAmount, '0');
  const body = createShipmentBody(disabled, '25000');
  assert.equal(body.shippingPayer, 'SENDER');
  assert.equal(body.codAmount, '0');
  assert.ok(!Object.hasOwn(body, 'hasCod'));
});

test('thu hộ chấp nhận tiền VND nguyên và người nhận chỉ trả cước bằng tiền mặt', () => {
  const shipment = { ...validShipment(), shippingPayer: 'RECIPIENT', hasCod: true, codAmount: '150000' };
  const body = createShipmentBody(shipmentSchema.parse(shipment), '25000');
  assert.equal(body.shippingPayer, 'RECIPIENT');
  assert.equal(body.codAmount, '150000');
  for (const codAmount of ['', '-1', '1.5', '10000000000000']) {
    const result = shipmentSchema.safeParse({ ...shipment, codAmount });
    assert.equal(result.success, false);
    assert.ok(result.error.issues.some(issue => issue.path[0] === 'codAmount'));
  }
  const result = shipmentSchema.safeParse({ ...shipment, paymentMethod: 'VNPAY' });
  assert.equal(result.success, false);
  assert.ok(result.error.issues.some(issue => issue.path[0] === 'paymentMethod'));
});

test('tổng thu người nhận chỉ cộng cước khi người nhận trả cước', () => {
  assert.equal(workflow.recipientCollectTotal('25000', 'RECIPIENT', '150000'), 175000);
  assert.equal(workflow.recipientCollectTotal('25000', 'SENDER', '150000'), 150000);
  assert.equal(workflow.recipientCollectTotal('25000'), 0);
});

test('chỉ được yêu cầu hủy trước khi giao và khi chưa có yêu cầu hủy', () => {
  assert.equal(typeof workflow.canCancelShipment, 'function');
  for (const status of ['CREATED', 'IN_TRANSIT', 'DELIVERY_FAILED', null, undefined]) {
    assert.equal(workflow.canCancelShipment('NONE', status), true, `${status}`);
  }
  for (const status of ['OUT_FOR_DELIVERY', 'DELIVERED', 'RETURNED', 'CANCELLED']) {
    assert.equal(workflow.canCancelShipment('NONE', status), false, status);
  }
  for (const status of ['REQUESTED', 'UNKNOWN', 'REJECTED', 'CONFIRMED']) {
    assert.equal(workflow.canCancelShipment(status, 'CREATED'), false, status);
  }
});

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

test('chọn gửi tại bưu cục tự đồng bộ địa chỉ và tọa độ bưu cục vào người gửi', () => {
  assert.equal(typeof workflow.applyDropOffSender, 'function');
  const sender = {
    name: 'Nguyễn Văn A',
    phone: '0901234567',
    address: '',
    latitude: 21.01,
    longitude: 105.81,
    addressNote: 'Ngõ 5',
  };
  const synced = workflow.applyDropOffSender(sender, {
    name: 'Bưu cục Hà Đông',
    address: 'Ngõ 104 Đại An, Hà Đông, Hà Nội',
    latitude: 20.9806,
    longitude: 105.7879,
  });
  assert.deepEqual(synced, {
    name: 'Nguyễn Văn A',
    phone: '0901234567',
    address: 'Ngõ 104 Đại An, Hà Đông, Hà Nội',
    latitude: 20.9806,
    longitude: 105.7879,
    addressNote: '',
  });
  const parsed = shipmentSchema.safeParse({
    ...validShipment(),
    sender: synced,
    pickupMethod: 'DROP_OFF',
    dropOffWarehouseId: 1,
  });
  assert.equal(parsed.success, true);

  const cleared = workflow.applyDropOffSender(sender, null);
  assert.deepEqual(cleared, {
    name: 'Nguyễn Văn A',
    phone: '0901234567',
    address: '',
    latitude: null,
    longitude: null,
    addressNote: '',
  });
});
