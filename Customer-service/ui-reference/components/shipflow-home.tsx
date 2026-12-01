"use client"

import { useState, type FormEvent } from "react"
import { ArrowDown, ArrowRight, ArrowUpRight, Box, Check, ChevronRight, Clock3, MapPin, Menu, PackageCheck, Search, ShieldCheck, Sparkles, Truck, X } from "lucide-react"

const previewShipments: Record<string, { status: string; destination: string; eta: string; detail: string }> = {
  "SF24082601": { status: "Đang giao hàng", destination: "Quận 1, TP. Hồ Chí Minh", eta: "Dự kiến giao hôm nay, 14:00 – 16:00", detail: "Đơn hàng đã đến bưu cục trung tâm và đang được giao đến bạn." },
  "SF24082602": { status: "Đang vận chuyển", destination: "Đà Nẵng → Hà Nội", eta: "Dự kiến giao ngày 28/08", detail: "Kiện hàng đang trên đường đến trung tâm phân loại Hà Nội." },
}

const services = [
  { icon: MapPin, number: "01", title: "Lấy hàng tận nơi", body: "Chủ động thời gian, shipper đến lấy hàng tận nhà hoặc văn phòng của bạn.", link: "Tìm hiểu dịch vụ" },
  { icon: PackageCheck, number: "02", title: "Gửi tại bưu cục", body: "Mạng lưới bưu cục thuận tiện, gửi hàng nhanh chóng trên mọi hành trình.", link: "Tìm bưu cục gần bạn" },
  { icon: Search, number: "03", title: "Theo dõi trực tuyến", body: "Cập nhật trạng thái đơn hàng theo thời gian thực, an tâm trong từng chặng.", link: "Tra cứu vận đơn" },
]

const benefits = [
  { icon: Clock3, title: "Nhanh chóng", body: "Giao hàng đúng hẹn, tối ưu hành trình đến mọi tỉnh thành." },
  { icon: ShieldCheck, title: "An toàn", body: "Mỗi kiện hàng được bảo vệ và chăm sóc cẩn thận." },
  { icon: Sparkles, title: "Minh bạch", body: "Cập nhật hành trình rõ ràng ở từng chặng giao nhận." },
  { icon: Box, title: "Dễ dàng sử dụng", body: "Tạo và quản lý đơn hàng dễ dàng trên một nền tảng." },
]

const steps = ["Tạo tài khoản", "Tạo đơn gửi hàng", "Bàn giao kiện hàng", "Theo dõi hành trình"]

function BrandMark() {
  return <a className="brand" href="#trang-chu" aria-label="ShipFlow – Trang chủ"><span className="brand-symbol"><span /><span /><span /></span><span>ship<span className="brand-flow">flow</span></span></a>
}

function TrackingForm({ compact = false }: { compact?: boolean }) {
  const [code, setCode] = useState("")
  const [result, setResult] = useState<null | (typeof previewShipments)[string]>(null)
  const [notFound, setNotFound] = useState(false)
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = code.trim().toUpperCase()
    if (!normalized) return
    const found = previewShipments[normalized]
    setResult(found ?? null)
    setNotFound(!found)
  }
  return <div className={compact ? "tracking-card tracking-card--hero" : "tracking-card tracking-card--section"}>
    <form className="tracking-form" onSubmit={handleSubmit}>
      <label className="tracking-label" htmlFor={compact ? "hero-tracking" : "tracking-code"}>Tra cứu vận đơn</label>
      <div className="tracking-controls">
        <div className="tracking-input-wrap"><PackageCheck size={19} aria-hidden="true" /><input id={compact ? "hero-tracking" : "tracking-code"} value={code} onChange={(event) => { setCode(event.target.value); setResult(null); setNotFound(false) }} placeholder="Nhập mã vận đơn của bạn" aria-describedby="tracking-hint" /></div>
        <button className="button button-primary tracking-submit" type="submit"><span>Tra cứu</span><ArrowRight size={17} aria-hidden="true" /></button>
      </div>
      <p className="tracking-hint" id="tracking-hint">Thử mã vận đơn mẫu <button type="button" className="sample-code" onClick={() => setCode("SF24082601")}>SF24082601</button></p>
    </form>
    {(result || notFound) && <div className={`tracking-result${notFound ? " tracking-result--error" : ""}`} aria-live="polite">
      {result ? <><span className="result-check"><Check size={16} /></span><div><strong>{result.status}</strong><p>{result.destination} · {result.eta}</p><small>{result.detail}</small></div></> : <><span className="result-check result-check--error"><Search size={16} /></span><div><strong>Chưa tìm thấy vận đơn</strong><p>Vui lòng kiểm tra lại mã vận đơn và thử lại.</p></div></>}
    </div>}
  </div>
}

export default function ShipFlowHome() {
  const [menuOpen, setMenuOpen] = useState(false)
  return <main id="trang-chu">
    <div className="announcement"><span className="announcement-dot" /> Giao hàng đáng tin cậy, kết nối mọi miền Việt Nam <a href="#dich-vu">Khám phá dịch vụ <ArrowRight size={13} /></a></div>
    <header className="site-header"><div className="container header-inner"><BrandMark /><nav className={`main-nav${menuOpen ? " main-nav--open" : ""}`} aria-label="Điều hướng chính"><a className="nav-link nav-link--active" href="#trang-chu" onClick={() => setMenuOpen(false)}>Trang chủ</a><a className="nav-link" href="#dich-vu" onClick={() => setMenuOpen(false)}>Dịch vụ</a><a className="nav-link" href="/tra-cuu" onClick={() => setMenuOpen(false)}>Tra cứu vận đơn</a><div className="mobile-actions"><a className="button button-ghost" href="/login">Đăng nhập</a><a className="button button-primary" href="/register">Đăng ký <ArrowUpRight size={15} /></a></div></nav><div className="header-actions"><a className="login-link" href="/login">Đăng nhập</a><a className="button button-primary header-cta" href="/register">Tạo tài khoản <ArrowUpRight size={15} /></a></div><button className="menu-toggle" aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button></div></header>

    <section className="hero" aria-labelledby="hero-title"><div className="hero-image" /><div className="hero-shade" /><div className="container hero-inner"><div className="hero-copy"><div className="eyebrow eyebrow-light"><span className="eyebrow-line" /> GIAO HÀNG TOÀN QUỐC · TẬN TÂM TỪNG KIỆN HÀNG</div><h1 id="hero-title">Gửi trọn niềm tin.<br /><span>Giao nhanh mỗi ngày.</span></h1><p className="hero-description">Từ cửa nhà bạn đến mọi miền đất nước, ShipFlow đồng hành để mỗi đơn hàng luôn đến nơi an toàn và đúng hẹn.</p><div className="hero-actions"><a className="button button-primary button-large" href="/register">Gửi hàng ngay <ArrowRight size={18} /></a><a className="button button-glass button-large" href="#tra-cuu"><Search size={17} /> Tra cứu vận đơn</a></div><div className="hero-proof"><div className="proof-avatars" aria-hidden="true"><span>H</span><span>M</span><span>T</span></div><p><strong>Được tin chọn mỗi ngày</strong><br /><span>Đồng hành cùng hàng nghìn khách hàng</span></p><div className="proof-divider" /><div className="proof-rating"><strong>4.9<span>/5</span></strong><span className="stars">★★★★★</span></div></div></div><div className="hero-float"><span className="float-icon"><Truck size={19} /></span><div><strong>Luôn đúng hẹn</strong><span>Giao tận tay, trọn an tâm</span></div><span className="float-status" /></div></div></section>

    <section className="tracking-section" id="tra-cuu"><div className="container tracking-layout"><div className="tracking-intro"><span className="eyebrow"><span className="eyebrow-line" /> HÀNH TRÌNH CỦA BẠN</span><h2>Một mã vận đơn,<br />mọi thông tin <span>trong tầm tay.</span></h2><p>Tra cứu trạng thái đơn hàng nhanh chóng, dù bạn đang ở bất cứ đâu.</p></div><TrackingForm /></div></section>

    <section className="services-section section-pad" id="dich-vu"><div className="container"><div className="section-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> DỊCH VỤ CỦA SHIPFLOW</span><h2>Gửi hàng theo cách<br /> <span>bạn muốn.</span></h2></div><p>Từ lúc nhận hàng đến khi giao tận tay, chúng tôi luôn sẵn sàng hỗ trợ bạn.</p></div><div className="service-grid">{services.map((service) => <article className="service-item" key={service.number}><div className="service-top"><span className="service-icon"><service.icon size={23} strokeWidth={1.7} /></span><span className="service-number">{service.number}</span></div><h3>{service.title}</h3><p>{service.body}</p><a href={service.number === "03" ? "#tra-cuu" : service.number === "02" ? "/dashboard/shipments/create" : "/register"}>{service.link}<ArrowRight size={15} /></a></article>)}</div></div></section>

    <section className="benefits-section section-pad"><div className="container benefits-layout"><div className="benefits-lead"><span className="eyebrow eyebrow-light"><span className="eyebrow-line" /> LÝ DO CHỌN SHIPFLOW</span><h2>Giao hàng tốt<br />bắt đầu từ <span>điều nhỏ.</span></h2><p>Mỗi trải nghiệm được chăm chút để bạn luôn cảm thấy an tâm khi gửi đi những điều quan trọng.</p><a className="text-link-light" href="/register">Trải nghiệm ShipFlow <ArrowRight size={16} /></a></div><div className="benefits-grid">{benefits.map((benefit, index) => <article className="benefit-item" key={benefit.title}><span className="benefit-index">0{index + 1}</span><span className="benefit-icon"><benefit.icon size={21} strokeWidth={1.7} /></span><h3>{benefit.title}</h3><p>{benefit.body}</p></article>)}</div></div></section>

    <section className="steps-section section-pad"><div className="container"><div className="section-heading steps-heading"><div><span className="eyebrow"><span className="eyebrow-line" /> BẮT ĐẦU THẬT DỄ DÀNG</span><h2>Gửi hàng chỉ với <span>4 bước.</span></h2></div><p>Đơn giản từ lần gửi đầu tiên.<br />Bạn đã sẵn sàng chưa?</p></div><div className="steps-list">{steps.map((step, index) => <article className="step-item" key={step}><span className={`step-icon${index === 0 ? " step-icon--active" : ""}`}>{index === 0 ? <Sparkles size={21} /> : index === 1 ? <Box size={21} /> : index === 2 ? <PackageCheck size={21} /> : <MapPin size={21} />}</span><span className="step-number">BƯỚC 0{index + 1}</span><h3>{step}</h3>{index < steps.length - 1 && <ChevronRight className="step-arrow" size={19} />}</article>)}</div></div></section>

    <section className="cta-section"><div className="container cta-inner"><div><span className="eyebrow eyebrow-light"><span className="eyebrow-line" /> SẴN SÀNG GỬI ĐI?</span><h2>Mỗi hành trình tốt đẹp<br />đều bắt đầu từ <span>một lần gửi.</span></h2><p>Tạo tài khoản miễn phí và trải nghiệm cách gửi hàng nhẹ nhàng hơn.</p></div><a className="button button-white button-large" href="/register">Bắt đầu cùng ShipFlow <ArrowRight size={18} /></a></div></section>

    <footer className="site-footer"><div className="container"><div className="footer-main"><div className="footer-brand"><BrandMark /><p>Kết nối mọi miền, giao trọn an tâm.<br />Đồng hành cùng bạn trên mỗi hành trình.</p><a href="mailto:hello@shipflow.vn">hello@shipflow.vn</a></div><div className="footer-column"><h3>Khám phá</h3><a href="#trang-chu">Trang chủ</a><a href="#dich-vu">Dịch vụ</a><a href="#tra-cuu">Tra cứu vận đơn</a></div><div className="footer-column"><h3>Hỗ trợ</h3><a href="mailto:hello@shipflow.vn?subject=Yeu%20cau%20ho%20tro">Trung tâm trợ giúp</a><a href="mailto:hello@shipflow.vn?subject=Lien%20he%20ShipFlow">Liên hệ với chúng tôi</a><span>Điều khoản dịch vụ</span></div><div className="footer-contact"><span className="contact-label">SHIPFLOW LUÔN SẴN SÀNG</span><a href="tel:19001234">1900 1234 <ArrowUpRight size={16} /></a><p>Hỗ trợ bạn mỗi ngày, 8:00 – 20:00</p></div></div><div className="footer-bottom"><span>© 2025 ShipFlow. Bảo lưu mọi quyền.</span><div><span>Chính sách bảo mật</span><span className="footer-locale"><span className="locale-dot" /> Việt Nam</span></div></div></div></footer>
  </main>
}
