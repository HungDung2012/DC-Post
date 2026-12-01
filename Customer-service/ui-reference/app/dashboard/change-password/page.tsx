import type { Metadata } from "next"
import { ChangePasswordPage } from "@/components/customer-dashboard/change-password-page"

export const metadata: Metadata = {
  title: "Đổi mật khẩu | ShipFlow",
  description: "Cập nhật mật khẩu và xem các gợi ý bảo vệ tài khoản ShipFlow.",
}

export default function CustomerChangePasswordPage() {
  return <ChangePasswordPage />
}
