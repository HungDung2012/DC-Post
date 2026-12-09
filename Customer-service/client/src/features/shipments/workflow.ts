import type { ShipmentForm } from "./schemas";
import type { CreateShipmentRequest, Decimal } from "./types";

const terminal = new Set(["DELIVERED", "RETURNED", "CANCELLED"]);
const stoppedByHttp = (status?: number) =>
  status != null && [400, 401, 403, 404, 429].includes(status);

export function createShipmentBody(form: ShipmentForm, confirmedFee: Decimal): CreateShipmentRequest {
  return {
    ...form,
    dropOffWarehouseId: form.pickupMethod === "DROP_OFF" ? form.dropOffWarehouseId ?? null : null,
    confirmedFee,
  };
}

export function publicTrackingRefreshInterval(sourceStatus?: string | null, errorStatus?: number): number | false {
  if (!sourceStatus || terminal.has(sourceStatus) || stoppedByHttp(errorStatus)) return false;
  return 15000;
}

export function shipmentRefreshInterval(
  detail?: {
    shipment: { syncStatus: string; cancellationStatus: string };
    tracking: { sourceStatus: string | null };
  },
  errorStatus?: number,
): number | false {
  if (!detail || stoppedByHttp(errorStatus)) return false;
  const { shipment, tracking } = detail;
  if (shipment.cancellationStatus === "CONFIRMED" || shipment.syncStatus === "CANCELLED") return false;
  if (["REQUESTED", "UNKNOWN"].includes(shipment.cancellationStatus)) return 15000;
  if (tracking.sourceStatus && terminal.has(tracking.sourceStatus)) return false;
  if (shipment.syncStatus === "BLOCKED") return false;
  return shipment.syncStatus === "SYNCED" ? 15000 : 30000;
}
