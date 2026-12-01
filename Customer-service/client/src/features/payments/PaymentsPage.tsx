import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { CreditCard, ShieldCheck } from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { Pagination } from "@/components/shared/Pagination";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { useAuth } from "@/features/auth/AuthProvider";
import { http } from "@/lib/http";
import { dateTime, money, safeId } from "@/lib/format";
import { PaymentDetailDialog } from "./PaymentDetailDialog";
import type { PaymentPage } from "./api";
import styles from "./payments.module.css";
export function PaymentsPage() {
  const { account } = useAuth();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [method, setMethod] = useState("");
  const [status, setStatus] = useState("");
  const [params, setParams] = useSearchParams();
  const shipmentId = params.has("shipmentId")
    ? Number(params.get("shipmentId"))
    : undefined;
  const target = params.has("paymentId")
    ? Number(params.get("paymentId"))
    : null;
  const invalid =
    (shipmentId !== undefined && !safeId(shipmentId)) ||
    (target !== null && !safeId(target));
  const setTarget = (id: number | null) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (id) next.set("paymentId", String(id));
      else next.delete("paymentId");
      return next;
    });
  const query = useQuery({
    queryKey: ["payments", account?.id, page, size, method, status, shipmentId],
    enabled: !invalid,
    queryFn: async ({ signal }) =>
      (
        await http.get<PaymentPage>("/api/v1/customer/payments", {
          signal,
          params: {
            page,
            size,
            paymentMethod: method || undefined,
            paymentStatus: status || undefined,
            shipmentId,
          },
        })
      ).data,
  });
  return (
    <main className={styles.content}>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>TÀI CHÍNH CỦA BẠN</p>
          <h1>Lịch sử thanh toán</h1>
          <p>Theo dõi các giao dịch và kết quả thanh toán vận đơn.</p>
        </div>
        <span className={styles.trustMark}>
          <ShieldCheck size={16} />
          Thông tin giao dịch
        </span>
      </div>
      <div className={styles.metricGrid}>
        {[
          "Tổng phí đã thanh toán",
          "Giao dịch thành công",
          "Giao dịch đang xử lý",
          "Giao dịch thất bại",
        ].map((title) => (
          <Card className={styles.metricCard} key={title}>
            <CardHeader>
              <CardTitle>{title}</CardTitle>
              <span className={`${styles.metricIcon} ${styles.blue}`}><CreditCard size={18} /></span>
            </CardHeader>
            <CardContent>
              <strong>—</strong>
              <span>Chưa có dữ liệu tổng hợp</span>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className={styles.listCard}>
        <CardHeader className={styles.listHeader}>
          <CardTitle>Danh sách giao dịch</CardTitle>
        </CardHeader>
        <CardContent className={styles.listContent}>
          <div className={styles.filters}>
            <label className={styles.filterField}>
              <span>Phương thức</span>
              <select
                value={method}
                onChange={(event) => {
                  setMethod(event.target.value);
                  setPage(0);
                }}
              >
                <option value="">Tất cả</option>
                <option value="VNPAY">VNPay Sandbox</option>
                <option value="CASH">Tiền mặt</option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Trạng thái</span>
              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(0);
                }}
              >
                <option value="">Tất cả</option>
                <option value="PAID">Đã thanh toán</option>
                <option value="PENDING">Đang chờ</option>
                <option value="UNKNOWN">Chưa xác định</option>
                <option value="FAILED">Thất bại</option>
                <option value="EXPIRED">Hết hạn</option>
              </select>
            </label>
            <label className={styles.filterField}>
              <span>Tìm giao dịch</span>
              <input placeholder="Chưa hỗ trợ tìm kiếm" disabled />
            </label>
            <label className={styles.filterField}>
              <span>Khoảng ngày</span>
              <input type="date" disabled title="Bộ lọc ngày chưa khả dụng" />
            </label>
          </div>
          <div className={styles.tableToolbar}>
            <p>Giao dịch mới nhất được hiển thị trước.</p>
            <label>
              Số dòng{" "}
              <select
                value={size}
                onChange={(event) => {
                  setSize(Number(event.target.value));
                  setPage(0);
                }}
              >
                {[10, 20, 50].map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
            </label>
          </div>
          {invalid && (
            <p role="alert">
              Định danh giao dịch hoặc vận đơn không hợp lệ.{" "}
              <Link to="/dashboard/payments">Xóa bộ lọc</Link>
            </p>
          )}
          {shipmentId && !invalid && (
            <p className="muted-note">
              Đang xem thanh toán của vận đơn ID {shipmentId}.{" "}
              <Link className="text-link" to="/dashboard/payments">
                Xem tất cả
              </Link>
            </p>
          )}
          <AsyncState
            loading={!invalid && query.isPending}
            error={query.error}
            empty={query.data?.items.length === 0}
            message="Chưa có giao dịch phù hợp."
            onRetry={() => void query.refetch()}
          >
            <div className="responsive-table financial-desktop">
              <table className="records-table">
                <thead>
                  <tr>
                    <th>Giao dịch</th>
                    <th>Vận đơn</th>
                    <th>Số tiền</th>
                    <th>Phương thức</th>
                    <th>Trạng thái</th>
                    <th>Thời gian</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {query.data?.items.map((payment) => (
                    <tr key={payment.paymentId}>
                      <td>{payment.transactionRef || payment.paymentId}</td>
                      <td>
                        {safeId(payment.shipmentId) ? (
                          <Link
                            className="text-link"
                            to={`/dashboard/shipments/${payment.shipmentId}`}
                          >
                            {payment.trackingCode}
                          </Link>
                        ) : (
                          "Định danh không hợp lệ"
                        )}
                      </td>
                      <td>{money(payment.amount)}</td>
                      <td>
                        <StatusBadge value={payment.paymentMethod} />
                      </td>
                      <td>
                        <StatusBadge value={payment.paymentStatus} />
                      </td>
                      <td>{dateTime(payment.createdAt)}</td>
                      <td>
                        <button
                          className="text-link"
                          disabled={!safeId(payment.paymentId)}
                          onClick={() => setTarget(payment.paymentId)}
                        >
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="financial-mobile">
              {query.data?.items.map((payment) => (
                <article key={payment.paymentId}>
                  <header>
                    <strong>
                      {payment.transactionRef || payment.paymentId}
                    </strong>
                    <StatusBadge value={payment.paymentStatus} />
                  </header>
                  <p>
                    {payment.trackingCode} · {dateTime(payment.createdAt)}
                  </p>
                  <footer>
                    <strong>{money(payment.amount)}</strong>
                    <button
                      className="text-link"
                      disabled={!safeId(payment.paymentId)}
                      onClick={() => setTarget(payment.paymentId)}
                    >
                      Chi tiết →
                    </button>
                  </footer>
                </article>
              ))}
            </div>
          </AsyncState>
          {query.data && (
            <Pagination
              page={page}
              totalPages={query.data.totalPages}
              totalElements={query.data.totalElements}
              onChange={setPage}
            />
          )}
        </CardContent>
      </Card>
      <p className={styles.privacyNote}>
        <ShieldCheck size={14} />
        VNPay đang sử dụng môi trường Sandbox. Chỉ hiển thị giao dịch của tài
        khoản hiện tại.
      </p>
      {target && !invalid && (
        <PaymentDetailDialog id={target} onClose={() => setTarget(null)} />
      )}
    </main>
  );
}
