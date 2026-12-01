"use client"

import { useEffect, useRef, useState } from "react"
import { ArrowRight, ArrowUpRight, Menu, X } from "lucide-react"

export function ShipFlowBrand() {
  return <a className="brand" href="/" aria-label="ShipFlow – Trang chủ"><span className="brand-symbol" aria-hidden="true"><span /><span /><span /></span><span>ship<span className="brand-flow">flow</span></span></a>
}

export function PublicHeader({ active }: { active?: "home" | "tracking" }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuToggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false)
        menuToggleRef.current?.focus()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [menuOpen])

  return <>
    <div className="announcement"><span className="announcement-dot" /> Giao hàng đáng tin cậy, kết nối mọi miền Việt Nam <a href="/tra-cuu">Tra cứu ngay <ArrowRight size={13} /></a></div>
    <header className="site-header"><div className="container header-inner"><ShipFlowBrand /><nav id="public-navigation" className={`main-nav${menuOpen ? " main-nav--open" : ""}`} aria-label="Điều hướng chính" onClick={(event) => { if (event.target instanceof Element && event.target.closest("a")) setMenuOpen(false) }}><a className={`nav-link${active === "home" ? " nav-link--active" : ""}`} href="/">Trang chủ</a><a className="nav-link" href="/#dich-vu">Dịch vụ</a><a className={`nav-link${active === "tracking" ? " nav-link--active" : ""}`} href="/tra-cuu">Tra cứu vận đơn</a><div className="mobile-actions"><a className="button button-ghost" href="/login">Đăng nhập</a><a className="button button-primary" href="/register">Đăng ký <ArrowUpRight size={15} /></a></div></nav><div className="header-actions"><a className="login-link" href="/login">Đăng nhập</a><a className="button button-primary header-cta" href="/register">Tạo tài khoản <ArrowUpRight size={15} /></a></div><button ref={menuToggleRef} className="menu-toggle" type="button" aria-label={menuOpen ? "Đóng menu" : "Mở menu"} aria-expanded={menuOpen} aria-controls="public-navigation" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button></div></header>
  </>
}

export function PublicFooter() {
  return <footer className="site-footer"><div className="container"><div className="footer-main"><div className="footer-brand"><ShipFlowBrand /><p>Kết nối mọi miền, giao trọn an tâm.<br />Đồng hành cùng bạn trên mỗi hành trình.</p><a href="mailto:hello@shipflow.vn">hello@shipflow.vn</a></div><div className="footer-column"><h3>Khám phá</h3><a href="/">Trang chủ</a><a href="/#dich-vu">Dịch vụ</a><a href="/tra-cuu">Tra cứu vận đơn</a></div><div className="footer-column"><h3>Hỗ trợ</h3><a href="mailto:hello@shipflow.vn?subject=Yeu%20cau%20ho%20tro">Trung tâm trợ giúp</a><a href="mailto:hello@shipflow.vn?subject=Lien%20he%20ShipFlow">Liên hệ với chúng tôi</a><span>Điều khoản dịch vụ</span></div><div className="footer-contact"><span className="contact-label">SHIPFLOW LUÔN SẴN SÀNG</span><a href="tel:19001234">1900 1234 <ArrowUpRight size={16} /></a><p>Hỗ trợ bạn mỗi ngày, 8:00 – 20:00</p></div></div><div className="footer-bottom"><span>© 2025 ShipFlow. Bảo lưu mọi quyền.</span><div><span>Chính sách bảo mật</span><span className="footer-locale"><span className="locale-dot" /> Việt Nam</span></div></div></div></footer>
}
