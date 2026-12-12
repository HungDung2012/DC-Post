export type Coordinates = { latitude: number; longitude: number };
export type LocationResult = Coordinates & { address: string };

export const hanoi: Coordinates = { latitude: 21.0285, longitude: 105.8542 };
export const osmTiles = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const osmAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function coordinateNumber(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim())) {
    return Number(value);
  }
  return NaN;
}

export function parseCoordinates(latitude: unknown, longitude: unknown): Coordinates | null {
  const lat = coordinateNumber(latitude);
  const lng = coordinateNumber(longitude);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { latitude: lat, longitude: lng } : null;
}

export function nominatimSearchUrl(query: string, base = "https://nominatim.openstreetmap.org"): string {
  const params = new URLSearchParams({ format: "json", limit: "5", countrycodes: "vn", q: query.trim() });
  return `${base.replace(/\/$/, "")}/search?${params}`;
}

export function nominatimReverseUrl({ latitude, longitude }: Coordinates, base = "https://nominatim.openstreetmap.org"): string {
  const params = new URLSearchParams({ format: "json", lat: String(latitude), lon: String(longitude) });
  return `${base.replace(/\/$/, "")}/reverse?${params}`;
}

export function normalizeNominatimResult(value: unknown): LocationResult | null {
  if (typeof value !== "object" || value === null) return null;
  const { lat, lon, display_name } = value as Record<string, unknown>;
  const pin = parseCoordinates(lat, lon);
  const address = typeof display_name === "string" ? display_name.trim() : "";
  return pin && address ? { ...pin, address } : null;
}

export function normalizeNominatimResults(value: unknown): LocationResult[] {
  return Array.isArray(value) ? value.map(normalizeNominatimResult).filter(result => result !== null) : [];
}
