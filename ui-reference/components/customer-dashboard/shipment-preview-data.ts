export const senderProfilePreview = {
  fullName: "Nguyễn Minh Anh",
  phone: "090 123 4567",
  address: "28 Nguyễn Huệ, phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
}

export const postOfficePreview = [
  { id: "q1", name: "Bưu cục Quận 1 — Nguyễn Huệ", address: "12 Nguyễn Huệ, phường Bến Nghé, Quận 1" },
  { id: "q3", name: "Bưu cục Quận 3 — Võ Văn Tần", address: "156 Võ Văn Tần, phường Võ Thị Sáu, Quận 3" },
  { id: "bt", name: "Bưu cục Bình Thạnh — Điện Biên Phủ", address: "220 Điện Biên Phủ, phường 17, Bình Thạnh" },
  { id: "pn", name: "Bưu cục Phú Nhuận — Phan Xích Long", address: "48 Phan Xích Long, phường 3, Phú Nhuận" },
]

// Mô phỏng phản hồi từ dịch vụ báo giá bên ngoài; không tính phí ở giao diện.
export async function requestShippingFeePreview(): Promise<number> {
  await new Promise((resolve) => window.setTimeout(resolve, 750))
  if (Math.random() < 0.08) throw new Error("Chưa thể kết nối dịch vụ báo giá.")
  return 32_000
}
