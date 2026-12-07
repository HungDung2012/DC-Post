import type { GpsAvailability, GpsLocation, ShipmentGps } from "./types.ts";

interface GpsShipmentContext {
  shipment: { cancellationStatus: string; syncStatus: string };
  tracking: { sourceStatus: string | null };
}
const terminalStatuses = new Set(["DELIVERED", "RETURNED", "CANCELLED"]);
const movingStatuses = new Set(["IN_TRANSIT", "OUT_FOR_DELIVERY"]);
const permanentErrors = new Set([400, 401, 403, 404, 429]);

export function isTerminalShipment(detail: GpsShipmentContext | undefined) {
  return Boolean(detail && (
    detail.shipment.cancellationStatus === "CONFIRMED" ||
    detail.shipment.syncStatus === "CANCELLED" ||
    terminalStatuses.has(detail.tracking.sourceStatus ?? "")
  ));
}

export function gpsRefreshInterval(
  detail: GpsShipmentContext | undefined,
  gps: ShipmentGps | undefined,
  errorStatus?: number,
  hasError = false,
): number | false {
  if (!detail || isTerminalShipment(detail) || gps?.availability === "COMPLETED" ||
      terminalStatuses.has(gps?.sourceStatus ?? "") || permanentErrors.has(errorStatus ?? 0)) return false;
  if (errorStatus || hasError) return 30000;
  return gps && ["AVAILABLE", "STALE", "NO_LOCATION", "NOT_IN_TRANSIT"].includes(gps.availability)
    ? 15000 : 30000;
}

function validLocation(location: GpsLocation | null | undefined, now: number): location is GpsLocation {
  if (!location || !Number.isFinite(location.latitude) || !Number.isFinite(location.longitude) ||
      Math.abs(location.latitude) > 90 || Math.abs(location.longitude) > 180 ||
      (location.accuracyM !== null && (!Number.isFinite(location.accuracyM) || location.accuracyM < 0))) return false;
  const recorded = Date.parse(location.recordedAt);
  const received = Date.parse(location.receivedAt);
  return Number.isFinite(recorded) && Number.isFinite(received) && recorded <= received &&
    recorded <= now + 60000 && received <= now + 60000;
}

export function gpsAvailability(
  detail: GpsShipmentContext | undefined, gps: ShipmentGps | undefined,
  hasError = false, now = Date.now(),
): GpsAvailability | null {
  if (isTerminalShipment(detail)) return "COMPLETED";
  if (!detail || hasError) return "UNAVAILABLE";
  if (!gps) return null;
  if (terminalStatuses.has(gps.sourceStatus ?? "")) return "COMPLETED";
  if (gps.availability !== "AVAILABLE" && gps.availability !== "STALE") return gps.availability;
  if (!movingStatuses.has(gps.sourceStatus ?? "") || !validLocation(gps.location, now)) return "UNAVAILABLE";
  return gps.availability === "STALE" || now - Date.parse(gps.location.recordedAt) > 120000 ? "STALE" : "AVAILABLE";
}

export function visibleGpsLocation(
  detail: GpsShipmentContext | undefined, gps: ShipmentGps | undefined,
  hasError = false, now = Date.now(),
): GpsLocation | null {
  const availability = gpsAvailability(detail, gps, hasError, now);
  return availability === "AVAILABLE" || availability === "STALE" ? gps?.location ?? null : null;
}
