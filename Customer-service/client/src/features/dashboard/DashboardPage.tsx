import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  CalendarDays,
  Clock3,
  Package,
  Plus,
  Truck,
  CheckCircle2,
  XCircle,
  CreditCard,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { useAuth } from "@/features/auth/AuthProvider";
import { http } from "@/lib/http";
import { money, dateTime, safeId } from "@/lib/format";
import styles from "./dashboard.module.css";
interface Dashboard {
  timezone: string;
  fromDate: string;
  toDate: string;
  createdFrom: string;
  createdBefore: string;
  totalShipments: number;
  paidShippingFee: number;
  currency: string;
  createdSeries: { date: string; count: number }[];
  recentShipments: {
    shipmentId: number;
    trackingCode: string;
    recipientName: string;
    createdAt: string;
  }[];
  shippingMetricsAvailability: "AVAILABLE" | "UNAVAILABLE";
  shippingMetrics: {
    total: number;
    created: number;
    inTransit: number;
    delivered: number;
    failed: number;
    cancelled: number;
  } | null;
}
export function DashboardPage() {
  const { account } = useAuth();
  const [days, setDays] = useState(30);
  const query = useQuery({
    queryKey: ["dashboard", account?.id, days],
    queryFn: async ({ signal }) =>
      (
        await http.get<Dashboard>("/api/v1/customer/dashboard", {
          signal,
          params: { days },
        })
      ).data,
    enabled: Boolean(account),
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const shipping = query.data?.shippingMetricsAvailability === "AVAILABLE"
    ? query.data.shippingMetrics : null;
  const shippingGroups = shipping ? [
    { name: "Chờ vận chuyển", value: shipping.created, color: "#94a3b8" },
    { name: "Đang vận chuyển", value: shipping.inTransit, color: "#0ea5e9" },
    { name: "Đã giao", value: shipping.delivered, color: "#10b981" },
    { name: "Giao thất bại / hoàn hàng", value: shipping.failed, color: "#f43f5e" },
    { name: "Đã hủy", value: shipping.cancelled, color: "#64748b" },
  ] : [];
  const shippingCaption = shipping ? "Đơn đã được bên vận chuyển tiếp nhận" : "Chưa lấy được dữ liệu vận chuyển";
  const metrics = [
    {
      title: "Tổng vận đơn",
      value: query.data?.totalShipments.toLocaleString("vi-VN") ?? "—",
      caption: "Đơn được tạo trong khoảng ngày",
      icon: Package,
      tone: "iconBlue",
    },
    { title: "Chờ vận chuyển", value: shipping?.created, caption: shippingCaption, icon: Clock3, tone: "iconAmber" },
    { title: "Đang vận chuyển", value: shipping?.inTransit, caption: shippingCaption, icon: Truck, tone: "iconIndigo" },
    { title: "Giao thành công", value: shipping?.delivered, caption: shippingCaption, icon: CheckCircle2, tone: "iconGreen" },
    { title: "Giao thất bại / hoàn hàng", value: shipping?.failed, caption: shippingCaption, icon: XCircle, tone: "iconRed" },
    { title: "Đã hủy", value: shipping?.cancelled, caption: shippingCaption, icon: XCircle, tone: "iconSlate" },
    {
      title: "Phí đã thanh toán",
      value: query.data ? money(query.data.paidShippingFee) : "—",
      caption: "Theo thời điểm thanh toán; chưa trừ hoàn tiền",
      icon: CreditCard,
      tone: "iconBlue",
    },
  ];
  return (
    <main className={styles.dashboardContent}>
      <section className={styles.welcomeSection}>
        <div>
          <p className={styles.eyebrow}>TỔNG QUAN CỦA BẠN</p>
          <h1>Xin chào, {account?.fullName}!</h1>
          <p className={styles.welcomeCopy}>
            Quản lý hành trình giao hàng của bạn, tất cả trong một nơi.
          </p>
        </div>
        <Link
          className="button button-primary"
          to="/dashboard/shipments/create"
        >
          <Plus size={16} />
          Tạo vận đơn
        </Link>
      </section>
      <div className={styles.toolbar}>
        <div className={styles.sectionHeading}>
          <h2>Hoạt động vận chuyển</h2>
          <span>
            {query.data
              ? `${query.data.fromDate} — ${query.data.toDate} · Giờ Việt Nam`
              : "Thống kê theo khoảng ngày"}
          </span>
        </div>
        <label className={styles.rangeControl}>
          <CalendarDays />
          <select
            aria-label="Khoảng thống kê"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {[7, 30, 90].map((value) => (
              <option key={value} value={value}>
                {value} ngày gần nhất
              </option>
            ))}
          </select>
        </label>
      </div>
      <AsyncState
        loading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
      >
        {query.data && (
          <>
            <div className={styles.statGrid}>
              {metrics.map((metric) => (
                <Card className={styles.metricCard} key={metric.title}>
                  <CardHeader className={styles.metricHeader}>
                    <CardTitle className={styles.metricTitle}>
                      {metric.title}
                    </CardTitle>
                    <span
                      className={`${styles.metricIcon} ${styles[metric.tone]}`}
                    >
                      <metric.icon />
                    </span>
                  </CardHeader>
                  <CardContent className={styles.metricContent}>
                    <strong className={styles.metricValue}>
                      {metric.value ?? "—"}
                    </strong>
                    <span className={styles.metricCaption}>
                      {metric.caption ?? "Chờ tích hợp dữ liệu vận chuyển"}
                    </span>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className={styles.chartGrid}>
              <Card className={styles.panel}>
                <CardHeader>
                  <CardTitle className={styles.panelTitle}>
                    Số vận đơn được tạo
                  </CardTitle>
                  <p className={styles.panelDescription}>
                    Thống kê theo ngày tại Việt Nam
                  </p>
                </CardHeader>
                <CardContent className={styles.chartCardContent}>
                  <div
                    className="chart-container"
                    role="img"
                    aria-label={`Biểu đồ ${query.data.totalShipments} vận đơn được tạo trong ${days} ngày`}
                  >
                    <ResponsiveContainer width="100%" height={240}>
                      <AreaChart data={query.data.createdSeries}>
                        <defs>
                          <linearGradient
                            id="created-fill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#2563eb"
                              stopOpacity={0.22}
                            />
                            <stop
                              offset="100%"
                              stopColor="#2563eb"
                              stopOpacity={0.01}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} stroke="#edf1f6" />
                        <XAxis
                          dataKey="date"
                          tickFormatter={(value) => String(value).slice(5)}
                          tick={{ fontSize: 10 }}
                          minTickGap={30}
                        />
                        <YAxis
                          allowDecimals={false}
                          width={30}
                          tick={{ fontSize: 10 }}
                        />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="count"
                          name="Vận đơn được tạo"
                          stroke="#2563eb"
                          fill="url(#created-fill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
              <Card className={styles.panel}>
                <CardHeader>
                  <CardTitle className={styles.panelTitle}>
                    Phân bố trạng thái giao hàng
                  </CardTitle>
                </CardHeader>
                <CardContent className={styles.distributionContent}>
                  {shipping ? (
                    <>
                      <p className={styles.panelDescription}>{shipping.total} vận đơn đã được tiếp nhận trong kỳ</p>
                      <ul className={styles.distributionLegend} aria-label="Số vận đơn theo trạng thái">
                        {shippingGroups.map(group => (
                          <li key={group.name}>
                            <span className={styles.legendName}>
                              <i className={styles.legendDot} style={{ background: group.color }} />
                              {group.name}
                            </span>
                            <strong className={styles.legendValue}>{group.value}</strong>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="async-state" role="status">
                      <Truck />
                      <p>Chưa lấy được thống kê từ dịch vụ vận chuyển.</p>
                      <small>Dữ liệu tạo đơn và thanh toán vẫn được hiển thị.</small>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
            <Card className={styles.panel}>
              <CardHeader className={styles.tableHeader}>
                <CardTitle className={styles.panelTitle}>
                  Vận đơn gần đây
                </CardTitle>
                <Link className="text-link" to="/dashboard/shipments">
                  Xem tất cả →
                </Link>
              </CardHeader>
              <CardContent>
                <AsyncState
                  empty={query.data.recentShipments.length === 0}
                  message="Chưa có vận đơn trong khoảng ngày này."
                >
                  <div className="responsive-table">
                    <table className="records-table">
                      <thead>
                        <tr>
                          <th>Mã vận đơn</th>
                          <th>Người nhận</th>
                          <th>Ngày tạo</th>
                          <th>Trạng thái giao hàng</th>
                        </tr>
                      </thead>
                      <tbody>
                        {query.data.recentShipments.map((shipment) => (
                          <tr key={shipment.shipmentId}>
                            <td>
                              {safeId(shipment.shipmentId) ? (
                                <Link
                                  className="text-link"
                                  to={`/dashboard/shipments/${shipment.shipmentId}`}
                                >
                                  {shipment.trackingCode}
                                </Link>
                              ) : (
                                "Định danh không hợp lệ"
                              )}
                            </td>
                            <td>{shipment.recipientName}</td>
                            <td>{dateTime(shipment.createdAt)}</td>
                            <td>Chưa có dữ liệu</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </AsyncState>
              </CardContent>
            </Card>
          </>
        )}
      </AsyncState>
      <div className={styles.quickActions}>
        <Link className="button button-ghost" to="/dashboard/shipments/create">
          Tạo vận đơn mới
        </Link>
        <Link className="button button-ghost" to="/tracking">
          Tra cứu vận đơn
        </Link>
      </div>
    </main>
  );
}
