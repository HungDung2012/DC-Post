const labels: Record<string, string> = {
  CASH: "Tiền mặt",
  VNPAY: "VNPay Sandbox",
  PENDING: "Đang chờ xử lý",
  UNKNOWN: "Chưa xác định",
  PAID: "Đã thanh toán",
  FAILED: "Thất bại",
  EXPIRED: "Hết hạn",
  PROCESSING: "Đang xử lý",
  SUCCESS: "Đã hoàn tiền",
  WAITING_PAYMENT: "Chờ thanh toán",
  SYNCED: "Đã đồng bộ",
  BLOCKED: "Đồng bộ bị chặn",
  CANCELLED: "Đã hủy",
  NONE: "Chưa yêu cầu hủy",
  REQUESTED: "Đã yêu cầu hủy",
  CONFIRMED: "Đã xác nhận hủy",
  REJECTED: "Từ chối hủy",
  HOME_PICKUP: "Lấy hàng tận nơi",
  DROP_OFF: "Gửi tại bưu cục",
  CREATED: "Đã tiếp nhận vận đơn",
  IN_TRANSIT: "Đang vận chuyển",
  AT_WAREHOUSE: "Đã đến kho",
  OUT_FOR_DELIVERY: "Đang giao hàng",
  DELIVERED: "Đã giao hàng",
  DELIVERY_FAILED: "Giao hàng thất bại",
  RETURNED: "Đã hoàn hàng",
};
export function StatusBadge({ value }: { value: string }) {
  const tone = ["PAID", "SUCCESS", "SYNCED", "DELIVERED"].includes(value)
    ? "success"
    : ["FAILED", "BLOCKED", "REJECTED", "DELIVERY_FAILED"].includes(value)
      ? "danger"
      : "neutral";
  return (
    <span className={`status-badge status-${tone}`}>
      {labels[value] ?? value}
    </span>
  );
}
