import type { Metadata } from "next"
import { RegistrationPage } from "@/components/auth-pages"

export const metadata: Metadata = {
  title: "Tạo tài khoản | ShipFlow",
  description: "Tạo tài khoản ShipFlow để bắt đầu gửi hàng và theo dõi hành trình thuận tiện.",
}

export default function Page() {
  return <RegistrationPage />
}
