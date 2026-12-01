import type { Metadata } from "next"
import { PaymentResult } from "@/components/customer-dashboard/payment-result"

export const metadata: Metadata = {
  title: "Kết quả thanh toán | ShipFlow",
  description: "Theo dõi trạng thái thanh toán phí vận chuyển trên ShipFlow.",
}

export default function PaymentResultPage() {
  return <PaymentResult />
}
