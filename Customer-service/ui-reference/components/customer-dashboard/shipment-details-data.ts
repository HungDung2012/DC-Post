export type TrackingEvent = {
  title: string
  timestamp: string
  location?: string
  description: string
  icon: "package" | "truck" | "check" | "alert" | "clock"
}

export type ShipmentDetail = {
  id: string
  code: string
  status: string
  statusTone: "transit" | "awaiting" | "delivered" | "failed" | "cancelled"
  createdAt: string
  cancellable: boolean
  sender: { name: string; phone: string; address: string }
  recipient: { name: string; phone: string; address: string }
  pickupMethod: string
  pickupAddress?: string
  postOffice?: string
  channel: string
  weight: string
  dimensions: string
  notes: string
  goods: { name: string; category: string; quantity: number; value: number; notes: string }[]
  fee: number
  paymentMethod: string
  paymentStatus: string
  transactionRef: string
  paymentDate?: string
  retryPayment: boolean
  refund?: { amount: number; status: string; requestedAt: string; completedAt?: string; failureInfo?: string }
  trackingState: "available" | "unavailable" | "empty" | "loading"
  tracking: TrackingEvent[]
  outcome?: string
  deliveredAt?: string
  failureReason?: string
  cancellationReason?: string
  cancelledAt?: string
}

const inTransitEvents: TrackingEvent[] = [
  { title: "Đã tạo vận đơn", timestamp: "18/05/2026 · 09:12", location: "TP. Hồ Chí Minh", description: "Thông tin vận đơn đã được tiếp nhận trên hệ thống.", icon: "package" },
  { title: "Đã lấy hàng", timestamp: "18/05/2026 · 14:35", location: "Quận 3, TP. Hồ Chí Minh", description: "Bưu tá đã nhận kiện hàng từ người gửi.", icon: "check" },
  { title: "Đang trung chuyển", timestamp: "19/05/2026 · 02:10", location: "Trung tâm khai thác TP. Hồ Chí Minh", description: "Kiện hàng đang được vận chuyển đến khu vực phát.", icon: "truck" },
]

export const shipmentDetails: Record<string, ShipmentDetail> = {
  "SF-2605-08421": {
    id: "SF-2605-08421", code: "SF-2605-08421", status: "Đang vận chuyển", statusTone: "transit", createdAt: "18/05/2026 · 09:12", cancellable: false,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Trần Gia Bảo", phone: "091 234 5678", address: "18 Lê Lợi, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" },
    pickupMethod: "Lấy hàng tận nơi", pickupAddress: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh", channel: "Cổng khách hàng ShipFlow", weight: "2,4 kg", dimensions: "30 × 22 × 12 cm", notes: "Hàng dễ vỡ, vui lòng giữ thẳng kiện hàng.",
    goods: [{ name: "Bình giữ nhiệt", category: "Đồ gia dụng", quantity: 2, value: 580000, notes: "Đóng gói chống sốc" }, { name: "Túi vải", category: "Phụ kiện", quantity: 1, value: 180000, notes: "" }],
    fee: 32000, paymentMethod: "VNPay", paymentStatus: "Đã thanh toán", transactionRef: "VNP-260518-08421", paymentDate: "18/05/2026 · 09:14", retryPayment: false,
    trackingState: "available", tracking: inTransitEvents,
  },
  "SF-2605-08420": {
    id: "SF-2605-08420", code: "SF-2605-08420", status: "Chờ lấy hàng", statusTone: "awaiting", createdAt: "18/05/2026 · 11:40", cancellable: true,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Lê Thu Hà", phone: "098 765 4321", address: "125 Trần Phú, Phường 4, TP. Đà Lạt, Lâm Đồng" },
    pickupMethod: "Gửi tại bưu cục", postOffice: "Bưu cục ShipFlow Đa Kao · 15 Đinh Tiên Hoàng, Quận 1", channel: "Cổng khách hàng ShipFlow", weight: "1,2 kg", dimensions: "24 × 18 × 10 cm", notes: "Gọi người nhận trước khi giao.",
    goods: [{ name: "Sổ tay thủ công", category: "Văn phòng phẩm", quantity: 3, value: 450000, notes: "" }],
    fee: 28000, paymentMethod: "VNPay", paymentStatus: "Chưa thanh toán", transactionRef: "Chưa phát sinh", retryPayment: true,
    trackingState: "empty", tracking: [],
  },
  "SF-2605-08406": {
    id: "SF-2605-08406", code: "SF-2605-08406", status: "Chờ lấy hàng", statusTone: "awaiting", createdAt: "13/05/2026 · 10:10", cancellable: true,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Bùi Đức Anh", phone: "096 222 3344", address: "27 Hai Bà Trưng, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh" },
    pickupMethod: "Lấy hàng tận nơi", pickupAddress: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh", channel: "Cổng khách hàng ShipFlow", weight: "1 kg", dimensions: "22 × 16 × 9 cm", notes: "", goods: [{ name: "Bình nước", category: "Đồ gia dụng", quantity: 1, value: 320000, notes: "" }],
    fee: 35000, paymentMethod: "VNPay", paymentStatus: "Đã thanh toán", transactionRef: "VNP-260513-08406", paymentDate: "13/05/2026 · 10:12", retryPayment: false,
    trackingState: "loading", tracking: [],
  },
  "SF-2605-08418": {
    id: "SF-2605-08418", code: "SF-2605-08418", status: "Giao thành công", statusTone: "delivered", createdAt: "17/05/2026 · 08:25", cancellable: false,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Nguyễn Hoàng Nam", phone: "090 123 4567", address: "76 Phan Chu Trinh, Phường 2, TP. Bảo Lộc, Lâm Đồng" },
    pickupMethod: "Lấy hàng tận nơi", pickupAddress: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh", channel: "Ứng dụng ShipFlow", weight: "0,8 kg", dimensions: "20 × 16 × 8 cm", notes: "Không xếp chồng.",
    goods: [{ name: "Hộp trà quà tặng", category: "Thực phẩm đóng gói", quantity: 1, value: 720000, notes: "Hạn sử dụng dài" }],
    fee: 45000, paymentMethod: "Thẻ ngân hàng", paymentStatus: "Đã thanh toán", transactionRef: "VNP-260517-08418", paymentDate: "17/05/2026 · 08:28", retryPayment: false,
    trackingState: "available", tracking: [...inTransitEvents, { title: "Đã giao hàng", timestamp: "19/05/2026 · 15:42", location: "Phường 2, TP. Bảo Lộc", description: "Người nhận đã nhận kiện hàng.", icon: "check" }], outcome: "Giao thành công", deliveredAt: "19/05/2026 · 15:42",
  },
  "SF-2605-08412": {
    id: "SF-2605-08412", code: "SF-2605-08412", status: "Giao thất bại", statusTone: "failed", createdAt: "15/05/2026 · 10:06", cancellable: false,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Võ Minh Quân", phone: "097 111 2233", address: "9 Nguyễn Văn Cừ, Phường An Hòa, Quận Ninh Kiều, TP. Cần Thơ" },
    pickupMethod: "Lấy hàng tận nơi", pickupAddress: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh", channel: "Cổng khách hàng ShipFlow", weight: "3 kg", dimensions: "35 × 25 × 18 cm", notes: "Liên hệ trước khi giao.",
    goods: [{ name: "Đồ trang trí", category: "Đồ gia dụng", quantity: 2, value: 900000, notes: "Dễ vỡ" }],
    fee: 38000, paymentMethod: "VNPay", paymentStatus: "Đã thanh toán", transactionRef: "VNP-260515-08412", paymentDate: "15/05/2026 · 10:08", retryPayment: false,
    trackingState: "unavailable", tracking: [], outcome: "Chưa giao được", failureReason: "Chưa liên hệ được người nhận. Đơn vị vận chuyển sẽ cập nhật kết quả tiếp theo.",
  },
  "SF-2605-08409": {
    id: "SF-2605-08409", code: "SF-2605-08409", status: "Đã hủy", statusTone: "cancelled", createdAt: "14/05/2026 · 14:20", cancellable: false,
    sender: { name: "Nguyễn Minh Anh", phone: "090 123 4567", address: "42 Nguyễn Thị Minh Khai, Phường Đa Kao, Quận 1, TP. Hồ Chí Minh" },
    recipient: { name: "Đặng Khánh Vy", phone: "090 444 5566", address: "38 Võ Văn Tần, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh" },
    pickupMethod: "Gửi tại bưu cục", postOffice: "Bưu cục ShipFlow Đa Kao · 15 Đinh Tiên Hoàng, Quận 1", channel: "Cổng khách hàng ShipFlow", weight: "0,5 kg", dimensions: "18 × 14 × 7 cm", notes: "", goods: [{ name: "Ốp lưng điện thoại", category: "Phụ kiện", quantity: 1, value: 250000, notes: "" }],
    fee: 28000, paymentMethod: "VNPay", paymentStatus: "Đã thanh toán", transactionRef: "VNP-260514-08409", paymentDate: "14/05/2026 · 14:23", retryPayment: false,
    refund: { amount: 28000, status: "Đã hoàn tiền", requestedAt: "14/05/2026 · 15:02", completedAt: "16/05/2026 · 10:18" },
    trackingState: "available", tracking: [{ title: "Đã tạo vận đơn", timestamp: "14/05/2026 · 14:20", location: "TP. Hồ Chí Minh", description: "Thông tin vận đơn đã được tiếp nhận.", icon: "package" }, { title: "Đã hủy vận đơn", timestamp: "14/05/2026 · 15:02", location: "TP. Hồ Chí Minh", description: "Yêu cầu hủy được ghi nhận trước khi lấy hàng.", icon: "alert" }], cancellationReason: "Thay đổi kế hoạch gửi hàng", cancelledAt: "14/05/2026 · 15:02",
  },
}

export const fallbackShipment = shipmentDetails["SF-2605-08421"]
