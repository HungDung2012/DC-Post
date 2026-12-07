import { http } from "@/lib/http";
import { safeId } from "@/lib/format";
import type {
  CancellationResponse,
  CreateShipmentRequest,
  FeeQuote,
  ShipmentCreated,
  ShipmentDetail,
  ShipmentFilters,
  ShipmentList,
  ShipmentGps,
} from "./types";
const path = "/api/v1/customer/shipments";
export async function listShipments(
  params: ShipmentFilters,
  signal?: AbortSignal,
) {
  return (await http.get<ShipmentList>(path, { params, signal })).data;
}
export async function getShipment(id: number, signal?: AbortSignal) {
  if (!safeId(id)) throw new Error("Invalid shipment identifier");
  const data = (await http.get<ShipmentDetail>(`${path}/${id}`, { signal }))
    .data;
  if (!safeId(data.shipment.shipmentId) || data.shipment.shipmentId !== id)
    throw new Error("Invalid shipment response identifier");
  return data;
}
export async function getShipmentGps(id: number, signal?: AbortSignal) {
  if (!safeId(id)) throw new Error("Invalid shipment identifier");
  return (await http.get<ShipmentGps>(`${path}/${id}/gps`, { signal })).data;
}
export async function createShipment(body: CreateShipmentRequest, key: string) {
  const data = (
    await http.post<ShipmentCreated>(path, body, {
      headers: { "Idempotency-Key": key },
    })
  ).data;
  if (!safeId(data.shipmentId))
    throw new Error("Invalid shipment response identifier");
  return data;
}
export async function cancelShipment(id: number, reason: string, key: string) {
  if (!safeId(id)) throw new Error("Invalid shipment identifier");
  return (
    await http.post<CancellationResponse>(
      `${path}/${id}/cancellations`,
      { reason },
      { headers: { "Idempotency-Key": key } },
    )
  ).data;
}
export async function quoteShipment(
  body: Pick<CreateShipmentRequest, "sender" | "recipient" | "parcel">,
  signal?: AbortSignal,
) {
  return (
    await http.post<FeeQuote>(
      "/api/v1/customer/quotes",
      {
        originAddress: body.sender.address,
        destinationAddress: body.recipient.address,
        parcel: body.parcel,
      },
      { signal },
    )
  ).data;
}
