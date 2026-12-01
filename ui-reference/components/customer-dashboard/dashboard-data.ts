export type DashboardRange = "7ngay" | "30ngay" | "90ngay"

export type ShipmentStatus =
  | "Chờ lấy hàng"
  | "Đang vận chuyển"
  | "Giao thành công"
  | "Giao thất bại"
  | "Đã hủy"

export type CustomerShipment = {
  code: string
  recipient: string
  route: string
  createdAt: string
  status: ShipmentStatus
}

export type DashboardData = {
  stats: {
    total: number
    awaiting: number
    inTransit: number
    delivered: number
    failed: number
    cancelled: number
  }
  volume: { label: string; created: number; delivered: number }[]
  distribution: { name: ShipmentStatus; value: number; fill: string }[]
  shipments: CustomerShipment[]
}

// Các fixture dưới đây chỉ thuộc về khách hàng mẫu đang đăng nhập trong bản xem trước.
export const customerDashboardData: Record<DashboardRange, DashboardData> = {
  "7ngay": {
    stats: { total: 42, awaiting: 5, inTransit: 11, delivered: 22, failed: 2, cancelled: 2 },
    volume: [
      { label: "T2", created: 5, delivered: 3 },
      { label: "T3", created: 7, delivered: 5 },
      { label: "T4", created: 4, delivered: 6 },
      { label: "T5", created: 8, delivered: 4 },
      { label: "T6", created: 6, delivered: 7 },
      { label: "T7", created: 7, delivered: 5 },
      { label: "CN", created: 5, delivered: 6 },
    ],
    distribution: [
      { name: "Chờ lấy hàng", value: 5, fill: "var(--color-awaiting)" },
      { name: "Đang vận chuyển", value: 11, fill: "var(--color-transit)" },
      { name: "Giao thành công", value: 22, fill: "var(--color-delivered)" },
      { name: "Giao thất bại", value: 2, fill: "var(--color-failed)" },
      { name: "Đã hủy", value: 2, fill: "var(--color-cancelled)" },
    ],
    shipments: [
      { code: "SF26113004", recipient: "Cửa hàng Mộc An", route: "Hà Nội → Đà Nẵng", createdAt: "30/11/2026", status: "Chờ lấy hàng" },
      { code: "SF26112918", recipient: "Lê Thu Hà", route: "TP. Hồ Chí Minh → Cần Thơ", createdAt: "29/11/2026", status: "Đang vận chuyển" },
      { code: "SF26112807", recipient: "Nguyễn Minh Khang", route: "Đà Nẵng → Hà Nội", createdAt: "28/11/2026", status: "Giao thành công" },
      { code: "SF26112703", recipient: "Trần Ngọc Mai", route: "Hà Nội → Hải Phòng", createdAt: "27/11/2026", status: "Giao thất bại" },
      { code: "SF26112612", recipient: "Studio Nắng", route: "Cần Thơ → TP. Hồ Chí Minh", createdAt: "26/11/2026", status: "Đã hủy" },
    ],
  },
  "30ngay": {
    stats: { total: 186, awaiting: 14, inTransit: 38, delivered: 122, failed: 7, cancelled: 5 },
    volume: [
      { label: "Tuần 1", created: 39, delivered: 30 },
      { label: "Tuần 2", created: 46, delivered: 37 },
      { label: "Tuần 3", created: 43, delivered: 28 },
      { label: "Tuần 4", created: 58, delivered: 40 },
    ],
    distribution: [
      { name: "Chờ lấy hàng", value: 14, fill: "var(--color-awaiting)" },
      { name: "Đang vận chuyển", value: 38, fill: "var(--color-transit)" },
      { name: "Giao thành công", value: 122, fill: "var(--color-delivered)" },
      { name: "Giao thất bại", value: 7, fill: "var(--color-failed)" },
      { name: "Đã hủy", value: 5, fill: "var(--color-cancelled)" },
    ],
    shipments: [
      { code: "SF26113004", recipient: "Cửa hàng Mộc An", route: "Hà Nội → Đà Nẵng", createdAt: "30/11/2026", status: "Chờ lấy hàng" },
      { code: "SF26112918", recipient: "Lê Thu Hà", route: "TP. Hồ Chí Minh → Cần Thơ", createdAt: "29/11/2026", status: "Đang vận chuyển" },
      { code: "SF26112807", recipient: "Nguyễn Minh Khang", route: "Đà Nẵng → Hà Nội", createdAt: "28/11/2026", status: "Giao thành công" },
      { code: "SF26112703", recipient: "Trần Ngọc Mai", route: "Hà Nội → Hải Phòng", createdAt: "27/11/2026", status: "Giao thất bại" },
      { code: "SF26112612", recipient: "Studio Nắng", route: "Cần Thơ → TP. Hồ Chí Minh", createdAt: "26/11/2026", status: "Đã hủy" },
    ],
  },
  "90ngay": {
    stats: { total: 524, awaiting: 31, inTransit: 92, delivered: 376, failed: 15, cancelled: 10 },
    volume: [
      { label: "Tháng 9", created: 147, delivered: 119 },
      { label: "Tháng 10", created: 181, delivered: 130 },
      { label: "Tháng 11", created: 196, delivered: 127 },
    ],
    distribution: [
      { name: "Chờ lấy hàng", value: 31, fill: "var(--color-awaiting)" },
      { name: "Đang vận chuyển", value: 92, fill: "var(--color-transit)" },
      { name: "Giao thành công", value: 376, fill: "var(--color-delivered)" },
      { name: "Giao thất bại", value: 15, fill: "var(--color-failed)" },
      { name: "Đã hủy", value: 10, fill: "var(--color-cancelled)" },
    ],
    shipments: [
      { code: "SF26113004", recipient: "Cửa hàng Mộc An", route: "Hà Nội → Đà Nẵng", createdAt: "30/11/2026", status: "Chờ lấy hàng" },
      { code: "SF26112918", recipient: "Lê Thu Hà", route: "TP. Hồ Chí Minh → Cần Thơ", createdAt: "29/11/2026", status: "Đang vận chuyển" },
      { code: "SF26112807", recipient: "Nguyễn Minh Khang", route: "Đà Nẵng → Hà Nội", createdAt: "28/11/2026", status: "Giao thành công" },
      { code: "SF26112703", recipient: "Trần Ngọc Mai", route: "Hà Nội → Hải Phòng", createdAt: "27/11/2026", status: "Giao thất bại" },
      { code: "SF26112612", recipient: "Studio Nắng", route: "Cần Thơ → TP. Hồ Chí Minh", createdAt: "26/11/2026", status: "Đã hủy" },
    ],
  },
}
