"use client"

import { useState } from "react"
import Link from "next/link"
import {
  AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Clock3, CreditCard, ExternalLink,
  LoaderCircle, RefreshCw, ShieldCheck, Wallet, XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import styles from "./payment-result.module.css"

import { previewPaymentResults, type PreviewPaymentState } from "./customer-records-preview"

const money = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`
const stateOrder: PreviewPaymentState[] = ["success", "failed", "verifying", "expired"]
const stateIcons = {
  success: CheckCircle2,
  failed: XCircle,
  verifying: LoaderCircle,
  expired: Clock3,
}

export function PaymentResult() {
  const [state, setState] = useState<PreviewPaymentState>("verifying")
  const [notice, setNotice] = useState("")
  const [refreshing, setRefreshing] = useState(false)
  const record = previewPaymentResults[state]
  const StateIcon = stateIcons[state]

  function refreshStatus() {
    if (refreshing) return
    setRefreshing(true)
    setNotice("")
    window.setTimeout(() => {
      setRefreshing(false)
      setNotice("Chưa nhận được kết quả mới. Trạng thái giao dịch chỉ được cập nhật sau khi máy chủ xác minh.")
    }, 700)
  }

  function retryPayment() {
    setNotice("Thanh toán lại sẽ khả dụng khi hệ thống kết nối với backend và xác nhận vận đơn đủ điều kiện.")
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/dashboard" className={styles.brand} aria-label="ShipFlow, về trang tổng quan">
          <span className={styles.brandMark} aria-hidden="true"><i /><i /><i /></span>
          <span>Ship<span>Flow</span></span>
        </Link>
        <Link href="/dashboard" className={styles.headerLink}><ArrowLeft aria-hidden="true" />Về trang tổng quan</Link>
      </header>

      <div className={styles.content}>
        <p className={styles.eyebrow}><ShieldCheck aria-hidden="true" />CỔNG THANH TOÁN SHIPFLOW</p>
        <h1 className={styles.pageTitle}>Kết quả thanh toán</h1>
        <p className={styles.pageIntro}>Thông tin giao dịch được xác nhận an toàn qua hệ thống ShipFlow.</p>

        <section className={styles.previewPanel} aria-labelledby="preview-title">
          <div className={styles.previewHeading}>
            <span className={styles.previewIcon}><CreditCard aria-hidden="true" /></span>
            <div><h2 id="preview-title">Bản xem trước trạng thái</h2><p>Dữ liệu minh họa · không phải kết quả giao dịch thực tế</p></div>
          </div>
          <div className={styles.statePicker} role="group" aria-label="Chọn trạng thái thanh toán xem trước">
            {stateOrder.map((key) => (
              <button key={key} type="button" className={`${styles.stateOption} ${state === key ? styles.stateOptionActive : ""}`} aria-pressed={state === key} onClick={() => { setState(key); setNotice("") }}>
                {previewPaymentResults[key].label}
              </button>
            ))}
          </div>
        </section>

        <section className={`${styles.resultCard} ${styles[state]}`} aria-labelledby="result-title" aria-live="polite">
          <div className={styles.resultTop}>
            <span className={styles.stateIcon} aria-hidden="true"><StateIcon /></span>
            <span className={styles.resultStatus}><span className={styles.statusDot} />{record.status}</span>
          </div>
          <h2 id="result-title">{record.title}</h2>
          <p className={styles.message}>{record.message}</p>

          <div className={styles.trackingCallout}>
            <span><span className={styles.trackingLabel}>MÃ VẬN ĐƠN</span><strong>{record.trackingCode}</strong></span>
            <Link href={`/dashboard/shipments/${record.trackingCode}`} aria-label={`Xem chi tiết vận đơn ${record.trackingCode}`}><ExternalLink aria-hidden="true" /></Link>
          </div>

          <div className={styles.summary}>
            <h3><Wallet aria-hidden="true" />Chi tiết giao dịch</h3>
            <dl>
              <div><dt>Phương thức thanh toán</dt><dd>VNPay</dd></div>
              <div><dt>Số tiền</dt><dd className={styles.amount}>{money(record.amount)}</dd></div>
              {record.transactionRef && <div><dt>Mã tham chiếu giao dịch</dt><dd>{record.transactionRef}</dd></div>}
              {record.paidAt && <div><dt>Ngày và giờ thanh toán</dt><dd>{record.paidAt}</dd></div>}
              <div><dt>Trạng thái giao dịch</dt><dd>{record.status}</dd></div>
              {record.failureReason && <div className={styles.failureRow}><dt>Lý do</dt><dd>{record.failureReason}</dd></div>}
            </dl>
          </div>

          {state === "verifying" && <div className={styles.verificationNote}><span className={styles.spinner}><LoaderCircle aria-hidden="true" /></span><p>Kết quả cuối cùng cần được xác nhận từ máy chủ. Tải lại trang không đồng nghĩa giao dịch thành công.</p></div>}
          {notice && <p className={styles.notice} role="status"><AlertCircle aria-hidden="true" />{notice}</p>}

          <div className={styles.actions}>
            {state === "verifying" ? (
              <Button className={styles.primaryAction} onClick={refreshStatus} disabled={refreshing}>
                <RefreshCw data-icon="inline-start" className={refreshing ? styles.spin : undefined} />{refreshing ? "Đang kiểm tra…" : "Làm mới trạng thái thanh toán"}
              </Button>
            ) : record.canRetry ? (
              <Button className={styles.primaryAction} onClick={retryPayment}><CreditCard data-icon="inline-start" />Thanh toán lại</Button>
            ) : (
              <Button nativeButton={false} role="link" className={styles.primaryAction} render={<Link href="/dashboard" />}>Về trang tổng quan<ArrowRight data-icon="inline-end" /></Button>
            )}
            <Button nativeButton={false} role="link" variant="outline" className={styles.secondaryAction} render={<Link href={`/dashboard/shipments/${record.trackingCode}`} />}>Xem chi tiết vận đơn<ArrowRight data-icon="inline-end" /></Button>
          </div>
          <p className={styles.sandboxNote}><ShieldCheck aria-hidden="true" />Bản xem trước thanh toán · Không xử lý giao dịch thật</p>
        </section>

        <footer className={styles.footer}>Cần hỗ trợ? <Link href="/dashboard/shipments">Liên hệ bộ phận chăm sóc khách hàng</Link></footer>
      </div>
    </main>
  )
}
