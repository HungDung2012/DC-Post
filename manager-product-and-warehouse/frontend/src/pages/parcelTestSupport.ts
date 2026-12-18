export const parcel = {
  customer: {
    customerId: 105,
    shipment: {
      shipmentId: 7, trackingCode: 'DC-0007',
      sender: { name: 'Nguyễn An', phone: '0901234567', address: '12 Lê Lợi, Hà Nội' },
      recipient: { name: 'Trần Bình', phone: '0912345678', address: '45 Nguyễn Huệ, Đà Nẵng' },
      parcel: { weightKg: 2, lengthCm: 30, widthCm: 20, heightCm: 10 },
      items: [{ itemId: 1, name: 'Sách giáo khoa', category: 'Sách', quantity: 2, declaredValue: 150000, note: null }],
      shippingFee: 25000, paymentMethod: 'CASH', pickupMethod: 'HOME_PICKUP', dropOffWarehouseId: null,
      creationChannel: 'ONLINE', note: 'Gọi trước khi giao', createdAt: '2026-12-07T01:00:00Z',
      syncStatus: 'SYNCED', cancellationStatus: 'NONE', cancelReason: null, cancelledAt: null,
    },
  },
  operation: {
    shipment_id: 701, tracking_code: 'DC-0007', status_id: 2, current_status: 'IN_TRANSIT',
    current_warehouse_id: 1, shipper_id: 45, delivered_at: null,
    created_at: '2026-12-07T01:01:00Z', updated_at: '2026-12-07T02:00:00Z',
  },
}

export const parcelPage = { items: [parcel], pagination: { page: 1, limit: 20, total: 1 } }
