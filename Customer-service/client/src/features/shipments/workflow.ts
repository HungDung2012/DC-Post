import type { ShipmentForm } from "./schemas";
import type { Contact, CreateShipmentRequest, Decimal, ShippingPayer } from "./types";

const terminal = new Set(["DELIVERED", "RETURNED", "CANCELLED"]);
const stoppedByHttp = (status?: number) =>
  status != null && [400, 401, 403, 404, 429].includes(status);

function shipmentContact({ latitude, longitude, addressNote, ...contact }: Contact): Contact {
  return {
    ...contact,
    ...(latitude != null && longitude != null ? { latitude, longitude } : {}),
    ...(addressNote?.trim() ? { addressNote: addressNote.trim() } : {}),
  };
}

export function shipmentContentKey({
  sender, recipient, parcel, items, pickupMethod, dropOffWarehouseId, note,
  shippingPayer = "SENDER", hasCod, codAmount,
}: ShipmentForm): string {
  return JSON.stringify({
    sender: shipmentContact(sender), recipient: shipmentContact(recipient), parcel, items, pickupMethod, dropOffWarehouseId, note,
    shippingPayer, codAmount: hasCod ? codAmount : "0",
  });
}

export function canCancelShipment(cancellationStatus: string, sourceStatus?: string | null): boolean {
  return cancellationStatus === "NONE" &&
    (sourceStatus == null || (sourceStatus !== "OUT_FOR_DELIVERY" && !terminal.has(sourceStatus)));
}

export function createShipmentBody(
  { hasCod, codAmount, shippingPayer = "SENDER", ...form }: ShipmentForm,
  confirmedFee: Decimal,
): CreateShipmentRequest {
  return {
    ...form,
    sender: shipmentContact(form.sender),
    recipient: shipmentContact(form.recipient),
    dropOffWarehouseId: form.pickupMethod === "DROP_OFF" ? form.dropOffWarehouseId ?? null : null,
    shippingPayer,
    codAmount: hasCod ? codAmount ?? "0" : "0",
    confirmedFee,
  };
}

export function recipientCollectTotal(
  shippingFee: Decimal, shippingPayer: ShippingPayer = "SENDER", codAmount: Decimal = 0,
): number {
  return (shippingPayer === "RECIPIENT" ? Number(shippingFee) : 0) + Number(codAmount);
}

export function shippingPayerLabel(shippingPayer?: ShippingPayer): string {
  return shippingPayer === "RECIPIENT" ? "Người nhận" : "Người gửi";
}

export function applyDropOffSender(
  sender: Contact,
  dropOff?: { name: string; address: string; latitude?: number | null; longitude?: number | null } | null,
): Contact {
  if (!dropOff) {
    return {
      ...sender,
      address: "",
      latitude: null,
      longitude: null,
      addressNote: "",
    };
  }
  const hasCoords = dropOff.latitude != null && dropOff.longitude != null;
  return {
    ...sender,
    address: dropOff.address,
    latitude: hasCoords ? dropOff.latitude : null,
    longitude: hasCoords ? dropOff.longitude : null,
    addressNote: "",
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
