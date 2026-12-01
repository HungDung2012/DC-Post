import type { Metadata } from "next"
import { ProfilePage } from "@/components/customer-dashboard/profile-page"

export const metadata: Metadata = {
  title: "Thông tin cá nhân | ShipFlow",
  description: "Quản lý thông tin tài khoản và địa chỉ gửi hàng mặc định trên ShipFlow.",
}

export default function CustomerProfilePage() {
  return <ProfilePage />
}
