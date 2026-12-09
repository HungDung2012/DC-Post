import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  CircleAlert,
  Clock3,
  CreditCard,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { AsyncState } from "@/components/shared/AsyncState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { http } from "@/lib/http";
import { dateTime, money, safeId } from "@/lib/format";
import { paymentContext, type Payment } from "./api";
import styles from "./result.module.css";
export function PaymentResultPage() {
  const { account } = useAuth();
  const [context] = useState(paymentContext);
  const [startedAt] = useState(Date.now);
  const valid = !!context && context.accountId === account?.id;
  const query = useQuery({
    queryKey: ["payment", account?.id, context?.paymentId],
    enabled: valid,
    queryFn: async ({ signal }) =>
      (
        await http.get<Payment>(
          `/api/v1/customer/payments/${context!.paymentId}`,
          { signal },
        )
      ).data,
    refetchInterval: (state) =>
      document.visibilityState === "visible" &&
      Date.now() - startedAt < 120000 &&
      !state.state.error &&
      ["PENDING", "UNKNOWN"].includes(state.state.data?.paymentStatus || "")
        ? 10000
        : false,
  });
  const payment = query.data;
  const matches =
    !payment ||
    (payment.paymentId === context?.paymentId &&
      payment.shipmentId === context?.shipmentId);
  const phase =
    payment?.paymentStatus === "PAID"
      ? "success"
      : payment?.paymentStatus === "FAILED"
        ? "failed"
        : payment?.paymentStatus === "EXPIRED"
          ? "expired"
          : "verifying";
  const title = {
    success: "Thanh toán thành công",
    failed: "Thanh toán chưa thành công",
    expired: "Giao dịch đã hết hạn",
    verifying: "Đang xác minh thanh toán",
  }[phase];
  const Icon =
    phase === "success"
      ? CheckCircle2
      : phase === "failed"
        ? CircleAlert
        : Clock3;
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link to="/" className="brand">
          <span className="brand-symbol">
            <span />
            <span />
            <span />
          </span>
          <span>
            Ship<span className="brand-flow">Flow</span>
          </span>
        </Link>
        <Link className={styles.headerLink} to="/dashboard">
          Về tổng quan →
        </Link>
      </header>
      <main className={styles.content}>
        <p className={styles.eyebrow}>
          <ShieldCheck />
          KẾT QUẢ THANH TOÁN
        </p>
        <h1 className={styles.pageTitle}>Thông tin giao dịch của bạn</h1>
        <p className={styles.pageIntro}>
          Kết quả được xác nhận từ hệ thống thanh toán.
        </p>
        {!valid || !matches ? (
          <section className={styles.resultCard}>
            <CircleAlert />
            <h2>Chưa xác định được giao dịch</h2>
            <p className={styles.message}>
              Thông tin giao dịch không còn trên tab này hoặc thuộc phiên khác.
              Vui lòng chọn đúng giao dịch trong lịch sử thanh toán.
            </p>
            <Link className="button button-primary" to="/dashboard/payments">
              Xem lịch sử thanh toán
            </Link>
          </section>
        ) : (
          <AsyncState
            loading={query.isPending}
            error={query.error}
            onRetry={() => void query.refetch()}
          >
            {payment && (
              <section
                className={`${styles.resultCard} ${styles[phase]}`}
                aria-live="polite"
              >
                <div className={styles.resultTop}>
                  <span className={styles.stateIcon}>
                    <Icon />
                  </span>
                  <StatusBadge value={payment.paymentStatus} />
                </div>
                <h2>{title}</h2>
                <p className={styles.message}>
                  {phase === "success"
                    ? "Hệ thống đã xác nhận thanh toán. Tiến trình vận đơn được cập nhật riêng trong chi tiết đơn."
                    : phase === "verifying"
                      ? "Hệ thống chưa có kết quả cuối cùng. Bạn có thể chờ hoặc làm mới; không cần tạo giao dịch mới."
                      : "Vui lòng kiểm tra chi tiết vận đơn để xem thao tác thanh toán phù hợp."}
                </p>
                <div className={styles.trackingCallout}>
                  <span>
                    <small className={styles.trackingLabel}>MÃ VẬN ĐƠN</small>
                    <strong>{payment.trackingCode}</strong>
                  </span>
                  {safeId(payment.shipmentId) && (
                    <Link
                      to={`/dashboard/shipments/${payment.shipmentId}`}
                      aria-label="Xem vận đơn"
                    >
                      →
                    </Link>
                  )}
                </div>
                <div className={styles.summary}>
                  <h3>
                    <CreditCard />
                    Thông tin thanh toán
                  </h3>
                  <dl>
                    <div>
                      <dt>Mã giao dịch</dt>
                      <dd>{payment.transactionRef || payment.paymentId}</dd>
                    </div>
                    <div>
                      <dt>Số tiền</dt>
                      <dd className={styles.amount}>{money(payment.amount)}</dd>
                    </div>
                    <div>
                      <dt>Phương thức</dt>
                      <dd>VNPay Sandbox</dd>
                    </div>
                    <div>
                      <dt>Thời gian tạo</dt>
                      <dd>{dateTime(payment.createdAt)}</dd>
                    </div>
                    <div>
                      <dt>Đã thanh toán lúc</dt>
                      <dd>{dateTime(payment.paidAt)}</dd>
                    </div>
                  </dl>
                </div>
                <div className="result-actions">
                  <button
                    className="button button-ghost"
                    disabled={query.isFetching}
                    onClick={() => void query.refetch()}
                  >
                    <RefreshCw size={15} />
                    Làm mới kết quả
                  </button>
                  <Link
                    className="button button-primary"
                    to="/dashboard/payments"
                  >
                    Lịch sử thanh toán
                  </Link>
                </div>
                <p className="muted-note">
                  Đây là giao dịch VNPay Sandbox. Quay lại website không tự xác
                  nhận thanh toán thành công.
                </p>
              </section>
            )}
          </AsyncState>
        )}
      </main>
    </div>
  );
}
