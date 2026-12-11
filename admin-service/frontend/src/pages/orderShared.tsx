export const statusLabel: Record<string, string> = {
  PENDING_PICKUP: 'Chờ lấy hàng',
  PICKED_UP: 'Đã lấy hàng',
  IN_WAREHOUSE: 'Đã nhập kho',
  OUT_WAREHOUSE: 'Đã xuất kho',
  WAITING_DELIVERY: 'Chờ giao',
  DELIVERING: 'Đang giao hàng',
  DELIVERED: 'Giao thành công',
  FAILED: 'Giao thất bại',
  CANCELLED: 'Đã hủy',
}

export const statusColor: Record<string, string> = {
  PENDING_PICKUP: 'gold',
  PICKED_UP: 'purple',
  IN_WAREHOUSE: 'cyan',
  OUT_WAREHOUSE: 'geekblue',
  WAITING_DELIVERY: 'blue',
  DELIVERING: 'processing',
  DELIVERED: 'success',
  FAILED: 'error',
  CANCELLED: 'default',
}

export const money = (value: number) => `${Number(value || 0).toLocaleString('vi-VN')} ₫`
