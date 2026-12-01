import type { Metadata } from "next"
import PublicTrackingPage from "@/components/public-tracking-page"

export const metadata: Metadata = {
  title: "Tra cứu vận đơn | ShipFlow",
  description: "Tra cứu hành trình và trạng thái vận chuyển đơn hàng ShipFlow.",
}

export default function Page() {
  return <PublicTrackingPage />
}
