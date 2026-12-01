export type PreviewShipmentStatus = "Chờ lấy hàng" | "Đang vận chuyển" | "Giao thành công" | "Giao thất bại" | "Đã hủy"

export type PreviewShipment = {
  code: string
  recipient: string
  phone: string
  method: string
  date: string
  fee: number
  payment: "VNPay" | "Tiền mặt"
  paid: boolean
  status: PreviewShipmentStatus
  cancellable: boolean
}

export const previewShipments: PreviewShipment[] = [
  { code: "SF-2605-08421", recipient: "Trần Gia Bảo", phone: "091 234 5678", method: "Lấy hàng tận nơi", date: "18/05/2026", fee: 32000, payment: "VNPay", paid: true, status: "Đang vận chuyển", cancellable: false },
  { code: "SF-2605-08420", recipient: "Lê Thu Hà", phone: "098 765 4321", method: "Gửi tại bưu cục", date: "18/05/2026", fee: 28000, payment: "Tiền mặt", paid: false, status: "Chờ lấy hàng", cancellable: true },
  { code: "SF-2605-08418", recipient: "Nguyễn Hoàng Nam", phone: "090 123 4567", method: "Lấy hàng tận nơi", date: "17/05/2026", fee: 45000, payment: "VNPay", paid: true, status: "Giao thành công", cancellable: false },
  { code: "SF-2605-08415", recipient: "Phạm Ngọc Linh", phone: "093 456 7890", method: "Gửi tại bưu cục", date: "16/05/2026", fee: 32000, payment: "Tiền mặt", paid: false, status: "Đang vận chuyển", cancellable: false },
  { code: "SF-2605-08412", recipient: "Võ Minh Quân", phone: "097 111 2233", method: "Lấy hàng tận nơi", date: "15/05/2026", fee: 38000, payment: "VNPay", paid: true, status: "Giao thất bại", cancellable: false },
  { code: "SF-2605-08409", recipient: "Đặng Khánh Vy", phone: "090 444 5566", method: "Gửi tại bưu cục", date: "14/05/2026", fee: 28000, payment: "Tiền mặt", paid: false, status: "Đã hủy", cancellable: false },
  { code: "SF-2605-08406", recipient: "Bùi Đức Anh", phone: "096 222 3344", method: "Lấy hàng tận nơi", date: "13/05/2026", fee: 35000, payment: "VNPay", paid: true, status: "Chờ lấy hàng", cancellable: true },
  { code: "SF-2605-08402", recipient: "Đỗ Mai Phương", phone: "091 888 9900", method: "Gửi tại bưu cục", date: "12/05/2026", fee: 30000, payment: "Tiền mặt", paid: false, status: "Giao thành công", cancellable: false },
]

export type PreviewPaymentStatus = "Đã thanh toán" | "Đang xử lý" | "Thất bại"
export type PreviewPayment = {
  id: string
  trackingCode: string
  method: "VNPay" | "Tiền mặt"
  amount: number
  status: PreviewPaymentStatus
  createdAt: string
  paidAt?: string
  providerRef?: string
  failureInfo?: string
}

export const previewPayments: PreviewPayment[] = [
  { id: "VNP-260518-08421", trackingCode: "SF-2605-08421", method: "VNPay", amount: 32000, status: "Đã thanh toán", createdAt: "2026-05-18T09:12:00", paidAt: "2026-05-18T09:14:00", providerRef: "PAY-84521018" },
  { id: "CASH-260518-08420", trackingCode: "SF-2605-08420", method: "Tiền mặt", amount: 28000, status: "Đang xử lý", createdAt: "2026-05-18T11:40:00" },
  { id: "VNP-260517-08418", trackingCode: "SF-2605-08418", method: "VNPay", amount: 45000, status: "Đã thanh toán", createdAt: "2026-05-17T08:25:00", paidAt: "2026-05-17T08:28:00", providerRef: "PAY-84518017" },
  { id: "VNP-260516-08415", trackingCode: "SF-2605-08415", method: "VNPay", amount: 32000, status: "Thất bại", createdAt: "2026-05-16T15:06:00", failureInfo: "Giao dịch bị từ chối bởi ngân hàng phát hành. Phí vận chuyển chưa được ghi nhận là đã thanh toán." },
  { id: "VNP-260515-08412", trackingCode: "SF-2605-08412", method: "VNPay", amount: 38000, status: "Đã thanh toán", createdAt: "2026-05-15T10:06:00", paidAt: "2026-05-15T10:08:00", providerRef: "PAY-84112015" },
  { id: "CASH-260514-08409", trackingCode: "SF-2605-08409", method: "Tiền mặt", amount: 28000, status: "Thất bại", createdAt: "2026-05-14T14:20:00", failureInfo: "Chưa ghi nhận thanh toán tại điểm gửi. Vui lòng liên hệ nhân viên phụ trách để được hỗ trợ." },
  { id: "VNP-260513-08406", trackingCode: "SF-2605-08406", method: "VNPay", amount: 35000, status: "Đã thanh toán", createdAt: "2026-05-13T10:10:00", paidAt: "2026-05-13T10:12:00", providerRef: "PAY-84006013" },
  { id: "VNP-260512-08402", trackingCode: "SF-2605-08402", method: "VNPay", amount: 30000, status: "Thất bại", createdAt: "2026-05-12T16:35:00", failureInfo: "Phiên giao dịch đã hết hạn trước khi hoàn tất." },
  { id: "CASH-260511-08398", trackingCode: "SF-2605-08398", method: "Tiền mặt", amount: 42000, status: "Đã thanh toán", createdAt: "2026-05-11T13:04:00", paidAt: "2026-05-11T13:46:00" },
  { id: "VNP-260510-08391", trackingCode: "SF-2605-08391", method: "VNPay", amount: 26000, status: "Đang xử lý", createdAt: "2026-05-10T08:51:00" },
]

export type PreviewPaymentState = "success" | "failed" | "verifying" | "expired"
export type PreviewPaymentResult = {
  label: string
  title: string
  message: string
  trackingCode: string
  amount: number
  status: string
  transactionRef?: string
  paidAt?: string
  failureReason?: string
  canRetry: boolean
}

export const previewPaymentResults: Record<PreviewPaymentState, PreviewPaymentResult> = {
  success: { label: "Thanh toán thành công", title: "Thanh toán thành công", message: "Phí vận chuyển đã được ghi nhận. Bạn có thể tiếp tục theo dõi hành trình vận đơn của mình.", trackingCode: "SF-2605-08421", amount: 32000, status: "Đã thanh toán", transactionRef: "VNP-260518-08421", paidAt: "18/05/2026 · 09:14", canRetry: false },
  failed: { label: "Thanh toán thất bại", title: "Thanh toán không thành công", message: "Giao dịch chưa được ghi nhận. Bạn có thể thử lại khi trạng thái vận đơn cho phép.", trackingCode: "SF-2605-08420", amount: 28000, status: "Chưa thanh toán", failureReason: "Giao dịch bị từ chối bởi ngân hàng phát hành.", canRetry: true },
  verifying: { label: "Đang xác minh", title: "Đang xác minh giao dịch", message: "Hệ thống đang kiểm tra kết quả thanh toán với máy chủ. Vui lòng không thanh toán lại trong lúc chờ xác minh.", trackingCode: "SF-2605-08420", amount: 28000, status: "Đang chờ xác minh", canRetry: false },
  expired: { label: "Đã hết hạn hoặc hủy", title: "Giao dịch đã hết hạn hoặc bị hủy", message: "Phiên thanh toán đã kết thúc trước khi hoàn tất. Vận đơn vẫn được giữ để bạn kiểm tra trạng thái.", trackingCode: "SF-2605-08420", amount: 28000, status: "Đã hết hạn / bị hủy", canRetry: true },
}

export type PreviewRefundStatus = "Chờ xử lý" | "Đang xử lý" | "Thành công" | "Thất bại"
export type PreviewRefund = {
  id: string
  trackingCode: string
  paymentRef: string
  method: "VNPay"
  originalAmount: number
  amount: number
  status: PreviewRefundStatus
  reason: string
  cancelledAt: string
  requestedAt: string
  completedAt?: string
  failureInfo?: string
}

export const previewRefunds: PreviewRefund[] = [
  { id: "REF-260518-0421", trackingCode: "SF-2605-08421", paymentRef: "PAY-84521018", method: "VNPay", originalAmount: 32000, amount: 32000, status: "Thành công", reason: "Người gửi yêu cầu hủy trước khi lấy hàng", cancelledAt: "2026-05-18T09:20:00", requestedAt: "2026-05-18T09:21:00", completedAt: "2026-05-18T10:04:00" },
  { id: "REF-260517-0418", trackingCode: "SF-2605-08418", paymentRef: "PAY-84518017", method: "VNPay", originalAmount: 45000, amount: 45000, status: "Đang xử lý", reason: "Thay đổi kế hoạch gửi hàng", cancelledAt: "2026-05-17T11:02:00", requestedAt: "2026-05-17T11:03:00" },
  { id: "REF-260516-0415", trackingCode: "SF-2605-08415", paymentRef: "PAY-84515016", method: "VNPay", originalAmount: 38000, amount: 38000, status: "Chờ xử lý", reason: "Địa chỉ nhận hàng chưa chính xác", cancelledAt: "2026-05-16T14:25:00", requestedAt: "2026-05-16T14:26:00" },
  { id: "REF-260515-0412", trackingCode: "SF-2605-08412", paymentRef: "PAY-84515016", method: "VNPay", originalAmount: 28000, amount: 28000, status: "Thất bại", reason: "Người gửi hủy đơn", cancelledAt: "2026-05-15T10:11:00", requestedAt: "2026-05-15T10:12:00", failureInfo: "Giao dịch hoàn tiền chưa được ngân hàng xác nhận. Hệ thống sẽ tiếp tục cập nhật trạng thái khi có kết quả." },
  { id: "REF-260514-0409", trackingCode: "SF-2605-08409", paymentRef: "PAY-84009014", method: "VNPay", originalAmount: 42000, amount: 42000, status: "Thành công", reason: "Vận đơn được tạo trùng", cancelledAt: "2026-05-14T16:05:00", requestedAt: "2026-05-14T16:06:00", completedAt: "2026-05-14T16:48:00" },
]
