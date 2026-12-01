import type { Metadata } from "next"
import { ShipmentsManagement } from "@/components/customer-dashboard/shipments-management"

export const metadata: Metadata = {
  title: "Quản lý vận đơn | ShipFlow",
  description: "Theo dõi và quản lý các vận đơn ShipFlow của bạn.",
}

export default function ShipmentsPage() {
  return <ShipmentsManagement />
}
