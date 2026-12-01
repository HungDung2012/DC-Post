"use client"

import { useState } from "react"
import Link from "next/link"
import {
  AlertCircle, ArrowLeft, ArrowRight, Banknote, Box, Check, CheckCircle2, CircleDollarSign, Clipboard, Clock3,
  CreditCard, MapPin, Package, PackageCheck, Ruler, RotateCcw, ShieldCheck, Truck, UserRound, Wallet, X,
} from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardSidebar } from "./dashboard-sidebar"
import { fallbackShipment, shipmentDetails, type ShipmentDetail, type TrackingEvent } from "./shipment-details-data"
import styles from "./shipment-details.module.css"

const money = (amount: number) => `${new Intl.NumberFormat("vi-VN").format(amount)} ₫`
const timelineIcons = { package: Package, truck: Truck, check: Check, alert: AlertCircle, clock: Clock3 }

function DetailRow({ label, value, icon: Icon }: { label: string; value?: string; icon?: typeof Package }) {
  if (!value) return null
  return <div className={styles.detailRow}><span>{Icon && <Icon aria-hidden="true" />}{label}</span><strong>{value}</strong></div>
}

function SectionCard({ title, icon: Icon, children, className = "" }: { title: string; icon: typeof Package; children: React.ReactNode; className?: string }) {
  return <Card className={`${styles.card} ${className}`}><CardHeader className={styles.cardHeader}><span className={styles.sectionIcon}><Icon aria-hidden="true" /></span><CardTitle>{title}</CardTitle></CardHeader><CardContent className={styles.cardContent}>{children}</CardContent></Card>
}

function StatusPill({ children, tone }: { children: React.ReactNode; tone: string }) {
  return <Badge variant="outline" className={`${styles.statusBadge} ${styles[tone]}`}>{children}</Badge>
}

function ContactCard({ title, name, phone, address, icon: Icon }: { title: string; name: string; phone: string; address: string; icon: typeof Package }) {
  return <SectionCard title={title} icon={Icon}><div className={styles.contactIdentity}><Avatar className={styles.contactAvatar}><AvatarFallback>{name.split(" ").slice(-2).map((part) => part[0]).join("")}</AvatarFallback></Avatar><div><strong>{name}</strong><span>{phone}</span></div></div><div className={styles.address}><MapPin aria-hidden="true" /><span>{address}</span></div></SectionCard>
}

function TrackingTimeline({ shipment }: { shipment: ShipmentDetail }) {
  if (shipment.trackingState === "loading") return <div className={styles.stateBox}><span className={styles.loadingDot} /><strong>Đang tải lịch sử vận chuyển</strong><span>Vui lòng chờ trong giây lát.</span></div>
  if (shipment.trackingState === "unavailable") return <div className={styles.stateBox}><span className={`${styles.stateIcon} ${styles.warningIcon}`}><AlertCircle /></span><strong>Lịch sử vận chuyển tạm thời chưa khả dụng</strong><span>Thông tin sẽ được cập nhật khi nhận được dữ liệu từ đơn vị vận chuyển.</span></div>
  if (shipment.trackingState === "empty" || shipment.tracking.length === 0) return <div className={styles.stateBox}><span className={styles.stateIcon}><Package /></span><strong>Chưa có cập nhật vận chuyển</strong><span>Lịch sử sẽ hiển thị sau khi đơn vị vận chuyển tiếp nhận kiện hàng.</span></div>
  return <ol className={styles.timeline}>{shipment.tracking.map((event, index) => <TimelineItem key={`${event.timestamp}-${event.title}`} event={event} latest={index === shipment.tracking.length - 1} first={index === 0} />)}</ol>
}

function TimelineItem({ event, latest, first }: { event: TrackingEvent; latest: boolean; first: boolean }) {
  const Icon = timelineIcons[event.icon]
  return <li className={`${styles.timelineItem} ${latest ? styles.timelineLatest : styles.timelineDone}`}><span className={styles.timelineRail}><span className={styles.timelineMarker}>{latest ? <Icon aria-hidden="true" /> : <Check aria-hidden="true" />}</span></span><div className={styles.timelineBody}><div className={styles.timelineTitleLine}><strong>{event.title}</strong>{latest && <span className={styles.currentTag}>Mới nhất</span>}</div><time>{event.timestamp}</time>{event.location && <span className={styles.timelineLocation}><MapPin aria-hidden="true" />{event.location}</span>}<p>{event.description}</p>{first && <span className="sr-only">Sự kiện đầu tiên</span>}</div></li>
}

export function ShipmentDetails({ shipmentId }: { shipmentId: string }) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState("")
  const shipment = shipmentDetails[shipmentId] ?? { ...fallbackShipment, id: shipmentId, code: shipmentId }
  const status = shipment.status
  const statusTone = shipment.statusTone
  const totalGoods = shipment.goods.reduce((total, item) => total + item.value, 0)
  const canCancel = shipment.cancellable
  const totalColumns = 5

  const copyTrackingCode = async () => {
    try {
      await navigator.clipboard.writeText(shipment.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setNotice("Không thể sao chép mã vận đơn trên thiết bị này.")
    }
  }

  return <div className={styles.root}>
    <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={{ current: null }} activePage="shipments" />
    <div className={styles.mainColumn}>
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}><Button className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>{mobileOpen ? <X /> : <Package />}</Button><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard/shipments" />}>Quản lý vận đơn</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Chi tiết vận đơn</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb></div>
        <div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.avatar}><AvatarFallback>MA</AvatarFallback></Avatar><strong>Minh Anh</strong></div>
      </header>
      <main className={styles.content}>
        <div className={styles.backLine}><Button nativeButton={false} role="link" variant="ghost" size="sm" render={<Link href="/dashboard/shipments" />}><ArrowLeft data-icon="inline-start" />Quay lại danh sách</Button><span className={styles.mockLabel}><ShieldCheck aria-hidden="true" />Dữ liệu minh họa</span></div>
        <section className={styles.pageHeading}>
          <div className={styles.headingMain}><p className={styles.eyebrow}>CHI TIẾT VẬN ĐƠN</p><div className={styles.titleLine}><h1>{shipment.code}</h1><Button className={styles.copyButton} variant="outline" size="icon" aria-label={copied ? "Đã sao chép mã vận đơn" : "Sao chép mã vận đơn"} onClick={() => void copyTrackingCode()}>{copied ? <Check /> : <Clipboard />}</Button></div><div className={styles.headingMeta}><StatusPill tone={statusTone}>{status}</StatusPill><span><Clock3 aria-hidden="true" />Tạo ngày {shipment.createdAt}</span></div></div>
          {canCancel && <Button variant="outline" className={styles.cancelButton} onClick={() => setNotice("Yêu cầu hủy vận đơn chỉ được minh họa trong bản xem trước. Trạng thái thực tế do đơn vị vận chuyển cập nhật.")}><X data-icon="inline-start" />Hủy vận đơn</Button>}
        </section>
        {notice && <div className={styles.notice} role="status"><span>{notice}</span><button aria-label="Đóng thông báo" onClick={() => setNotice("")}><X /></button></div>}

        <section className={styles.statusGrid} aria-label="Tổng quan trạng thái">
          <article className={`${styles.statusCard} ${styles.transportCard}`}><span className={styles.statusIcon}><Truck aria-hidden="true" /></span><div><span>Trạng thái vận chuyển</span><StatusPill tone={statusTone}>{status}</StatusPill></div><small>Cập nhật từ đơn vị vận chuyển</small></article>
          <article className={`${styles.statusCard} ${styles.paymentCard}`}><span className={styles.statusIcon}><CreditCard aria-hidden="true" /></span><div><span>Trạng thái thanh toán</span><StatusPill tone={shipment.paymentStatus === "Đã thanh toán" ? "delivered" : "awaiting"}>{shipment.paymentStatus}</StatusPill></div><small>{shipment.paymentDate ? `Thanh toán lúc ${shipment.paymentDate}` : "Chưa ghi nhận giao dịch"}</small></article>
          {shipment.refund && <article className={`${styles.statusCard} ${styles.refundCard}`}><span className={styles.statusIcon}><RotateCcw aria-hidden="true" /></span><div><span>Trạng thái hoàn tiền</span><StatusPill tone={shipment.refund.status === "Đã hoàn tiền" ? "delivered" : "awaiting"}>{shipment.refund.status}</StatusPill></div><small>Yêu cầu lúc {shipment.refund.requestedAt}</small></article>}
        </section>

        <div className={styles.columns}>
          <div className={styles.leftColumn}>
            <div className={styles.contactGrid}><ContactCard title="Thông tin người gửi" name={shipment.sender.name} phone={shipment.sender.phone} address={shipment.sender.address} icon={UserRound} /><ContactCard title="Thông tin người nhận" name={shipment.recipient.name} phone={shipment.recipient.phone} address={shipment.recipient.address} icon={MapPin} /></div>
            <SectionCard title="Thông tin lấy hàng" icon={PackageCheck}><div className={styles.detailGrid}><DetailRow label="Hình thức lấy hàng" value={shipment.pickupMethod} /><DetailRow label="Địa chỉ lấy hàng" value={shipment.pickupAddress} /><DetailRow label="Bưu cục gửi hàng" value={shipment.postOffice} /><DetailRow label="Kênh tạo vận đơn" value={shipment.channel} /></div></SectionCard>
            <SectionCard title="Thông tin kiện hàng" icon={Box}><div className={styles.detailGrid}><DetailRow label="Khối lượng" value={shipment.weight} icon={Package} /><DetailRow label="Kích thước (D × R × C)" value={shipment.dimensions} icon={Ruler} /><DetailRow label="Ghi chú vận chuyển" value={shipment.notes || "Không có ghi chú"} /></div></SectionCard>
            <SectionCard title="Danh sách hàng hóa" icon={Package}><div className={styles.tableWrap}><table className={styles.goodsTable}><thead><tr><th>Tên hàng hóa</th><th>Danh mục</th><th>Số lượng</th><th>Giá trị khai báo</th><th>Ghi chú</th></tr></thead><tbody>{shipment.goods.map((item, index) => <tr key={`${item.name}-${index}`}><td><strong>{item.name}</strong></td><td>{item.category}</td><td>{item.quantity}</td><td>{money(item.value)}</td><td>{item.notes || "—"}</td></tr>)}</tbody><tfoot><tr><td colSpan={totalColumns - 1}>Tổng giá trị khai báo</td><td>{money(totalGoods)}</td></tr></tfoot></table></div><div className={styles.mobileGoods}>{shipment.goods.map((item, index) => <article key={`${item.name}-${index}`}><strong>{item.name}</strong><span>{item.category} · SL {item.quantity}</span><b>{money(item.value)}</b>{item.notes && <small>{item.notes}</small>}</article>)}<div className={styles.mobileGoodsTotal}><span>Tổng giá trị khai báo</span><strong>{money(totalGoods)}</strong></div></div></SectionCard>
            {(shipment.outcome || shipment.failureReason) && <SectionCard title="Kết quả giao hàng" icon={shipment.statusTone === "delivered" ? CheckCircle2 : AlertCircle}><div className={styles.outcomeBox}><StatusPill tone={shipment.statusTone}>{shipment.outcome ?? "Đang chờ kết quả"}</StatusPill>{shipment.deliveredAt && <DetailRow label="Thời điểm giao thành công" value={shipment.deliveredAt} />}{shipment.failureReason && <DetailRow label="Lý do giao chưa thành công" value={shipment.failureReason} />}</div></SectionCard>}
            {shipment.cancellationReason && <SectionCard title="Thông tin hủy vận đơn" icon={RotateCcw}><div className={styles.detailGrid}><DetailRow label="Lý do hủy" value={shipment.cancellationReason} /><DetailRow label="Thời điểm hủy" value={shipment.cancelledAt} />{shipment.refund && <DetailRow label="Thông tin hoàn tiền" value={`${money(shipment.refund.amount)} · ${shipment.refund.status}`} />}</div></SectionCard>}
          </div>
          <aside className={styles.rightColumn}>
            <SectionCard title="Hành trình vận chuyển" icon={Truck} className={styles.timelineCard}><p className={styles.cardIntro}>Thông tin hành trình được cập nhật từ đơn vị vận chuyển.</p><TrackingTimeline shipment={shipment} /></SectionCard>
            <SectionCard title="Chi tiết thanh toán" icon={Wallet}><div className={styles.paymentAmount}><span>Phí vận chuyển</span><strong>{money(shipment.fee)}</strong></div><div className={styles.detailGrid}><DetailRow label="Phương thức thanh toán" value={shipment.paymentMethod} /><DetailRow label="Trạng thái thanh toán" value={shipment.paymentStatus} /><DetailRow label="Mã giao dịch" value={shipment.transactionRef} /><DetailRow label="Ngày thanh toán" value={shipment.paymentDate ?? "Chưa thanh toán"} /></div><Button nativeButton={false} role="link" variant="outline" render={<Link href="/dashboard/payments" />}>Xem lịch sử thanh toán<ArrowRight data-icon="inline-end" /></Button>{shipment.retryPayment && <Button className={styles.retryButton} onClick={() => setNotice("Tính năng thanh toán sẽ khả dụng khi kết nối dịch vụ thanh toán.")}><CircleDollarSign data-icon="inline-start" />Thử thanh toán lại</Button>}</SectionCard>
            {shipment.refund && <SectionCard title="Thông tin hoàn tiền" icon={RotateCcw}><div className={styles.paymentAmount}><span>Số tiền hoàn</span><strong>{money(shipment.refund.amount)}</strong></div><div className={styles.detailGrid}><DetailRow label="Trạng thái hoàn tiền" value={shipment.refund.status} /><DetailRow label="Ngày yêu cầu" value={shipment.refund.requestedAt} /><DetailRow label="Ngày hoàn tất" value={shipment.refund.completedAt} /><DetailRow label="Thông tin lỗi" value={shipment.refund.failureInfo} /></div><Button nativeButton={false} role="link" variant="outline" render={<Link href="/dashboard/refunds" />}>Xem lịch sử hoàn tiền<ArrowRight data-icon="inline-end" /></Button></SectionCard>}
            <div className={styles.infoNote}><Banknote aria-hidden="true" /><p>Chi tiết đơn hàng và trạng thái được cung cấp để tham khảo. Thông tin thực tế sẽ đồng bộ từ hệ thống vận chuyển.</p></div>
          </aside>
        </div>
        <footer className={styles.footer}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
      </main>
    </div>
  </div>
}
