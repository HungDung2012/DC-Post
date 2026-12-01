"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  AlertCircle, ArrowDown, ArrowUp, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight,
  CircleDollarSign, Clipboard, Clock3, CreditCard, ExternalLink, Filter, Menu, MoreHorizontal,
  Package, PackageCheck, PackageOpen, PackagePlus, Search, Truck, X, XCircle,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./shipments-management.module.css"

import { previewShipments, type PreviewShipment, type PreviewShipmentStatus } from "./customer-records-preview"

const statuses: PreviewShipmentStatus[] = ["Chờ lấy hàng", "Đang vận chuyển", "Giao thành công", "Giao thất bại", "Đã hủy"]
const statusTone: Record<PreviewShipmentStatus, string> = { "Chờ lấy hàng": styles.awaiting, "Đang vận chuyển": styles.transit, "Giao thành công": styles.delivered, "Giao thất bại": styles.failed, "Đã hủy": styles.cancelled }
const countStatus = (status: PreviewShipmentStatus) => previewShipments.filter((shipment) => shipment.status === status).length
const metrics = [
  { label: "Tổng vận đơn", value: previewShipments.length, icon: Package, tone: styles.blue },
  { label: "Chờ lấy hoặc gửi hàng", value: countStatus("Chờ lấy hàng"), icon: Clock3, tone: styles.amber },
  { label: "Đang vận chuyển", value: countStatus("Đang vận chuyển"), icon: Truck, tone: styles.indigo },
  { label: "Giao thành công", value: countStatus("Giao thành công"), icon: PackageCheck, tone: styles.green },
  { label: "Giao thất bại", value: countStatus("Giao thất bại"), icon: AlertCircle, tone: styles.red },
  { label: "Đã hủy", value: countStatus("Đã hủy"), icon: XCircle, tone: styles.slate },
]
const money = (value: number) => new Intl.NumberFormat("vi-VN").format(value) + " ₫"

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: string[] }) {
  return <label className={styles.filterField}><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">Tất cả</option>{options.map((option) => <option key={option}>{option}</option>)}</select></label>
}

export function ShipmentsManagement() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const [paymentStatus, setPaymentStatus] = useState("")
  const [paymentMethod, setPaymentMethod] = useState("")
  const [pickup, setPickup] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [pageSize, setPageSize] = useState(5)
  const [page, setPage] = useState(1)
  const [sortDesc, setSortDesc] = useState(true)
  const [cancelTarget, setCancelTarget] = useState<PreviewShipment | null>(null)
  const [reason, setReason] = useState("")
  const [notice, setNotice] = useState("")
  const [copied, setCopied] = useState("")
  const [showOutage, setShowOutage] = useState(false)

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("vi")
    return previewShipments.filter((item) => {
      const matchesQuery = !needle || `${item.code} ${item.recipient} ${item.phone}`.toLocaleLowerCase("vi").includes(needle)
      const matchesStatus = !status || item.status === status
      const matchesPaid = !paymentStatus || (paymentStatus === "Đã thanh toán" ? item.paid : !item.paid)
      const matchesMethod = !paymentMethod || item.payment === paymentMethod
      const matchesPickup = !pickup || item.method === pickup
      const toISO = (date: string) => { const [day, month, year] = date.split("/"); return `${year}-${month}-${day}` }
      return matchesQuery && matchesStatus && matchesPaid && matchesMethod && matchesPickup && (!startDate || toISO(item.date) >= startDate) && (!endDate || toISO(item.date) <= endDate)
    }).sort((a, b) => sortDesc ? b.date.split("/").reverse().join("").localeCompare(a.date.split("/").reverse().join("")) : a.date.split("/").reverse().join("").localeCompare(b.date.split("/").reverse().join("")))
  }, [query, status, paymentStatus, paymentMethod, pickup, startDate, endDate, sortDesc])

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const resetFilters = () => { setQuery(""); setStatus(""); setPaymentStatus(""); setPaymentMethod(""); setPickup(""); setStartDate(""); setEndDate(""); setPage(1) }
  const copyCode = async (code: string) => { try { await navigator.clipboard.writeText(code); setCopied(code); window.setTimeout(() => setCopied(""), 1800) } catch { setNotice("Không thể sao chép mã vận đơn trên thiết bị này.") } }

  return <div className={styles.root}>
    <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={{ current: null }} activePage="shipments" />
    <div className={styles.mainColumn}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <Button className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>{mobileOpen ? <X /> : <Menu />}</Button>
          <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Quản lý vận đơn</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
        </div>
        <div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.avatar}><AvatarFallback>MA</AvatarFallback></Avatar><strong>Minh Anh</strong></div>
      </header>

      <main className={styles.content}>
        <section className={styles.pageHeading}>
          <div><p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p><h1>Quản lý vận đơn</h1><p className={styles.description}>Theo dõi, tra cứu và quản lý tất cả vận đơn của bạn.</p></div>
          <Button nativeButton={false} role="link" className={styles.primaryButton} render={<Link href="/dashboard/shipments/create" />}><PackagePlus data-icon="inline-start" />Tạo vận đơn mới</Button>
        </section>

        <section className={styles.metricGrid} aria-label="Thống kê vận đơn">
          {metrics.map(({ label, value, icon: Icon, tone }) => <Card className={styles.metricCard} key={label}><CardHeader><CardTitle>{label}</CardTitle><span className={`${styles.metricIcon} ${tone}`}><Icon aria-hidden="true" /></span></CardHeader><CardContent><strong>{value}</strong><span>So với toàn bộ vận đơn</span></CardContent></Card>)}
        </section>

        <Card className={styles.listCard}>
          <CardHeader className={styles.listHeader}><div><CardTitle>Danh sách vận đơn</CardTitle><p>Dữ liệu minh họa cho bản xem trước · Không phản ánh trạng thái vận đơn thực tế</p></div><Button variant="outline" size="sm" onClick={() => setShowOutage((value) => !value)}><AlertCircle data-icon="inline-start" />{showOutage ? "Ẩn thông báo" : "Tình trạng dịch vụ"}</Button></CardHeader>
          {showOutage && <Alert variant="destructive" className={styles.outage}><AlertCircle /><AlertTitle>Dịch vụ dữ liệu tạm thời không khả dụng</AlertTitle><AlertDescription>Không thể kết nối dịch vụ vận đơn. Vui lòng thử lại sau; dữ liệu mẫu hiện tại chỉ phục vụ xem trước.</AlertDescription></Alert>}
          <CardContent className={styles.listContent}>
            <div className={styles.filters}>
              <label className={`${styles.filterField} ${styles.searchField}`}><span>Tìm kiếm vận đơn</span><span className={styles.searchInput}><Search aria-hidden="true" /><input aria-label="Tìm mã vận đơn, tên hoặc số điện thoại" placeholder="Mã vận đơn, tên hoặc số điện thoại" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} /></span></label>
              <FilterSelect label="Trạng thái vận chuyển" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={statuses} />
              <FilterSelect label="Trạng thái thanh toán" value={paymentStatus} onChange={setPaymentStatus} options={["Đã thanh toán", "Chưa thanh toán"]} />
              <FilterSelect label="Phương thức thanh toán" value={paymentMethod} onChange={setPaymentMethod} options={["VNPay", "Tiền mặt"]} />
              <FilterSelect label="Hình thức gửi hàng" value={pickup} onChange={setPickup} options={["Lấy hàng tận nơi", "Gửi tại bưu cục"]} />
              <div className={styles.dateFilters}><label className={styles.filterField}><span>Từ ngày</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Ngày bắt đầu" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></span></label><label className={styles.filterField}><span>Đến ngày</span><span className={styles.dateInput}><CalendarDays aria-hidden="true" /><input aria-label="Ngày kết thúc" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} /></span></label></div>
              <Button className={styles.resetButton} variant="ghost" size="sm" onClick={resetFilters}><Filter data-icon="inline-start" />Đặt lại bộ lọc</Button>
            </div>

            <div className={styles.tableToolbar}><p>Hiển thị <strong>{filtered.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filtered.length)}</strong> trong tổng số <strong>{filtered.length}</strong> vận đơn</p><label className={styles.pageSize}>Số dòng<select aria-label="Số dòng mỗi trang" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1) }}><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option></select></label></div>

            {visible.length ? <>
              <div className={styles.tableWrap}><table className={styles.table}><thead><tr>
                <th><button type="button" className={styles.sortButton} onClick={() => setSortDesc((value) => !value)}>Mã vận đơn <ArrowDown aria-hidden="true" /></button></th><th>Người nhận</th><th>Số điện thoại<br />người nhận</th><th>Hình thức gửi hàng</th><th><button type="button" className={styles.sortButton} onClick={() => setSortDesc((value) => !value)}>Ngày tạo {sortDesc ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}</button></th><th>Phí vận chuyển</th><th>Phương thức<br />thanh toán</th><th>Trạng thái<br />thanh toán</th><th>Trạng thái<br />vận chuyển</th><th><span className="sr-only">Thao tác</span></th>
              </tr></thead><tbody>{visible.map((item) => <tr key={item.code}>
                <td><span className={styles.code}>{item.code}</span></td><td className={styles.recipient}>{item.recipient}</td><td>{item.phone}</td><td>{item.method}</td><td>{item.date}</td><td className={styles.fee}>{money(item.fee)}</td><td>{item.payment}</td><td><Badge variant="outline" className={`${styles.badge} ${item.paid ? styles.paid : styles.unpaid}`}>{item.paid ? "Đã thanh toán" : "Chưa thanh toán"}</Badge></td><td><Badge variant="outline" className={`${styles.badge} ${statusTone[item.status]}`}>{item.status}</Badge></td><td><DropdownMenu><DropdownMenuTrigger render={<Button variant="ghost" size="icon" className={styles.rowMenu} aria-label={`Thao tác với vận đơn ${item.code}`}><MoreHorizontal /></Button>} /><DropdownMenuContent align="end"><DropdownMenuItem render={<Link href={`/dashboard/shipments/${encodeURIComponent(item.code)}`} />}><PackageOpen /><span>Xem chi tiết</span></DropdownMenuItem><DropdownMenuItem onClick={() => void copyCode(item.code)}>{copied === item.code ? <Check /> : <Clipboard />}<span>{copied === item.code ? "Đã sao chép mã" : "Sao chép mã vận đơn"}</span></DropdownMenuItem><DropdownMenuItem render={<Link href={`/tra-cuu?ma=${encodeURIComponent(item.code)}`} />}><ExternalLink /><span>Tra cứu vận đơn</span></DropdownMenuItem>{item.cancellable && <><DropdownMenuSeparator /><DropdownMenuItem className={styles.dangerItem} onClick={() => { setCancelTarget(item); setReason("") }}><XCircle /><span>Hủy vận đơn</span></DropdownMenuItem></>}</DropdownMenuContent></DropdownMenu></td>
              </tr>)}</tbody></table></div>
              <div className={styles.mobileCards}>{visible.map((item) => <article className={styles.mobileShipment} key={item.code}><div className={styles.mobileCardTop}><div><span className={styles.code}>{item.code}</span><p>{item.recipient} · {item.phone}</p></div><Badge variant="outline" className={`${styles.badge} ${statusTone[item.status]}`}>{item.status}</Badge></div><div className={styles.mobileDetails}><span>{item.method}</span><span>{item.date}</span><strong>{money(item.fee)}</strong></div><div className={styles.mobileCardBottom}><Badge variant="outline" className={`${styles.badge} ${item.paid ? styles.paid : styles.unpaid}`}>{item.paid ? "Đã thanh toán" : "Chưa thanh toán"}</Badge><DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" size="sm"><MoreHorizontal />Thao tác</Button>} /><DropdownMenuContent align="end"><DropdownMenuItem render={<Link href={`/dashboard/shipments/${encodeURIComponent(item.code)}`} />}><PackageOpen /><span>Xem chi tiết</span></DropdownMenuItem><DropdownMenuItem onClick={() => void copyCode(item.code)}><Clipboard /><span>Sao chép mã vận đơn</span></DropdownMenuItem><DropdownMenuItem render={<Link href={`/tra-cuu?ma=${encodeURIComponent(item.code)}`} />}><ExternalLink /><span>Tra cứu vận đơn</span></DropdownMenuItem>{item.cancellable && <DropdownMenuItem className={styles.dangerItem} onClick={() => setCancelTarget(item)}><XCircle /><span>Hủy vận đơn</span></DropdownMenuItem>}</DropdownMenuContent></DropdownMenu></div></article>)}</div>
              <nav className={styles.pagination} aria-label="Phân trang"><span>Trang {currentPage} / {pageCount}</span><div><Button variant="outline" size="icon" aria-label="Trang trước" disabled={currentPage <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}><ChevronLeft /></Button>{Array.from({ length: pageCount }).map((_, index) => <Button key={index} variant={currentPage === index + 1 ? "default" : "outline"} className={styles.pageNumber} onClick={() => setPage(index + 1)} aria-current={currentPage === index + 1 ? "page" : undefined}>{index + 1}</Button>)}<Button variant="outline" size="icon" aria-label="Trang sau" disabled={currentPage >= pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}><ChevronRight /></Button></div></nav>
            </> : <Empty className={styles.empty}><EmptyHeader><EmptyMedia variant="icon"><PackageOpen /></EmptyMedia><EmptyTitle>{query || status || paymentStatus || paymentMethod || pickup || startDate || endDate ? "Không tìm thấy vận đơn" : "Chưa có vận đơn nào"}</EmptyTitle><EmptyDescription>{query || status || paymentStatus || paymentMethod || pickup || startDate || endDate ? "Hãy thử thay đổi từ khóa hoặc bộ lọc để xem kết quả khác." : "Vận đơn của bạn sẽ xuất hiện tại đây sau khi được tạo."}</EmptyDescription></EmptyHeader>{(query || status || paymentStatus || paymentMethod || pickup || startDate || endDate) && <Button variant="outline" onClick={resetFilters}>Đặt lại bộ lọc</Button>}</Empty>}
          </CardContent>
        </Card>
        {notice && <div className={styles.notice} role="status"><span>{notice}</span><button aria-label="Đóng thông báo" onClick={() => setNotice("")}><X /></button></div>}
        <footer className={styles.footer}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
      </main>
    </div>

    {cancelTarget && <div className={styles.dialogBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCancelTarget(null) }}><section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="cancel-title" aria-describedby="cancel-warning"><button className={styles.dialogClose} aria-label="Đóng" onClick={() => setCancelTarget(null)}><X /></button><span className={styles.dialogIcon}><XCircle /></span><h2 id="cancel-title">Xác nhận hủy vận đơn</h2><p className={styles.dialogIntro}>Bạn đang yêu cầu hủy vận đơn <strong>{cancelTarget.code}</strong>.</p><label className={styles.reasonField} htmlFor="cancel-reason">Lý do hủy <span>(không bắt buộc)</span><textarea id="cancel-reason" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Nhập lý do hủy vận đơn..." rows={3} /></label><Alert variant="destructive" className={styles.warning}><AlertCircle /><AlertTitle id="cancel-warning">Thao tác này không thể hoàn tác</AlertTitle><AlertDescription>Vui lòng kiểm tra kỹ trước khi xác nhận hủy vận đơn.</AlertDescription></Alert><p className={styles.refundInfo}><CircleDollarSign aria-hidden="true" />Giao dịch VNPay đã thanh toán có thể được hoàn tiền toàn bộ sau khi yêu cầu hủy được xử lý thành công.</p><div className={styles.dialogActions}><Button variant="outline" onClick={() => setCancelTarget(null)}>Đóng</Button><Button variant="destructive" onClick={() => { setNotice(`Yêu cầu hủy ${cancelTarget.code} đã được ghi nhận trong bản xem trước.`); setCancelTarget(null) }}>Xác nhận hủy</Button></div><p className={styles.mockNote}>Bản xem trước minh họa — trạng thái hủy sẽ do hệ thống xử lý.</p></section></div>}
  </div>
}

export function ShipmentsLoadingState() {
  return <div className={styles.loadingState} role="status" aria-label="Đang tải danh sách vận đơn"><div className={styles.metricGrid}>{metrics.map(({ label }) => <Skeleton key={label} className={styles.metricSkeleton} />)}</div><Skeleton className={styles.tableSkeleton} /><span className="sr-only">Đang tải danh sách vận đơn…</span></div>
}
