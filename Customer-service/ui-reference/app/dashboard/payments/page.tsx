import type { Metadata } from "next"
import { PaymentsHistory } from "@/components/customer-dashboard/payments-history"

export const metadata: Metadata = {
  title: "Lịch sử thanh toán | ShipFlow",
  description: "Theo dõi các khoản phí vận chuyển và lịch sử thanh toán ShipFlow của bạn.",
}

export default function PaymentsPage() {
  return <PaymentsHistory />
}
