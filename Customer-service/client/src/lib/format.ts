import axios from "axios";
export function money(value: number | string) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(Number(value));
}
export function dateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        dateStyle: "short",
        timeStyle: "short",
      }).format(date);
}
export function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response?.status === 404)
      return "Không tìm thấy dữ liệu hoặc bạn không có quyền truy cập.";
    if (error.response?.status === 429)
      return "Bạn thao tác quá nhanh. Vui lòng đợi trước khi thử lại.";
    if (error.response?.status === 401)
      return "Thông tin đăng nhập hoặc phiên không hợp lệ. Vui lòng đăng nhập lại.";
    if (
      error.response?.data?.detail &&
      typeof error.response.data.detail === "string"
    )
      return error.response.data.detail;
    if (!error.response)
      return "Không kết nối được dịch vụ. Vui lòng kiểm tra kết nối và thử lại.";
  }
  if (
    error instanceof Error &&
    error.message.startsWith("Không lưu được thông tin giao dịch")
  )
    return error.message;
  return "Chưa thể hoàn tất thao tác. Vui lòng thử lại.";
}
export function safeId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
export function safeReturnTo(value: string | null) {
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\u0000-\u001f]/.test(value)
  )
    return "/dashboard";
  try {
    const url = new URL(value, window.location.origin);
    if (
      url.origin !== window.location.origin ||
      !/^\/dashboard(?:\/(?:shipments(?:\/(?:create|[1-9]\d*))?|payments(?:\/result)?|payment-result|refunds|profile|change-password))?$/.test(
        url.pathname,
      )
    )
      return "/dashboard";
    return url.pathname + url.search;
  } catch {
    return "/dashboard";
  }
}
