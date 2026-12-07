import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import styles from "./shipment-gps.module.css";

export default function ShipmentGpsMap({ latitude, longitude }: { latitude: number; longitude: number }) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const marker = useRef<L.CircleMarker | null>(null);
  const [tilesFailed, setTilesFailed] = useState(false);
  const initialPoint = useRef<L.LatLngTuple>([latitude, longitude]);
  useEffect(() => {
    if (!container.current) return;
    const instance = L.map(container.current, { scrollWheelZoom: false }).setView(initialPoint.current, 15);
    map.current = instance;
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(instance);
    tiles.on("tileerror", () => setTilesFailed(true));
    marker.current = L.circleMarker(initialPoint.current, {
      radius: 9, color: "#1d4ed8", weight: 3, fillColor: "#60a5fa", fillOpacity: 0.9,
    }).addTo(instance).bindTooltip("Vị trí GPS gần nhất của người giao hàng");
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current);
    return () => {
      resize.disconnect();
      instance.remove();
      marker.current = null;
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const point: L.LatLngTuple = [latitude, longitude];
    marker.current?.setLatLng(point);
    map.current?.panTo(point);
  }, [latitude, longitude]);
  return <>
    <div ref={container} className={styles.map} role="region" aria-label="Bản đồ vị trí GPS gần nhất của người giao hàng" />
    {tilesFailed && <p className={styles.description}>Không tải được nền bản đồ. Bạn vẫn có thể xem tọa độ và mở liên kết vị trí bên dưới.</p>}
  </>;
}
