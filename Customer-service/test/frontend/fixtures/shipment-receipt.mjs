export const shipment = {
  shipmentId: 42,
  trackingCode: "DCPOST-20261207-00042",
  sender: { name: "Nguyễn Thị Ánh", phone: "0901234567", address: "123 Nguyễn Huệ, phường Bến Nghé, Thành phố Hồ Chí Minh" },
  recipient: { name: "Trần Quốc Bảo", phone: "0912345678", address: "45 Đường Láng, phường Láng, Hà Nội" },
  parcel: { weightKg: "2.000", lengthCm: "30.00", widthCm: "20.00", heightCm: "10.00" },
  items: [
    { itemId: 1, name: "Sách tiếng Việt", category: "Sách", quantity: 3, declaredValue: "300000.00", note: "Tránh ẩm" },
    { itemId: 2, name: "Áo dài", category: "Quần áo", quantity: 2, declaredValue: "200000.00", note: "" },
  ],
  shippingFee: "25000.00", paymentMethod: "CASH", pickupMethod: "HOME_PICKUP",
  dropOffWarehouseId: null, creationChannel: "ONLINE", note: "Hàng dễ vỡ, xin nhẹ tay.",
  createdAt: "2026-12-07T01:30:00Z", syncStatus: "SYNCED", cancellationStatus: "NONE",
  cancelReason: null, cancelledAt: null,
};

export const detail = {
  shipment,
  tracking: { availability: "NOT_READY", sourceStatus: null, updatedAt: null, events: [], errorCode: null },
};
