import type { Metadata } from "next"
import { RefundsHistory } from "@/components/customer-dashboard/refunds-history"

export const metadata: Metadata = {
  title: "Lịch sử hoàn tiền | ShipFlow",
  description: "Theo dõi trạng thái hoàn tiền tự động cho các vận đơn ShipFlow đủ điều kiện.",
}

export default function RefundsPage() {
  return <RefundsHistory />
}
