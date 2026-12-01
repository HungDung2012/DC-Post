"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowDown, ArrowUp, CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight,
  CircleDollarSign, Clock3, Clipboard, CreditCard, ExternalLink, Filter, Menu, MoreHorizontal,
  Search, ShieldCheck, X, XCircle,
} from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./payments-history.module.css"

import { previewPayments, type PreviewPayment, type PreviewPaymentStatus } from "./customer-records-preview"

type PaymentStatus = PreviewPaymentStatus
type PaymentRecord = PreviewPayment
const previewRecords = previewPayments

const money = (value: number) => new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value)
const dateTime = (value?: string) => value ? new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value)) : "—"
const statusClass: Record<PaymentStatus, string> = { "Đã thanh toán": styles.success, "Đang xử lý": styles.pending, "Thất bại": styles.failed }
const statusIcon = { "Đã thanh toán": CheckCircle2, "Đang xử lý": Clock3, "Thất bại": XCircle }

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return <label className={styles.filterField}><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Tất cả</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
}

export function PaymentsHistory() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [method, setMethod] = useState("")
  const [status, setStatus] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [sortDesc, setSortDesc] = useState(true)
  const [selected, setSelected] = useState<PaymentRecord | null>(null)
  const [copied, setCopied] = useState("")
  const [notice, setNotice] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const timeout = window.setTimeout(() => setLoading(false), 450)
    return () => window.clearTimeout(timeout)
  }, [])

  useEffect(() => {
    if (!selected) return
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null) }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [selected])

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi")
    return previewRecords.filter((record) => {
      const matchesQuery = !needle || `${record.id} ${record.trackingCode}`.toLocaleLowerCase("vi").includes(needle)
      const matchesMethod = !method || record.method === method
      const matchesStatus = !status || record.status === status
      const day = record.createdAt.slice(0, 10)
      return matchesQuery && matchesMethod && matchesStatus && (!startDate || day >= startDate) && (!endDate || day <= endDate)
    }).sort((a, b) => sortDesc ? b.createdAt.localeCompare(a.createdAt) : a.createdAt.localeCompare(b.createdAt))
  }, [query, method, status, startDate, endDate, sortDesc])

  const successful = previewRecords.filter((record) => record.status === "Đã thanh toán")
  const metrics = [
    { label: "Tổng phí vận chuyển đã thanh toán", value: money(successful.reduce((total, record) => total + record.amount, 0)), note: "Phí vận chuyển đã ghi nhận", icon: CircleDollarSign, tone: styles.blue },
    { label: "Số giao dịch thành công", value: String(successful.length).padStart(2, "0"), note: "Đã hoàn tất thanh toán", icon: CheckCircle2, tone: styles.green },
    { label: "Số giao dịch đang xử lý", value: String(previewRecords.filter((record) => record.status === "Đang xử lý").length).padStart(2, "0"), note: "Đang chờ xác nhận", icon: Clock3, tone: styles.amber },
    { label: "Số giao dịch thất bại", value: String(previewRecords.filter((record) => record.status === "Thất bại").length).padStart(2, "0"), note: "Chưa ghi nhận thanh toán", icon: XCircle, tone: styles.red },
  ]
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const hasFilters = Boolean(query || method || status || startDate || endDate)
  const resetFilters = () => { setQuery(""); setMethod(""); setStatus(""); setStartDate(""); setEndDate(""); setPage(1) }

  async function copyTransaction(id: string) {
    try {
      await navigator.clipboard.writeText(id)
      setCopied(id)
      setNotice(`Đã sao chép mã giao dịch ${id}.`)
      window.setTimeout(() => setCopied(""), 1800)
    } catch {
      setNotice("Không thể sao chép mã giao dịch trên thiết bị này.")
    }
  }

  function updateFilter(setter: (value: string) => void, value: string) { setter(value); setPage(1) }

  return <div className={styles.root}>
    <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={{ current: null }} activePage="payments" />
    <div className={styles.mainColumn}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Button className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>{mobileOpen ? <X /> : <Menu />}</Button>
          <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Lịch sử thanh toán</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
        </div>
        <div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.avatar}><AvatarFallback>MA</AvatarFallback></Avatar><strong>Minh Anh</strong></div>
      </header>

      <main className={styles.content}>
        <section className={styles.pageHeading}>
          <div><p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p><h1>Lịch sử thanh toán</h1><p className={styles.description}>Theo dõi minh bạch các khoản phí vận chuyển và trạng thái giao dịch của bạn.</p></div>
          <span className={styles.trustMark}><ShieldCheck aria-hidden="true" />Thông tin giao dịch an toàn</span>
        </section>

        <section className={styles.metricGrid} aria-label="Tổng quan thanh toán">
          {loading ? metrics.map((metric) => <Skeleton key={metric.label} className={styles.metricSkeleton} />) : metrics.map(({ label, value, note, icon: Icon, tone }) => <Card className={styles.metricCard} key={label}><CardHeader><CardTitle>{label}</CardTitle><span className={`${styles.metricIcon} ${tone}`}><Icon aria-hidden="true" /></span></CardHeader><CardContent><strong>{value}</strong><span>{note}</span></CardContent></Card>)}
        </section>

        <Card className={styles.listCard}>
          <CardHeader className={styles.listHeader}><div><CardTitle>Danh sách giao dịch</CardTitle><p>Dữ liệu minh họa riêng cho tài khoản khách hàng · Không phải giao dịch thực tế</p></div><span className={styles.recordCount}><CreditCard aria-hidden="true" />{previewRecords.length} giao dịch</span></CardHeader>
          <CardContent className={styles.listContent}>
            <div className={styles.filters}>
              <label className={`${styles.filterField} ${styles.searchField}`}><span>Tìm theo mã giao dịch hoặc mã vận đơn</span><span className={styles.searchInput}><Search aria-hidden="true" /><input aria-label="Tìm mã giao dịch hoặc mã vận đơn" placeholder="Nhập mã giao dịch hoặc mã vận đơn" value={query} onChange={(event) => updateFilter(setQuery, event.target.value)} /></span></label>
              <FilterSelect label="Phương thức thanh toán" value={method} onChange={(value) => updateFilter(setMethod, value)} options={["VNPay", "Tiền mặt"]} />
              <FilterSelect label="Trạng thái thanh toán" value={status} onChange={(value) => updateFilter(setStatus, value)} options={["Đã thanh toán", "Đang xử lý", "Thất bại"]} />
              <div className={styles.dateFilters}><label className={styles.filterField}><span>Từ ngày</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Ngày bắt đầu" type="date" value={startDate} max={endDate || undefined} onChange={(event) => updateFilter(setStartDate, event.target.value)} /></span></label><label className={styles.filterField}><span>Đến ngày</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Ngày kết thúc" type="date" min={startDate || undefined} value={endDate} onChange={(event) => updateFilter(setEndDate, event.target.value)} /></span></label></div>
              <Button className={styles.resetButton} variant="ghost" size="sm" onClick={resetFilters} disabled={!hasFilters}><Filter data-icon="inline-start" />Đặt lại bộ lọc</Button>
            </div>

            <div className={styles.tableToolbar}><p>Hiển thị <strong>{filtered.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filtered.length)}</strong> trong tổng số <strong>{filtered.length}</strong> giao dịch</p><label className={styles.pageSize}>Số dòng<select aria-label="Số dòng mỗi trang" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={5}>5</option><option value={10}>10</option></select></label></div>

            {loading ? <div className={styles.loadingState} aria-label="Đang tải lịch sử thanh toán"><Skeleton className={styles.tableSkeleton} /><span className="sr-only">Đang tải lịch sử thanh toán</span></div> : visible.length ? <>
              <div className={styles.tableWrap}><table className={styles.table}><thead><tr>
                <th>Mã giao dịch</th><th>Mã vận đơn</th><th>Phương thức<br />thanh toán</th><th>Số tiền</th><th>Trạng thái<br />thanh toán</th><th><button type="button" className={styles.sortButton} onClick={() => setSortDesc((value) => !value)}>Ngày tạo giao dịch {sortDesc ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}</button></th><th>Ngày thanh toán</th><th><span className="sr-only">Thao tác</span></th>
              </tr></thead><tbody>{visible.map((item) => {
                const Icon = statusIcon[item.status]
                return <tr key={item.id}>
                  <td><button type="button" className={styles.codeButton} onClick={() => setSelected(item)}>{item.id}</button></td><td><Link className={styles.code} href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`}>{item.trackingCode}</Link></td><td>{item.method}</td><td className={styles.amount}>{money(item.amount)}</td><td><Badge variant="outline" className={`${styles.badge} ${statusClass[item.status]}`}><Icon aria-hidden="true" />{item.status}</Badge></td><td>{dateTime(item.createdAt)}</td><td>{dateTime(item.paidAt)}</td><td><DropdownMenu><DropdownMenuTrigger render={<Button variant="ghost" size="icon" className={styles.rowMenu} aria-label={`Thao tác với giao dịch ${item.id}`}><MoreHorizontal /></Button>} /><DropdownMenuContent align="end"><DropdownMenuGroup><DropdownMenuItem onClick={() => setSelected(item)}><CreditCard /><span>Xem chi tiết giao dịch</span></DropdownMenuItem><DropdownMenuItem render={<Link href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`} />}><ExternalLink /><span>Xem vận đơn liên quan</span></DropdownMenuItem><DropdownMenuItem onClick={() => void copyTransaction(item.id)}>{copied === item.id ? <Check /> : <Clipboard />}<span>{copied === item.id ? "Đã sao chép mã" : "Sao chép mã giao dịch"}</span></DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu></td>
                </tr>
              })}</tbody></table></div>
              <div className={styles.mobileCards}>{visible.map((item) => {
                const Icon = statusIcon[item.status]
                return <article className={styles.mobilePayment} key={item.id}><div className={styles.mobileCardTop}><div><button type="button" className={styles.codeButton} onClick={() => setSelected(item)}>{item.id}</button><Link className={styles.code} href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`}>{item.trackingCode}</Link></div><Badge variant="outline" className={`${styles.badge} ${statusClass[item.status]}`}><Icon aria-hidden="true" />{item.status}</Badge></div><div className={styles.mobileDetails}><span>{item.method}</span><span>Tạo lúc {dateTime(item.createdAt)}</span><strong>{money(item.amount)}</strong></div><div className={styles.mobileCardBottom}><span>Thanh toán: {dateTime(item.paidAt)}</span><DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" size="sm"><MoreHorizontal />Thao tác</Button>} /><DropdownMenuContent align="end"><DropdownMenuGroup><DropdownMenuItem onClick={() => setSelected(item)}><CreditCard /><span>Xem chi tiết giao dịch</span></DropdownMenuItem><DropdownMenuItem render={<Link href={`/dashboard/shipments/${encodeURIComponent(item.trackingCode)}`} />}><ExternalLink /><span>Xem vận đơn liên quan</span></DropdownMenuItem><DropdownMenuItem onClick={() => void copyTransaction(item.id)}><Clipboard /><span>Sao chép mã giao dịch</span></DropdownMenuItem></DropdownMenuGroup></DropdownMenuContent></DropdownMenu></div></article>
              })}</div>
              <nav className={styles.pagination} aria-label="Phân trang lịch sử thanh toán"><span>Trang {currentPage} / {pageCount}</span><div><Button variant="outline" size="icon" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft /></Button>{Array.from({ length: pageCount }).map((_, index) => <Button key={index} variant={currentPage === index + 1 ? "default" : "outline"} className={styles.pageNumber} onClick={() => setPage(index + 1)} aria-current={currentPage === index + 1 ? "page" : undefined}>{index + 1}</Button>)}<Button variant="outline" size="icon" aria-label="Trang sau" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronRight /></Button></div></nav>
            </> : <Empty className={styles.empty}><EmptyHeader><EmptyMedia variant="icon"><Search /></EmptyMedia><EmptyTitle>{hasFilters ? "Không tìm thấy giao dịch" : "Chưa có giao dịch nào"}</EmptyTitle><EmptyDescription>{hasFilters ? "Hãy thử thay đổi từ khóa hoặc bộ lọc để xem kết quả khác." : "Lịch sử thanh toán sẽ xuất hiện tại đây khi bạn có giao dịch."}</EmptyDescription></EmptyHeader>{hasFilters && <Button variant="outline" onClick={resetFilters}>Đặt lại bộ lọc</Button>}</Empty>}
          </CardContent>
        </Card>
        <p className={styles.privacyNote}><ShieldCheck aria-hidden="true" />Chỉ hiển thị lịch sử giao dịch thuộc tài khoản khách hàng hiện tại. Không lưu hoặc hiển thị thông tin thẻ, tài khoản ngân hàng.</p>
        {notice && <div className={styles.notice} role="status"><span>{notice}</span><button type="button" aria-label="Đóng thông báo" onClick={() => setNotice("")}><X /></button></div>}
        <footer className={styles.footer}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
      </main>
    </div>

    {selected && <div className={styles.dialogBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null) }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="payment-detail-title" aria-describedby="payment-detail-description" tabIndex={-1}><button className={styles.dialogClose} type="button" aria-label="Đóng chi tiết giao dịch" onClick={() => setSelected(null)}><X /></button><span className={styles.dialogIcon}><CreditCard aria-hidden="true" /></span><p className={styles.dialogEyebrow}>CHI TIẾT THANH TOÁN</p><h2 id="payment-detail-title">Giao dịch {selected.status.toLocaleLowerCase("vi")}</h2><p className={styles.dialogIntro} id="payment-detail-description">Thông tin phí vận chuyển và thời điểm xử lý của giao dịch này.</p><div className={styles.detailAmount}><span>Số tiền giao dịch</span><strong>{money(selected.amount)}</strong></div><dl className={styles.detailList}><div><dt>Mã giao dịch</dt><dd>{selected.id}</dd></div><div><dt>Mã vận đơn</dt><dd><Link href={`/dashboard/shipments/${encodeURIComponent(selected.trackingCode)}`} onClick={() => setSelected(null)}>{selected.trackingCode}<ExternalLink aria-hidden="true" /></Link></dd></div><div><dt>Phương thức thanh toán</dt><dd>{selected.method}</dd></div><div><dt>Trạng thái thanh toán</dt><dd><Badge variant="outline" className={`${styles.badge} ${statusClass[selected.status]}`}>{selected.status}</Badge></dd></div>{selected.providerRef && <div><dt>Mã tham chiếu đơn vị thanh toán</dt><dd>{selected.providerRef}</dd></div>}<div><dt>Ngày tạo giao dịch</dt><dd>{dateTime(selected.createdAt)}</dd></div><div><dt>Ngày thanh toán</dt><dd>{dateTime(selected.paidAt)}</dd></div></dl>{selected.failureInfo && <div className={styles.failureInfo}><strong><XCircle aria-hidden="true" />Thông tin giao dịch</strong><p>{selected.failureInfo}</p></div>}<p className={styles.dialogFootnote}>Mã tham chiếu chỉ dùng để tra soát giao dịch, không bao gồm thông tin thẻ hoặc tài khoản ngân hàng.</p><div className={styles.dialogActions}><Button variant="outline" onClick={() => void copyTransaction(selected.id)}>{copied === selected.id ? <Check data-icon="inline-start" /> : <Clipboard data-icon="inline-start" />}{copied === selected.id ? "Đã sao chép" : "Sao chép mã"}</Button><Button onClick={() => setSelected(null)}>Đóng</Button></div></section></div>}
  </div>
}
