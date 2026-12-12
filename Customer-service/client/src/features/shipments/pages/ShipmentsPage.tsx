import { useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { Package, Plus, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { shipmentSyncLabels, StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { money, dateTime, safeId } from "@/lib/format";
import { listShipments } from "../api";
import { recipientCollectTotal, shippingPayerLabel } from "../workflow";
import type { ShipmentSummary, PaymentMethod, SyncStatus } from "../types";
import { CancelShipmentDialog } from "../components/CancelShipmentDialog";
import styles from "./shipments-management.module.css";
const syncs: SyncStatus[] = [
  "WAITING_PAYMENT",
  "PENDING",
  "PROCESSING",
  "SYNCED",
  "UNKNOWN",
  "BLOCKED",
  "CANCELLED",
];
function dateBound(value: string, after = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < "1000-01-01")
    return undefined;
  const start = new Date(`${value}T00:00:00+07:00`);
  if (
    !Number.isFinite(start.getTime()) ||
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(start) !== value
  )
    return undefined;
  return new Date(start.getTime() + (after ? 86400000 : 0)).toISOString();
}
export function ShipmentsPage() {
  const { account } = useAuth();
  const [params, setParams] = useSearchParams();
  const [cancel, setCancel] = useState<ShipmentSummary | null>(null);
  const page = Number(params.get("page") ?? 0),
    size = Number(params.get("size") ?? 20),
    q = params.get("q") ?? "",
    method = params.get("paymentMethod") ?? "",
    sync = params.get("syncStatus") ?? "",
    from = params.get("from") ?? "",
    to = params.get("to") ?? "";
  const unsupported = [
    "shippingStatus",
    "paymentStatus",
    "pickupMethod",
    "sort",
  ].some((k) => params.has(k));
  const invalid =
    unsupported ||
    !Number.isInteger(page) ||
    page < 0 ||
    page > 1000000 ||
    !Number.isInteger(size) ||
    size < 1 ||
    size > 100 ||
    q.length > 500 ||
    Boolean(method && !["CASH", "VNPAY"].includes(method)) ||
    Boolean(sync && !syncs.includes(sync as SyncStatus)) ||
    Boolean(from && !dateBound(from)) ||
    Boolean(to && !dateBound(to, true)) ||
    Boolean(from && to && from > to);
  const filters = {
    page,
    size,
    q: q || undefined,
    paymentMethod: (method || undefined) as PaymentMethod | undefined,
    syncStatus: (sync || undefined) as SyncStatus | undefined,
    createdFrom: from ? dateBound(from) : undefined,
    createdBefore: to ? dateBound(to, true) : undefined,
  };
  const query = useQuery({
    queryKey: ["shipments", account?.id, filters],
    queryFn: ({ signal }) => listShipments(filters, signal),
    enabled: Boolean(account) && !invalid,
    refetchInterval: 30000,
    refetchIntervalInBackground: false,
  });
  function update(key: string, value: string) {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== "page") next.delete("page");
      return next;
    });
  }
  const data = query.data;
  return (
    <main className={styles.content}>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p>
          <h1>Quản lý vận đơn</h1>
          <p className={styles.description}>
            Theo dõi và quản lý các vận đơn của bạn.
          </p>
        </div>
        <Button
          className={styles.primaryButton}
          render={<Link to="/dashboard/shipments/create" />}
          nativeButton={false}
        >
          <Plus />
          Tạo vận đơn
        </Button>
      </div>
      <div className={styles.metricGrid}>
        {[
          "Tổng vận đơn trong bộ lọc",
          "Chờ lấy hàng",
          "Đang vận chuyển",
          "Đã giao",
          "Giao thất bại",
          "Đã hủy",
        ].map((label, index) => (
          <Card key={label} className={styles.metricCard}>
            <CardHeader>
              <CardTitle>{label}</CardTitle>
              <span className={`${styles.metricIcon} ${styles.blue}`}>
                <Package />
              </span>
            </CardHeader>
            <CardContent>
              <strong>{index === 0 && data ? data.totalElements : "—"}</strong>
              <span>
                {index === 0
                  ? "Theo kết quả từ hệ thống"
                  : "Chưa có số liệu tổng hợp"}
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className={styles.listCard}>
        <CardHeader className={styles.listHeader}>
          <div>
            <CardTitle>Danh sách vận đơn</CardTitle>
            <p>Tìm kiếm theo mã vận đơn hoặc người nhận.</p>
          </div>
          <Button
            variant="outline"
            disabled={invalid || query.isFetching}
            onClick={() => query.refetch()}
          >
            <RefreshCw />
            Làm mới
          </Button>
        </CardHeader>
        <CardContent className={styles.listContent}>
          <div className={styles.filters}>
            <label className={`${styles.filterField} ${styles.searchField}`}>
              Tìm kiếm
              <span className={styles.searchInput}>
                <Search />
                <input
                  value={q}
                  maxLength={500}
                  placeholder="Mã vận đơn, tên hoặc số điện thoại người nhận"
                  onChange={(e) => update("q", e.target.value)}
                />
              </span>
            </label>
            <label className={styles.filterField}>
              Phương thức thanh toán
              <select
                value={method}
                onChange={(e) => update("paymentMethod", e.target.value)}
                disabled={data?.capabilities.paymentMethodFilter === false}
              >
                <option value="">Tất cả</option>
                <option value="CASH">Tiền mặt</option>
                <option value="VNPAY">VNPay</option>
              </select>
            </label>
            <label className={styles.filterField}>
              Tiếp nhận vận đơn
              <select
                value={sync}
                onChange={(e) => update("syncStatus", e.target.value)}
              >
                <option value="">Tất cả</option>
                {syncs.map((v) => (
                  <option key={v} value={v}>
                    {shipmentSyncLabels[v]}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.filterField}>
              Trạng thái vận chuyển
              <select disabled>
                <option>Chưa hỗ trợ bộ lọc</option>
              </select>
            </label>
            <label className={styles.filterField}>
              Trạng thái thanh toán
              <select disabled>
                <option>Chưa hỗ trợ bộ lọc</option>
              </select>
            </label>
            <div className={styles.dateFilters}>
              <label className={styles.filterField}>
                Từ ngày (giờ Việt Nam)
                <span className={styles.dateInput}>
                  <input
                    type="date"
                    min="1000-01-01"
                    value={from}
                    onChange={(e) => update("from", e.target.value)}
                  />
                </span>
              </label>
              <label className={styles.filterField}>
                Đến hết ngày
                <span className={styles.dateInput}>
                  <input
                    type="date"
                    min="1000-01-01"
                    value={to}
                    onChange={(e) => update("to", e.target.value)}
                  />
                </span>
              </label>
            </div>
            <Button
              variant="ghost"
              className={styles.resetButton}
              onClick={() => setParams({})}
            >
              Xóa bộ lọc
            </Button>
          </div>
          {invalid ? (
            <p role="alert" className={styles.notice}>
              {unsupported
                ? "Bộ lọc hoặc sắp xếp trong URL chưa được hệ thống hỗ trợ."
                : "Bộ lọc không hợp lệ. Kiểm tra ngày, phương thức và phân trang."}{" "}
              <Button variant="outline" onClick={() => setParams({})}>
                Đặt lại
              </Button>
            </p>
          ) : (
            <AsyncState
              loading={query.isLoading}
              error={query.error}
              onRetry={() => query.refetch()}
              empty={Boolean(data && data.items.length === 0)}
            >
              <div className={styles.tableToolbar}>
                <p>
                  <strong>{data?.totalElements}</strong> vận đơn theo bộ lọc
                </p>
                <label className={styles.pageSize}>
                  Mỗi trang
                  <select
                    value={size}
                    onChange={(e) => update("size", e.target.value)}
                  >
                    {[10, 20, 50, 100].map((n) => (
                      <option key={n}>{n}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className={styles.tableWrap}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      {[
                        "Mã vận đơn",
                        "Người nhận",
                        "Số điện thoại",
                        "Ngày tạo",
                        "Tuyến đường",
                        "Phí vận chuyển",
                        "Người trả cước",
                        "Tiền thu hộ (COD)",
                        "Tổng tiền thu người nhận",
                        "Phương thức",
                        "Trạng thái vận chuyển",
                        "Thanh toán",
                        "Tiếp nhận",
                        "Yêu cầu hủy",
                        "Thao tác",
                      ].map((v) => (
                        <th key={v}>{v}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.items.map((row) => (
                      <tr key={row.shipmentId}>
                        <td>
                          <ShipmentLink
                            className={styles.code}
                            id={row.shipmentId}
                          >
                            {row.trackingCode}
                          </ShipmentLink>
                        </td>
                        <td className={styles.recipient}>
                          {row.recipientName}
                        </td>
                        <td>{row.recipientPhone}</td>
                        <td>{dateTime(row.createdAt)}</td>
                        <td>Chưa có dữ liệu</td>
                        <td className={styles.fee}>{money(row.shippingFee)}</td>
                        <td>{shippingPayerLabel(row.shippingPayer)}</td>
                        <td>{money(row.codAmount ?? 0)}</td>
                        <td className={styles.fee}>{money(row.recipientCollectAmount ??
                          recipientCollectTotal(row.shippingFee, row.shippingPayer, row.codAmount))}</td>
                        <td>
                          {row.paymentMethod === "CASH" ? "Tiền mặt" : "VNPay"}
                        </td>
                        <td>Chưa có dữ liệu</td>
                        <td>Chưa có dữ liệu</td>
                        <td>
                          <StatusBadge value={row.syncStatus} shipmentSync />
                        </td>
                        <td>
                          <StatusBadge value={row.cancellationStatus} />
                        </td>
                        <td>
                          <ShipmentLink id={row.shipmentId}>
                            Chi tiết
                          </ShipmentLink>
                          {row.cancellationStatus === "NONE" && (
                            <Button
                              variant="ghost"
                              disabled={!safeId(row.shipmentId)}
                              onClick={() => {
                                if (safeId(row.shipmentId)) setCancel(row);
                              }}
                            >
                              Yêu cầu hủy
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className={styles.mobileCards}>
                {data?.items.map((row) => (
                  <article
                    key={row.shipmentId}
                    className={styles.mobileShipment}
                  >
                    <div className={styles.mobileCardTop}>
                      <div>
                        <ShipmentLink
                          className={styles.code}
                          id={row.shipmentId}
                        >
                          {row.trackingCode}
                        </ShipmentLink>
                        <p>
                          {row.recipientName} · {row.recipientPhone}
                        </p>
                      </div>
                      <StatusBadge value={row.cancellationStatus} />
                    </div>
                    <div className={styles.mobileDetails}>
                      <span>{dateTime(row.createdAt)}</span>
                      <span>{row.paymentMethod}</span>
                      <strong>{money(row.shippingFee)}</strong>
                    </div>
                    <div className={styles.mobileDetails}>
                      <span>Người trả cước: {shippingPayerLabel(row.shippingPayer)}</span>
                      <span>Tiền thu hộ (COD): {money(row.codAmount ?? 0)}</span>
                      <strong>Tổng tiền thu người nhận: {money(row.recipientCollectAmount ??
                        recipientCollectTotal(row.shippingFee, row.shippingPayer, row.codAmount))}</strong>
                    </div>
                    <div className={styles.mobileDetails}>
                      Tiếp nhận: <StatusBadge value={row.syncStatus} shipmentSync />
                      <span>Vận chuyển / thanh toán: chưa có dữ liệu</span>
                    </div>
                    <div className={styles.mobileCardBottom}>
                      <ShipmentLink id={row.shipmentId}>
                        Xem chi tiết
                      </ShipmentLink>
                      {row.cancellationStatus === "NONE" && (
                        <Button
                          variant="outline"
                          disabled={!safeId(row.shipmentId)}
                          onClick={() => {
                            if (safeId(row.shipmentId)) setCancel(row);
                          }}
                        >
                          Yêu cầu hủy
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </AsyncState>
          )}
          {data && !invalid && (
            <div className={styles.pagination}>
              <span>
                Trang {data.page + 1} / {Math.max(data.totalPages, 1)} ·{" "}
                {data.totalElements} vận đơn
              </span>
              <div>
                <Button
                  aria-label="Trang trước"
                  variant="outline"
                  disabled={data.page === 0 || query.isFetching}
                  onClick={() => update("page", String(page - 1))}
                >
                  ‹
                </Button>
                <Button
                  aria-label="Trang sau"
                  variant="outline"
                  disabled={
                    data.page + 1 >= data.totalPages || query.isFetching
                  }
                  onClick={() => update("page", String(page + 1))}
                >
                  ›
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      {cancel && (
        <CancelShipmentDialog
          shipmentId={cancel.shipmentId}
          trackingCode={cancel.trackingCode}
          status={
            data?.items.find((r) => r.shipmentId === cancel.shipmentId)
              ?.cancellationStatus ?? cancel.cancellationStatus
          }
          open
          onClose={() => setCancel(null)}
        />
      )}
    </main>
  );
}

function ShipmentLink({
  id,
  className,
  children,
}: {
  id: unknown;
  className?: string;
  children: ReactNode;
}) {
  return safeId(id) ? (
    <Link className={className} to={`/dashboard/shipments/${id}`}>
      {children}
    </Link>
  ) : (
    <span className={className} title="Định danh vận đơn không hợp lệ">
      {children} (ID không hợp lệ)
    </span>
  );
}
