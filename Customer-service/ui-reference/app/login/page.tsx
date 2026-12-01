import type { Metadata } from "next"
import { LoginPage } from "@/components/auth-pages"

export const metadata: Metadata = {
  title: "Đăng nhập | ShipFlow",
  description: "Đăng nhập ShipFlow để tiếp tục quản lý hành trình giao hàng của bạn.",
}

export default function Page() {
  return <LoginPage />
}
