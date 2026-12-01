export type ShipmentTimelineEvent = {
  title: string
  description: string
  time: string
  completed: boolean
}

export type PublicShipmentPreview = {
  code: string
  status: string
  statusTone: "blue" | "green"
  lastUpdated: string
  deliveryResult: string
  events: ShipmentTimelineEvent[]
}

// Preview-only fixtures. Locations stay at city or logistics-center level; no personal details are included.
export const publicShipmentPreviews: Record<string, PublicShipmentPreview> = {
  SF24082601: {
    code: "SF24082601",
    status: "Đang giao hàng",
    statusTone: "blue",
    lastUpdated: "10:42, 26/08/2025",
    deliveryResult: "Dự kiến giao trong hôm nay, từ 14:00 đến 16:00.",
    events: [
      { title: "Đang giao hàng", description: "Kiện hàng đã rời bưu cục giao nhận tại TP. Hồ Chí Minh.", time: "10:42 · 26/08/2025", completed: true },
      { title: "Đến bưu cục giao nhận", description: "Kiện hàng đã đến trung tâm khai thác TP. Hồ Chí Minh.", time: "08:16 · 26/08/2025", completed: true },
      { title: "Đang vận chuyển", description: "Kiện hàng được luân chuyển đến TP. Hồ Chí Minh.", time: "21:30 · 25/08/2025", completed: true },
      { title: "Đã tiếp nhận đơn hàng", description: "ShipFlow đã nhận kiện hàng tại Đà Nẵng.", time: "14:05 · 25/08/2025", completed: true },
    ],
  },
  SF24082602: {
    code: "SF24082602",
    status: "Đang vận chuyển",
    statusTone: "blue",
    lastUpdated: "09:18, 26/08/2025",
    deliveryResult: "Dự kiến giao ngày 28/08/2025.",
    events: [
      { title: "Đang vận chuyển", description: "Kiện hàng đang trên đường đến trung tâm khai thác Hà Nội.", time: "09:18 · 26/08/2025", completed: true },
      { title: "Rời trung tâm khai thác", description: "Kiện hàng đã rời trung tâm khai thác Đà Nẵng.", time: "23:40 · 25/08/2025", completed: true },
      { title: "Đã tiếp nhận đơn hàng", description: "ShipFlow đã nhận kiện hàng tại Đà Nẵng.", time: "16:22 · 25/08/2025", completed: true },
      { title: "Đang chờ tiếp nhận", description: "Thông tin vận đơn đã được ghi nhận.", time: "14:03 · 25/08/2025", completed: true },
    ],
  },
  SF24082603: {
    code: "SF24082603",
    status: "Giao hàng thành công",
    statusTone: "green",
    lastUpdated: "15:27, 25/08/2025",
    deliveryResult: "Kiện hàng đã được giao thành công tại TP. Hồ Chí Minh.",
    events: [
      { title: "Giao hàng thành công", description: "Đơn hàng đã hoàn tất hành trình tại TP. Hồ Chí Minh.", time: "15:27 · 25/08/2025", completed: true },
      { title: "Đang giao hàng", description: "Kiện hàng được chuyển đến khu vực giao nhận.", time: "11:05 · 25/08/2025", completed: true },
      { title: "Đến bưu cục giao nhận", description: "Kiện hàng đã đến trung tâm khai thác TP. Hồ Chí Minh.", time: "08:12 · 25/08/2025", completed: true },
      { title: "Đã tiếp nhận đơn hàng", description: "ShipFlow đã nhận kiện hàng tại Cần Thơ.", time: "18:31 · 24/08/2025", completed: true },
    ],
  },
}
