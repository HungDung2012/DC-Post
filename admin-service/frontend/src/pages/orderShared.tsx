export const statusLabel: Record<string, string> = {
  PENDING_PICKUP: 'Chờ lấy hàng',
  PICKED_UP: 'Đã lấy hàng',
  DELIVERING: 'Đang giao hàng',
  DELIVERED: 'Giao thành công',
  FAILED: 'Giao thất bại',
  RETURNED: 'Đã hoàn trả',
  CANCELLED: 'Đã hủy',
}

export const statusColor: Record<string, string> = {
  PENDING_PICKUP: 'gold',
  PICKED_UP: 'purple',
  DELIVERING: 'processing',
  DELIVERED: 'success',
  FAILED: 'error',
  RETURNED: 'default',
  CANCELLED: 'default',
}

export const money = (value: number) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`
