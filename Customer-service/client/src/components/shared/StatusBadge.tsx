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
};
export function StatusBadge({ value }: { value: string }) {
  const tone = ["PAID", "SUCCESS", "SYNCED"].includes(value)
    ? "success"
    : ["FAILED", "BLOCKED", "REJECTED"].includes(value)
      ? "danger"
      : "neutral";
  return (
    <span className={`status-badge status-${tone}`}>
      {labels[value] ?? value}
    </span>
  );
}
