import { http } from "@/lib/http";

export interface PublicTracking {
  trackingCode: string;
  sourceStatus: string;
  updatedAt: string | null;
  publicEvents: { sourceStatus: string; occurredAt: string; area: string | null }[];
}

export interface DropOffWarehouse {
  warehouseId: number;
  name: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  addressNote?: string | null;
}

export interface DropOffWarehouses {
  items: DropOffWarehouse[];
}

export async function getPublicTracking(code: string, signal?: AbortSignal) {
  return (await http.get<PublicTracking>(`/api/v1/public/tracking/${encodeURIComponent(code)}`, { signal })).data;
}

export async function getDropOffWarehouses(signal?: AbortSignal) {
  return (await http.get<DropOffWarehouses>("/api/v1/public/warehouses/drop-off", { signal })).data;
}
