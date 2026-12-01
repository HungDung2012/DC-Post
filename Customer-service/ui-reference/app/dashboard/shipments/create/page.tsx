import type { Metadata } from "next"
import { CreateShipment } from "@/components/customer-dashboard/create-shipment"

export const metadata: Metadata = {
  title: "Tạo vận đơn | ShipFlow",
  description: "Tạo vận đơn ShipFlow qua bốn bước đơn giản.",
}

export default function CreateShipmentPage() {
  return <CreateShipment />
}
