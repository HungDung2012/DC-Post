import type { Metadata } from "next"
import { ShipmentDetails } from "@/components/customer-dashboard/shipment-details"

export const metadata: Metadata = {
  title: "Chi tiết vận đơn | ShipFlow",
  description: "Theo dõi chi tiết trạng thái, thanh toán và hành trình vận chuyển của vận đơn ShipFlow.",
}

export default async function ShipmentDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ShipmentDetails shipmentId={decodeURIComponent(id)} />
}
