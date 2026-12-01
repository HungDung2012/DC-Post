import type { Metadata } from "next"

import { CustomerDashboard } from "@/components/customer-dashboard/customer-dashboard"

export const metadata: Metadata = {
  title: "Tổng quan khách hàng | ShipFlow",
  description: "Theo dõi vận đơn và hoạt động gửi hàng của bạn trên ShipFlow.",
}

export default function DashboardPage() {
  return <CustomerDashboard />
}
