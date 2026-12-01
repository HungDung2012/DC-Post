"use client"

import { useState, type FormEvent } from "react"
import { AlertTriangle, ArrowRight, Check, CircleHelp, Clock3, PackageCheck, Search, ShieldCheck } from "lucide-react"
import { PublicFooter, PublicHeader } from "@/components/public-site-chrome"
import { publicShipmentPreviews, type PublicShipmentPreview } from "@/components/mock-shipment-data"

type SearchState = "idle" | "loading" | "found" | "not-found" | "unavailable"

export default function PublicTrackingPage() {
  const [code, setCode] = useState("")
  const [status, setStatus] = useState<SearchState>("idle")
  const [shipment, setShipment] = useState<PublicShipmentPreview | null>(null)

  function searchShipment(value = code) {
    const normalized = value.trim().toUpperCase()
    if (!normalized) return
    setCode(normalized)
    setShipment(null)
    setStatus("loading")
    window.setTimeout(() => {
      if (normalized === "SF503000") {
        setStatus("unavailable")
        return
      }
      const result = publicShipmentPreviews[normalized]
      setShipment(result ?? null)
      setStatus(result ? "found" : "not-found")
    }, 550)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    searchShipment()
  }

  const isBusy = status === "loading"
  return <main className="public-page"><PublicHeader active="tracking" /><section className="tracking-page-hero"><div className="container"><div className="tracking-page-heading"><span className="eyebrow"><span className="eyebrow-line" /> THEO DÕI HÀNH TRÌNH</span><h1>Đơn hàng của bạn,<br /><span>đang ở đâu?</span></h1><p>Nhập mã vận đơn để xem cập nhật mới nhất. Thông tin người gửi và người nhận luôn được bảo mật.</p></div><form className="tracking-page-search" onSubmit={handleSubmit}><label htmlFor="public-tracking-code">Mã vận đơn</label><div className="tracking-page-controls"><div className="tracking-page-input"><PackageCheck size={19} aria-hidden="true" /><input id="public-tracking-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ví dụ: SF24082601" autoComplete="off" required /></div><button className="button button-primary" type="submit" disabled={isBusy}>{isBusy ? <><span className="loading-spinner" aria-hidden="true" /> Đang tra cứu</> : <>Tra cứu vận đơn <ArrowRight size={16} /></>}</button></div><div className="tracking-samples"><span>Mã thử:</span>{["SF24082601", "SF24082602", "SF24082603"].map((sample) => <button type="button" key={sample} onClick={() => { setCode(sample); searchShipment(sample) }}>{sample}</button>)}<button type="button" className="sample-error" onClick={() => { setCode("SF503000"); searchShipment("SF503000") }}>Mô phỏng lỗi dịch vụ</button></div></form></div></section>

  <section className="tracking-page-results" aria-live="polite" aria-busy={isBusy}><div className="container">{status === "idle" && <div className="tracking-empty"><span className="tracking-empty-icon"><Search size={22} /></span><h2>Nhập mã để bắt đầu tra cứu</h2><p>Hành trình đơn hàng sẽ được cập nhật ngay tại đây.</p></div>}{status === "loading" && <div className="tracking-loading"><span className="loading-spinner loading-spinner--large" /><div><strong>Đang tìm thông tin vận đơn</strong><p>Vui lòng đợi trong giây lát.</p></div></div>}{status === "not-found" && <div className="tracking-state-card"><span className="tracking-state-icon tracking-state-icon--muted"><CircleHelp size={23} /></span><div><h2>Chưa tìm thấy vận đơn</h2><p>Kiểm tra lại mã bạn vừa nhập. Mã vận đơn mẫu có thể dùng để xem trước giao diện.</p></div></div>}{status === "unavailable" && <div className="tracking-state-card"><span className="tracking-state-icon tracking-state-icon--warning"><AlertTriangle size={23} /></span><div><h2>Dịch vụ tra cứu đang tạm gián đoạn</h2><p>Vui lòng thử lại sau ít phút. Mã thử SF503000 dùng để xem trạng thái lỗi dịch vụ.</p><button className="tracking-retry" type="button" onClick={() => searchShipment("SF503000")}>Thử lại <ArrowRight size={15} /></button></div></div>}{status === "found" && shipment && <TrackingResult shipment={shipment} />}</div></section>
  <section className="tracking-privacy"><div className="container"><ShieldCheck size={18} /><p><strong>Quyền riêng tư luôn được ưu tiên.</strong> Kết quả tra cứu chỉ hiển thị trạng thái, thời gian và khu vực xử lý; không công khai tên, số điện thoại, địa chỉ chi tiết hay thông tin thanh toán.</p></div></section><PublicFooter /></main>
}

function TrackingResult({ shipment }: { shipment: PublicShipmentPreview }) {
  return <div className="shipment-result"><div className="shipment-result-header"><div><span className="shipment-result-label">MÃ VẬN ĐƠN</span><h2>{shipment.code}</h2></div><span className={`shipment-status shipment-status--${shipment.statusTone}`}><span />{shipment.status}</span></div><div className="shipment-result-meta"><span><Clock3 size={16} /> Cập nhật lần cuối: <strong>{shipment.lastUpdated}</strong></span></div><div className="shipment-result-body"><div className="shipment-timeline"><h3>Hành trình vận chuyển</h3><ol>{shipment.events.map((event, index) => <li className={`timeline-event${index === 0 ? " timeline-event--current" : ""}`} key={`${event.title}-${event.time}`}><span className="timeline-marker">{index === 0 ? <PackageCheck size={15} /> : <Check size={13} />}</span><div className="timeline-copy"><div className="timeline-title-row"><strong>{event.title}</strong><time>{event.time}</time></div><p>{event.description}</p></div></li>)}</ol></div><aside className={`delivery-result${shipment.statusTone === "green" ? " delivery-result--complete" : ""}`}><span className="delivery-result-icon"><PackageCheck size={20} /></span><span className="delivery-result-label">KẾT QUẢ GIAO HÀNG</span><h3>{shipment.statusTone === "green" ? "Đã giao thành công" : "Đang trên hành trình"}</h3><p>{shipment.deliveryResult}</p><span className="delivery-result-foot"><ShieldCheck size={15} /> Thông tin giao nhận được bảo mật</span></aside></div></div>
}
