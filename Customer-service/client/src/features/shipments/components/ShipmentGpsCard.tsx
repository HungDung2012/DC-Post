import { Component, lazy, Suspense, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import axios from "axios";
import { MapPin, RefreshCw } from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { dateTime } from "@/lib/format";
import { getShipmentGps } from "../api";
import { gpsAvailability, gpsRefreshInterval, isTerminalShipment, visibleGpsLocation } from "../gps";
import type { GpsAvailability, ShipmentDetail } from "../types";
import styles from "./shipment-gps.module.css";

const GpsMap = lazy(() => import("./ShipmentGpsMap"));
// Suspense covers loading; a failed chunk or map initialization needs its own
// boundary so parcel details and the actual coordinates remain readable.
class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <p className={styles.description}>Không tải được bản đồ. Hãy tải lại trang hoặc mở liên kết vị trí bên dưới.</p>
      : this.props.children;
  }
}
const messages: Record<GpsAvailability, string> = {
  AVAILABLE: "Vị trí gần nhất của người giao đơn hàng. Tự cập nhật mỗi 15 giây.",
  STALE: "Vị trí này đã hơn 2 phút chưa được cập nhật; có thể không còn là vị trí hiện tại.",
  NOT_SYNCED: "Có thể theo dõi vị trí sau khi vận đơn được tiếp nhận.",
  NOT_ASSIGNED: "Vận đơn chưa được gán người giao hàng.",
  NOT_IN_TRANSIT: "Vị trí sẽ hiển thị khi vận đơn đang vận chuyển hoặc đang giao hàng.",
  NO_LOCATION: "Chưa nhận được GPS từ người giao hàng. Hệ thống sẽ tự kiểm tra lại.",
  COMPLETED: "Vận đơn đã kết thúc. Theo dõi vị trí đã dừng.",
  UNAVAILABLE: "Tạm thời không lấy được vị trí. Vui lòng thử lại sau.",
};

export function ShipmentGpsCard({ id, detail }: { id: number; detail: ShipmentDetail }) {
  const { account } = useAuth();
  const query = useQuery({
    queryKey: ["shipment-gps", account?.id, id],
    queryFn: ({ signal }) => getShipmentGps(id, signal),
    enabled: Boolean(account) && !isTerminalShipment(detail),
    retry: false,
    staleTime: 10000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: (q) => gpsRefreshInterval(detail, q.state.data,
      axios.isAxiosError(q.state.error) ? q.state.error.response?.status : undefined, q.state.error != null) !== false,
    refetchInterval: (q) => gpsRefreshInterval(detail, q.state.data,
      axios.isAxiosError(q.state.error) ? q.state.error.response?.status : undefined, q.state.error != null),
    refetchIntervalInBackground: false,
  });
  const availability = gpsAvailability(detail, query.data, query.isError);
  const location = visibleGpsLocation(detail, query.data, query.isError);
  return (
    <Card className={styles.card}>
      <CardHeader className={styles.header}>
        <CardTitle className={styles.title}><MapPin aria-hidden="true" /> Vị trí vận đơn</CardTitle>
        {availability !== "COMPLETED" && <Button variant="outline" size="sm" disabled={query.isFetching}
          onClick={() => query.refetch()} aria-label="Làm mới vị trí vận đơn">
          <RefreshCw aria-hidden="true" /> Làm mới vị trí
        </Button>}
      </CardHeader>
      <CardContent className={styles.content}>
        <p role="status" className={availability === "STALE" ? styles.warning : styles.description}>
          {availability ? messages[availability] : "Đang lấy vị trí vận đơn…"}
        </p>
        {location && <>
          <MapBoundary>
            <Suspense fallback={<p>Đang tải bản đồ…</p>}>
              <GpsMap latitude={location.latitude} longitude={location.longitude} />
            </Suspense>
          </MapBoundary>
          <div className={styles.meta}>
            <span>GPS ghi nhận: <time dateTime={location.recordedAt}>{dateTime(location.recordedAt)}</time></span>
            <span>Tọa độ: {location.latitude.toFixed(6)}, {location.longitude.toFixed(6)}</span>
            {location.accuracyM !== null && <span>Độ chính xác: khoảng {Math.round(location.accuracyM)} m</span>}
            <a href={`https://www.openstreetmap.org/?mlat=${location.latitude}&mlon=${location.longitude}#map=16/${location.latitude}/${location.longitude}`}
              target="_blank" rel="noopener noreferrer">Mở vị trí trên OpenStreetMap</a>
          </div>
        </>}
      </CardContent>
    </Card>
  );
}
