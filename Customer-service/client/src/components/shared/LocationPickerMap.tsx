import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import "leaflet/dist/leaflet.css";
import { Button } from "@/components/ui/button";
import {
  hanoi, nominatimReverseUrl, nominatimSearchUrl, normalizeNominatimResult,
  normalizeNominatimResults, osmAttribution, osmTiles, parseCoordinates,
} from "./location-picker";
import type { Coordinates, LocationResult } from "./location-picker";

type MapPin = {
  label: string;
  latitude?: number | null;
  longitude?: number | null;
  color?: "blue" | "green" | "orange";
  editable?: boolean;
};

const colors = { blue: "#1d4ed8", green: "#047857", orange: "#b45309" };

function position(pin: Coordinates): Leaflet.LatLngTuple {
  return [pin.latitude, pin.longitude];
}

function LeafletSurface({ label, pins, onPinChange }: {
  label: string;
  pins: MapPin[];
  onPinChange?: (pin: Coordinates) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [surface, setSurface] = useState<{ api: typeof Leaflet; map: Leaflet.Map }>();
  const [tilesFailed, setTilesFailed] = useState(false);
  const callback = useRef(onPinChange);
  useEffect(() => { callback.current = onPinChange; }, [onPinChange]);

  const points = pins.flatMap(pin => {
    const coordinates = parseCoordinates(pin.latitude, pin.longitude);
    return coordinates ? [{ ...pin, ...coordinates }] : [];
  });
  const markerKey = JSON.stringify(points);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    let cancelled = false;
    void import("leaflet").then(module => {
      if (cancelled || !container.current) return;
      const api = module.default;
      const map = api.map(container.current, { scrollWheelZoom: false }).setView(position(hanoi), 13);
      api.tileLayer(osmTiles, { attribution: osmAttribution, maxZoom: 19 })
        .on("tileerror", () => setTilesFailed(true))
        .addTo(map);
      map.on("click", (event: Leaflet.LeafletMouseEvent) => {
        const pin = roundedPin(event.latlng.lat, event.latlng.wrap().lng);
        if (pin) callback.current?.(pin);
      });
      const resize = new ResizeObserver(() => map.invalidateSize());
      resize.observe(container.current);
      dispose = () => {
        resize.disconnect();
        map.remove();
      };
      setSurface({ api, map });
    }).catch(() => { if (!cancelled) setTilesFailed(true); });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, []);

  useEffect(() => {
    if (!surface) return;
    const { api, map } = surface;
    const markers: (MapPin & Coordinates)[] = JSON.parse(markerKey);
    const layer = api.layerGroup().addTo(map);
    const locations = markers.map(pin => {
      const location = position(pin);
      const dot = document.createElement("span");
      dot.style.cssText = `display:block;width:20px;height:20px;border:3px solid white;border-radius:50%;background:${colors[pin.color ?? "blue"]};box-shadow:0 1px 5px #334155`;
      const icon = api.divIcon({ className: "", html: dot, iconSize: [20, 20], iconAnchor: [10, 10] });
      const marker = api.marker(location, { icon, title: pin.label, alt: pin.label, draggable: pin.editable })
        .addTo(layer);
      const tooltip = document.createElement("span");
      tooltip.textContent = pin.label;
      marker.bindTooltip(tooltip);
      if (pin.editable) {
        marker.on("dragend", () => {
          const moved = marker.getLatLng().wrap();
          const point = roundedPin(moved.lat, moved.lng);
          if (point) callback.current?.(point);
        });
      }
      return location;
    });
    if (locations.length > 1) map.fitBounds(locations, { padding: [32, 32], maxZoom: 15 });
    else if (locations.length === 1) map.setView(locations[0], Math.max(map.getZoom(), 13));
    return () => { layer.remove(); };
  }, [surface, markerKey]);

  return (
    <div className="space-y-2">
      <div ref={container} role="region" aria-label={label}
        className="relative isolate z-0 h-64 w-full rounded-lg border bg-muted" />
      {tilesFailed && <p role="status" className="text-sm text-muted-foreground">
        Không tải được nền bản đồ. Thông tin địa chỉ và tọa độ vẫn có thể sử dụng.
      </p>}
      {points.length > 0 && <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        {points.map(point => <li key={point.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: colors[point.color ?? "blue"] }} />
          {point.label} · {point.latitude.toFixed(5)}, {point.longitude.toFixed(5)}
        </li>)}
      </ul>}
    </div>
  );
}

export function LocationOverviewMap({ pins, label }: { pins: MapPin[]; label: string }) {
  return pins.some(pin => parseCoordinates(pin.latitude, pin.longitude))
    ? <LeafletSurface label={label} pins={pins} />
    : null;
}

const fallback = "Không tra cứu được trên bản đồ. Bạn vẫn có thể nhập địa chỉ và đặt ghim thủ công.";
const geolocationFailure = "Không lấy được vị trí hiện tại. Bạn có thể chọn vị trí trực tiếp trên bản đồ.";
const geocoder = import.meta.env.VITE_NOMINATIM_BASE_URL;
const lookupCache = new Map<string, unknown>();
let lastLookup = 0;

async function lookup(url: string, signal: AbortSignal): Promise<unknown> {
  if (lookupCache.has(url)) return lookupCache.get(url);
  if (Date.now() - lastLookup < 1000) throw new Error("Geocoding request limit");
  lastLookup = Date.now();
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    referrerPolicy: "strict-origin-when-cross-origin",
  });
  if (!response.ok) throw new Error("Geocoding unavailable");
  const result: unknown = await response.json();
  if (lookupCache.size >= 50) {
    const oldest = lookupCache.keys().next().value;
    if (oldest) lookupCache.delete(oldest);
  }
  lookupCache.set(url, result);
  return result;
}

function roundedPin(latitude: number, longitude: number): Coordinates | null {
  const pin = parseCoordinates(latitude, longitude);
  return pin && { latitude: Number(pin.latitude.toFixed(7)), longitude: Number(pin.longitude.toFixed(7)) };
}

function useLocationPicker(
  pin: Coordinates | null,
  onPinChange: (pin: Coordinates | null) => void,
  onAddressChange: (address: string) => void,
  addressLimit: number,
) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationResult[]>([]);
  const [hint, setHint] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  const selection = useRef(0);
  const current = useRef({ onPinChange, onAddressChange });
  useEffect(() => {
    current.current = { onPinChange, onAddressChange };
  }, [onPinChange, onAddressChange]);
  useEffect(() => () => {
    pending.current?.abort();
    selection.current++;
  }, []);

  function selectPin(next: Coordinates | null) {
    selection.current++;
    pending.current?.abort();
    setBusy(false);
    setHint("");
    setResults([]);
    current.current.onPinChange(next);
  }

  function selectResult(result: LocationResult) {
    selectPin(roundedPin(result.latitude, result.longitude));
    current.current.onAddressChange(result.address.slice(0, addressLimit));
  }

  async function search(reverse = false) {
    if (reverse ? !pin : !query.trim()) return;
    const request = new AbortController();
    selection.current++;
    pending.current?.abort();
    pending.current = request;
    setResults([]);
    setHint("");
    setBusy(true);
    try {
      const url = reverse && pin ? nominatimReverseUrl(pin, geocoder) : nominatimSearchUrl(query, geocoder);
      const response = await lookup(url, request.signal);
      if (request.signal.aborted) return;
      if (reverse) {
        const result = normalizeNominatimResult(response);
        if (result) current.current.onAddressChange(result.address.slice(0, addressLimit));
        else setHint("Chưa tìm thấy địa chỉ cho vị trí này. Vui lòng nhập địa chỉ thủ công.");
      } else {
        const matches = normalizeNominatimResults(response);
        setResults(matches);
        if (!matches.length) setHint("Không tìm thấy địa điểm. Bạn có thể nhập địa chỉ hoặc đặt ghim thủ công.");
      }
    } catch {
      if (!request.signal.aborted) setHint(fallback);
    } finally {
      if (pending.current === request && !request.signal.aborted) setBusy(false);
    }
  }

  function locate() {
    if (!navigator.geolocation) {
      setHint(geolocationFailure);
      return;
    }
    const attempt = ++selection.current;
    setHint("");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (attempt !== selection.current) return;
      const point = roundedPin(coords.latitude, coords.longitude);
      if (point) selectPin(point);
      else setHint(geolocationFailure);
    }, () => {
      if (attempt === selection.current) setHint(geolocationFailure);
    }, { timeout: 10000 });
  }

  return { query, setQuery, results, hint, busy, search, locate, selectResult, selectPin };
}

export function LocationPickerMap({ label, pin, onPinChange, onAddressChange, referencePin }: {
  label: string;
  pin: Coordinates | null;
  onPinChange: (pin: Coordinates | null) => void;
  onAddressChange: (address: string) => void;
  referencePin?: MapPin;
}) {
  const picker = useLocationPicker(pin, onPinChange, onAddressChange, 500);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-44 flex-1 text-sm font-medium">
          Địa điểm cần tìm
          <input className="mt-1 block h-9 w-full rounded-md border bg-background px-3 font-normal"
            value={picker.query} maxLength={255} placeholder="Tên đường, phường/xã hoặc địa danh"
            onChange={event => picker.setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter") {
                event.preventDefault();
                if (!picker.busy) void picker.search();
              }
            }} />
        </label>
        <Button type="button" variant="outline" size="sm" disabled={!picker.query.trim() || picker.busy}
          onClick={() => void picker.search()}>Tìm trên bản đồ</Button>
      </div>
      {picker.results.length > 0 && <ul className="divide-y rounded-md border">
        {picker.results.map(result => <li key={`${result.latitude},${result.longitude}:${result.address}`}>
          <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
            onClick={() => picker.selectResult(result)}>{result.address}</button>
        </li>)}
      </ul>}
      <LeafletSurface label={label} pins={[
        { label: "Vị trí đã ghim", ...pin, editable: true },
        ...(referencePin ? [referencePin] : []),
      ]} onPinChange={picker.selectPin} />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={picker.locate}>Dùng vị trí hiện tại</Button>
        {pin && <>
          <Button type="button" variant="outline" size="sm" disabled={picker.busy}
            onClick={() => void picker.search(true)}>Lấy địa chỉ từ ghim</Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => picker.selectPin(null)}>Bỏ ghim</Button>
        </>}
      </div>
      {picker.busy && <p role="status" className="text-sm text-muted-foreground">Đang tra cứu địa chỉ…</p>}
      {picker.hint && <p role="status" className="text-sm text-muted-foreground">{picker.hint}</p>}
    </div>
  );
}
