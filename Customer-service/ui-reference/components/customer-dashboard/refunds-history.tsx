"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { AlertCircle, ArrowDown, ArrowUp, CalendarDays, Check, CheckCircle2, Clock3, CreditCard, Info, Menu, RotateCcw, Search, ShieldCheck, X, XCircle } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./refunds-history.module.css"

import { previewRefunds, type PreviewRefund, type PreviewRefundStatus } from "./customer-records-preview"

type RefundStatus = PreviewRefundStatus
type RefundRecord = PreviewRefund

const money = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value)
const dateTime = (value?: string) => value ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value)) : "—"
const statusStyle: Record<RefundStatus, string> = { "Chờ xử lý": styles.pending, "Đang xử lý": styles.processing, "Thành công": styles.success, "Thất bại": styles.failed }
const statusIcon = { "Chờ xử lý": Clock3, "Đang xử lý": RotateCcw, "Thành công": CheckCircle2, "Thất bại": XCircle }

export function RefundsHistory() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [sortDesc, setSortDesc] = useState(true)
  const [selected, setSelected] = useState<RefundRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError] = useState(false)

  useEffect(() => { const timer = window.setTimeout(() => setLoading(false), 420); return () => window.clearTimeout(timer) }, [])
  useEffect(() => {
    if (!selected) return
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null) }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [selected])

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi")
    return previewRefunds.filter((item) => {
      const matches = !needle || `${item.id} ${item.trackingCode} ${item.paymentRef}`.toLocaleLowerCase("vi").includes(needle)
      const day = item.requestedAt.slice(0, 10)
      return matches && (!status || item.status === status) && (!from || day >= from) && (!to || day <= to)
    }).sort((a, b) => sortDesc ? b.requestedAt.localeCompare(a.requestedAt) : a.requestedAt.localeCompare(b.requestedAt))
  }, [query, status, from, to, sortDesc])
  const successful = previewRefunds.filter((item) => item.status === "Thành công")
  const metrics = [
    { label: "Tổng số tiền đã hoàn", value: money(successful.reduce((sum, item) => sum + item.amount, 0)), note: "Tổng các khoản hoàn thành công", icon: CreditCard, tone: styles.blue },
    { label: "Yêu cầu đang xử lý", value: String(previewRefunds.filter((item) => item.status === "Chờ xử lý" || item.status === "Đang xử lý").length).padStart(2, "0"), note: "Chờ hệ thống cập nhật kết quả", icon: Clock3, tone: styles.amber },
    { label: "Hoàn tiền thành công", value: String(successful.length).padStart(2, "0"), note: "Đã ghi nhận hoàn tiền", icon: CheckCircle2, tone: styles.green },
    { label: "Hoàn tiền thất bại", value: String(previewRefunds.filter((item) => item.status === "Thất bại").length).padStart(2, "0"), note: "Trạng thái từ dữ liệu minh họa", icon: XCircle, tone: styles.red },
  ]
  const clearFilters = () => { setQuery(""); setStatus(""); setFrom(""); setTo("") }
  const hasFilters = Boolean(query || status || from || to)

  return <div className={styles.root}>
    <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={{ current: null }} activePage="refunds" />
    <div className={styles.mainColumn}>
      <header className={styles.topbar}><div className={styles.topbarLeft}>
        <Button className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>{mobileOpen ? <X /> : <Menu />}</Button>
        <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Lịch sử hoàn tiền</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
      </div><div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.avatar}><AvatarFallback>MA</AvatarFallback></Avatar><strong>Minh Anh</strong></div></header>

      <main className={styles.content}>
        <section className={styles.pageHeading}><div><p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p><h1>Lịch sử hoàn tiền</h1><p className={styles.description}>Theo dõi các khoản hoàn tiền tự động cho vận đơn đủ điều kiện sau khi hủy thành công.</p></div><span className={styles.trustMark}><ShieldCheck aria-hidden="true" />Hoàn tiền tự động qua VNPay</span></section>
        <div className={styles.previewNotice} role="note"><Info aria-hidden="true" /><span>Dữ liệu minh họa dành riêng cho bản xem trước giao diện, không phản ánh giao dịch thực tế.</span></div>
        <section className={styles.metricGrid} aria-label="Tổng quan hoàn tiền">{loading ? metrics.map((metric) => <Skeleton key={metric.label} className={styles.metricSkeleton} />) : metrics.map(({ label, value, note, icon: Icon, tone }) => <Card className={styles.metricCard} key={label}><CardHeader><CardTitle>{label}</CardTitle><span className={`${styles.metricIcon} ${tone}`}><Icon aria-hidden="true" /></span></CardHeader><CardContent><strong>{value}</strong><span>{note}</span></CardContent></Card>)}</section>
        <Card className={styles.listCard}>
          <CardHeader className={styles.listHeader}><div><CardTitle>Danh sách yêu cầu hoàn tiền</CardTitle><p>Trạng thái hoàn tiền được hiển thị riêng với trạng thái thanh toán và vận đơn.</p></div><span className={styles.recordCount}>{previewRefunds.length} yêu cầu</span></CardHeader>
          <CardContent className={styles.listContent}>
            <div className={styles.filters}>
              <label className={`${styles.filterField} ${styles.searchField}`}><span>Tìm mã yêu cầu, vận đơn hoặc giao dịch</span><span className={styles.searchInput}><Search aria-hidden="true" /><input aria-label="Tìm mã yêu cầu hoàn tiền, mã vận đơn hoặc mã giao dịch thanh toán" placeholder="Nhập mã yêu cầu, mã vận đơn hoặc mã giao dịch" value={query} onChange={(event) => setQuery(event.target.value)} /></span></label>
              <label className={styles.filterField}><span>Trạng thái hoàn tiền</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{(["Chờ xử lý", "Đang xử lý", "Thành công", "Thất bại"] as RefundStatus[]).map((value) => <option key={value}>{value}</option>)}</select></label>
              <div className={styles.dateFilters}><label className={styles.filterField}><span>Từ ngày yêu cầu</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Từ ngày yêu cầu" type="date" max={to || undefined} value={from} onChange={(event) => setFrom(event.target.value)} /></span></label><label className={styles.filterField}><span>Đến ngày yêu cầu</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Đến ngày yêu cầu" type="date" min={from || undefined} value={to} onChange={(event) => setTo(event.target.value)} /></span></label></div>
              <Button className={styles.resetButton} variant="ghost" size="sm" onClick={clearFilters} disabled={!hasFilters}>Xóa bộ lọc</Button>
            </div>
            <div className={styles.tableToolbar}><p>Đang hiển thị <strong>{filtered.length}</strong> trên <strong>{previewRefunds.length}</strong> yêu cầu</p></div>
            {loadError ? <div className={styles.errorState} role="alert"><AlertCircle aria-hidden="true" /><div><strong>Không thể tải lịch sử hoàn tiền</strong><span>Vui lòng thử lại sau. Trạng thái hoàn tiền không bị thay đổi.</span></div></div> : loading ? <div className={styles.loadingState} aria-label="Đang tải lịch sử hoàn tiền"><Skeleton className={styles.tableSkeleton} /><span className="sr-only">Đang tải lịch sử hoàn tiền</span></div> : filtered.length ? <>
              <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Mã yêu cầu<br />hoàn tiền</th><th>Mã vận đơn</th><th>Mã giao dịch<br />thanh toán</th><th>Phương thức<br />thanh toán</th><th>Số tiền hoàn</th><th>Trạng thái<br />hoàn tiền</th><th><button type="button" className={styles.sortButton} onClick={() => setSortDesc((value) => !value)}>Ngày yêu cầu {sortDesc ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}</button></th><th>Ngày hoàn thành</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{filtered.map((item) => { const Icon = statusIcon[item.status]; return <tr key={item.id}><td><button type="button" className={styles.codeButton} onClick={() => setSelected(item)}>{item.id}</button></td><td><Link className={styles.code} href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`}>{item.trackingCode}</Link></td><td>{item.paymentRef}</td><td>{item.method}</td><td className={styles.amount}>{money(item.amount)}</td><td><Badge variant="outline" className={`${styles.badge} ${statusStyle[item.status]}`}><Icon aria-hidden="true" />{item.status}</Badge></td><td>{dateTime(item.requestedAt)}</td><td>{dateTime(item.completedAt)}</td><td><Button variant="ghost" size="sm" className={styles.viewButton} onClick={() => setSelected(item)}>Chi tiết</Button></td></tr> })}</tbody></table></div>
              <div className={styles.mobileCards}>{filtered.map((item) => { const Icon = statusIcon[item.status]; return <article className={styles.mobileRefund} key={item.id}><div className={styles.mobileTop}><div><button type="button" className={styles.codeButton} onClick={() => setSelected(item)}>{item.id}</button><Link className={styles.code} href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`}>{item.trackingCode}</Link></div><Badge variant="outline" className={`${styles.badge} ${statusStyle[item.status]}`}><Icon aria-hidden="true" />{item.status}</Badge></div><div className={styles.mobileDetails}><span>{item.method} · {dateTime(item.requestedAt)}</span><strong>{money(item.amount)}</strong></div><div className={styles.mobileBottom}><span>Hoàn thành: {dateTime(item.completedAt)}</span><Button variant="outline" size="sm" onClick={() => setSelected(item)}>Xem chi tiết</Button></div></article> })}</div>
            </> : <Empty className={styles.empty}><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>{hasFilters ? "Không tìm thấy yêu cầu hoàn tiền" : "Chưa có yêu cầu hoàn tiền"}</EmptyTitle><EmptyDescription>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc để xem kết quả khác." : "Các khoản hoàn tiền đủ điều kiện sẽ hiển thị tại đây sau khi vận đơn bị hủy."}</EmptyDescription></EmptyHeader>{hasFilters && <Button variant="outline" onClick={clearFilters}>Xóa bộ lọc</Button>}</Empty>}
          </CardContent>
        </Card>
        <section className={styles.infoSection} aria-labelledby="refund-info-title"><span className={styles.infoIcon}><Info aria-hidden="true" /></span><div><h2 id="refund-info-title">Thông tin hoàn tiền tự động</h2><ul><li>Giao dịch VNPay đủ điều kiện sẽ được hoàn tự động sau khi vận đơn hủy thành công.</li><li>Quá trình xử lý hoàn tiền có thể cần thêm thời gian tùy theo ngân hàng.</li><li>Bạn có thể kiểm tra trạng thái hoàn tiền mới nhất ngay trên trang này.</li></ul><p>ShipFlow chỉ hỗ trợ hoàn tiền toàn phần tự động. Không có yêu cầu hoàn tiền thủ công, phê duyệt hay thử lại từ phía khách hàng.</p></div></section>
        <p className={styles.privacyNote}><ShieldCheck aria-hidden="true" />Thông tin hoàn tiền chỉ dành cho tài khoản khách hàng hiện tại.</p><footer className={styles.footer}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
      </main>
    </div>

    {selected && <div className={styles.dialogBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="refund-detail-title" tabIndex={-1}><button className={styles.dialogClose} type="button" aria-label="Đóng chi tiết hoàn tiền" onClick={() => setSelected(null)}><X /></button><span className={styles.dialogIcon}><RotateCcw aria-hidden="true" /></span><p className={styles.dialogEyebrow}>CHI TIẾT HOÀN TIỀN</p><h2 id="refund-detail-title">Yêu cầu {selected.status.toLocaleLowerCase("vi")}</h2><p className={styles.dialogIntro}>Thông tin chi tiết về yêu cầu hoàn tiền tự động của vận đơn.</p><div className={styles.detailAmount}><span>Số tiền hoàn toàn phần</span><strong>{money(selected.amount)}</strong></div><dl className={styles.detailList}><div><dt>Mã yêu cầu hoàn tiền</dt><dd>{selected.id}</dd></div><div><dt>Mã vận đơn</dt><dd><Link href={`/dashboard/shipments/${encodeURIComponent(selected.trackingCode)}`} onClick={() => setSelected(null)}>{selected.trackingCode}</Link></dd></div><div><dt>Giao dịch thanh toán gốc</dt><dd>{selected.paymentRef}</dd></div><div><dt>Phương thức thanh toán</dt><dd>{selected.method}</dd></div><div><dt>Số tiền thanh toán ban đầu</dt><dd>{money(selected.originalAmount)}</dd></div><div><dt>Trạng thái hoàn tiền</dt><dd><Badge variant="outline" className={`${styles.badge} ${statusStyle[selected.status]}`}>{selected.status}</Badge></dd></div><div><dt>Lý do hủy vận đơn</dt><dd>{selected.reason}</dd></div><div><dt>Ngày hủy vận đơn</dt><dd>{dateTime(selected.cancelledAt)}</dd></div><div><dt>Ngày yêu cầu hoàn tiền</dt><dd>{dateTime(selected.requestedAt)}</dd></div><div><dt>Ngày hoàn thành</dt><dd>{dateTime(selected.completedAt)}</dd></div></dl>
      <section className={styles.timeline} aria-label="Tiến trình hoàn tiền"><h3>Tiến trình hoàn tiền</h3>{(["Vận đơn đã hủy", "Yêu cầu hoàn tiền", "Đang xử lý", "Hoàn tiền thành công"] as const).map((step, index) => { const reached = index < 2 || (index === 2 && (selected.status === "Đang xử lý" || selected.status === "Thành công")) || (index === 3 && selected.status === "Thành công"); const current = index === 1 && selected.status === "Chờ xử lý" || index === 2 && selected.status === "Đang xử lý" || index === 3 && selected.status === "Thành công"; return <div className={`${styles.timelineStep} ${reached ? styles.timelineReached : ""}`} key={step}><span className={styles.timelineMarker}>{reached ? <Check aria-hidden="true" /> : <span />}</span><div><strong>{step}</strong>{current && <small>{index === 1 ? dateTime(selected.requestedAt) : index === 2 ? "Đang cập nhật" : dateTime(selected.completedAt)}</small>}</div></div> })}</section>
      {selected.failureInfo && <div className={styles.failureInfo}><strong><AlertCircle aria-hidden="true" />Thông tin xử lý</strong><p>{selected.failureInfo}</p></div>}
      <p className={styles.dialogFootnote}>Tiến trình trên là dữ liệu minh họa giao diện. Trạng thái thực tế chỉ được cập nhật khi có xác nhận từ hệ thống.</p><div className={styles.dialogActions}><Button variant="outline" onClick={() => setSelected(null)}>Đóng</Button></div></section></div>}
  </div>
}
