"use client"

import { useState, type FormEvent } from "react"
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Phone, ShieldCheck, Truck } from "lucide-react"
import { PublicFooter, PublicHeader, ShipFlowBrand } from "@/components/public-site-chrome"

function PasswordField({ id, label, autoComplete }: { id: string; label: string; autoComplete: "current-password" | "new-password" }) {
  const [visible, setVisible] = useState(false)
  return <div className="auth-field"><label htmlFor={id}>{label}</label><div className="auth-input-wrap"><LockKeyhole size={17} aria-hidden="true" /><input id={id} name={id} type={visible ? "text" : "password"} autoComplete={autoComplete} placeholder="Nhập mật khẩu" minLength={8} required /><button className="password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={visible}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
}

function AuthVisual({ registration = false }: { registration?: boolean }) {
  return <aside className="auth-visual"><div className="auth-visual-brand"><ShipFlowBrand /></div><div className="auth-visual-copy"><span className="auth-kicker"><span className="auth-kicker-dot" /> SHIPFLOW · ĐỒNG HÀNH MỌI HÀNH TRÌNH</span><h2>{registration ? <>Mỗi hành trình<br />bắt đầu từ <span>một bước.</span></> : <>Gửi đi an tâm.<br />Nhận về <span>trọn vẹn.</span></>}</h2><p>{registration ? "Tạo tài khoản ShipFlow để bắt đầu gửi hàng thuận tiện và theo dõi mọi hành trình của bạn." : "Đăng nhập để quản lý những hành trình giao hàng của bạn, tất cả trong một nơi."}</p></div><img className="auth-illustration" src="/shipflow-login.png" alt="Minh họa xe giao hàng ShipFlow và các kiện hàng" /><div className="auth-visual-note"><span><ShieldCheck size={17} /></span><div><strong>Thông tin của bạn được tôn trọng</strong><small>Trải nghiệm gửi hàng an tâm, minh bạch.</small></div></div><div className="auth-visual-index">01 <span /> SHIPFLOW VIỆT NAM</div></aside>
}

function FormNotice({ children }: { children: string }) {
  return <p className="auth-notice" role="status">{children}</p>
}

export function LoginPage() {
  const [notice, setNotice] = useState("")
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice("Đây là giao diện xem trước. Tính năng đăng nhập sẽ được kết nối sau.")
  }
  return <main className="public-page"><PublicHeader /><section className="auth-layout"><AuthVisual /><div className="auth-form-side"><div className="auth-form-card"><a className="auth-back-link" href="/"><ArrowLeft size={15} /> Về trang chủ</a><span className="auth-overline">CHÀO MỪNG TRỞ LẠI</span><h1>Đăng nhập</h1><p className="auth-intro">Tiếp tục hành trình cùng ShipFlow.</p><form className="auth-form" onSubmit={handleSubmit}><div className="auth-field"><label htmlFor="login-identity">Email hoặc số điện thoại</label><div className="auth-input-wrap"><Mail size={17} aria-hidden="true" /><input id="login-identity" name="identity" type="text" autoComplete="username" placeholder="ten@email.com hoặc 090..." required /></div></div><PasswordField id="login-password" label="Mật khẩu" autoComplete="current-password" /><div className="auth-form-meta"><label className="remember-label"><input type="checkbox" name="remember" /> <span>Ghi nhớ đăng nhập</span></label><button className="auth-inline-button" type="button" onClick={() => setNotice("Khôi phục mật khẩu chưa được kết nối. Vui lòng liên hệ hello@shipflow.vn để được hỗ trợ.")}>Quên mật khẩu?</button></div><button className="button button-primary auth-submit" type="submit">Đăng nhập <ArrowRight size={17} /></button>{notice && <FormNotice>{notice}</FormNotice>}</form><p className="auth-switch">Chưa có tài khoản? <a href="/register">Đăng ký ngay</a></p><p className="auth-privacy"><ShieldCheck size={15} /> Thông tin đăng nhập chỉ dùng để hiển thị giao diện xem trước.</p></div><div className="auth-mobile-brand"><ShipFlowBrand /><span>© 2025 ShipFlow</span></div></div></section><PublicFooter /></main>
}

export function RegistrationPage() {
  const [notice, setNotice] = useState("")
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const password = form.elements.namedItem("register-password") as HTMLInputElement
    const confirmation = form.elements.namedItem("register-confirm") as HTMLInputElement
    if (password.value !== confirmation.value) {
      confirmation.setCustomValidity("Mật khẩu xác nhận chưa khớp.")
      confirmation.reportValidity()
      confirmation.addEventListener("input", () => confirmation.setCustomValidity(""), { once: true })
      return
    }
    setNotice("Đây là giao diện xem trước. Tính năng tạo tài khoản sẽ được kết nối sau.")
  }
  return <main className="public-page"><PublicHeader /><section className="auth-layout auth-layout--register"><AuthVisual registration /><div className="auth-form-side"><div className="auth-form-card auth-form-card--register"><a className="auth-back-link" href="/"><ArrowLeft size={15} /> Về trang chủ</a><span className="auth-overline">BẮT ĐẦU CÙNG SHIPFLOW</span><h1>Tạo tài khoản</h1><p className="auth-intro">Chỉ vài thông tin để bắt đầu gửi hàng.</p><form className="auth-form" onSubmit={handleSubmit}><div className="auth-field"><label htmlFor="register-name">Họ và tên</label><div className="auth-input-wrap"><input id="register-name" name="name" type="text" autoComplete="name" placeholder="Nguyễn Văn An" required /></div></div><div className="auth-field"><label htmlFor="register-email">Email</label><div className="auth-input-wrap"><Mail size={17} aria-hidden="true" /><input id="register-email" name="email" type="email" autoComplete="email" placeholder="ten@email.com" required /></div></div><div className="auth-field"><label htmlFor="register-phone">Số điện thoại</label><div className="auth-input-wrap"><Phone size={17} aria-hidden="true" /><input id="register-phone" name="phone" type="tel" autoComplete="tel" placeholder="090 123 4567" required /></div></div><PasswordField id="register-password" label="Mật khẩu" autoComplete="new-password" /><PasswordField id="register-confirm" label="Xác nhận mật khẩu" autoComplete="new-password" /><label className="remember-label terms-label"><input type="checkbox" name="terms" required /> <span>Tôi đồng ý với Điều khoản dịch vụ và Chính sách bảo mật.</span></label><button className="button button-primary auth-submit" type="submit">Tạo tài khoản <ArrowRight size={17} /></button>{notice && <FormNotice>{notice}</FormNotice>}</form><p className="auth-switch">Đã có tài khoản? <a href="/login">Đăng nhập</a></p></div><div className="auth-mobile-brand"><ShipFlowBrand /><span>© 2025 ShipFlow</span></div></div></section><PublicFooter /></main>
}
