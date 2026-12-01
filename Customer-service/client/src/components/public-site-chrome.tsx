import { Link } from "react-router-dom";
import { useAuth } from "@/features/auth/AuthProvider";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Menu, X } from "lucide-react";

export function ShipFlowBrand() {
  return (
    <Link className="brand" to="/" aria-label="ShipFlow – Trang chủ">
      <span className="brand-symbol" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span>
        ship<span className="brand-flow">flow</span>
      </span>
    </Link>
  );
}

export function PublicHeader({ active }: { active?: "home" | "tracking" }) {
  const { status } = useAuth();
  const authenticated = status === "authenticated";
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuToggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <>
      <div className="announcement">
        <span className="announcement-dot" /> Giao hàng đáng tin cậy, kết nối
        mọi miền Việt Nam{" "}
        <Link to="/tra-cuu">
          Tra cứu ngay <ArrowRight size={13} />
        </Link>
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <ShipFlowBrand />
          <nav
            id="public-navigation"
            className={`main-nav${menuOpen ? " main-nav--open" : ""}`}
            aria-label="Điều hướng chính"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("a"))
                setMenuOpen(false);
            }}
          >
            <Link
              className={`nav-link${active === "home" ? " nav-link--active" : ""}`}
              to="/"
            >
              Trang chủ
            </Link>
            <Link className="nav-link" to="/#dich-vu">
              Dịch vụ
            </Link>
            <Link
              className={`nav-link${active === "tracking" ? " nav-link--active" : ""}`}
              to="/tra-cuu"
            >
              Tra cứu vận đơn
            </Link>
            <div className="mobile-actions">
              <Link
                className="button button-ghost"
                to={authenticated ? "/dashboard" : "/login"}
              >
                {authenticated ? "Tài khoản của tôi" : "Đăng nhập"}
              </Link>
              <Link className="button button-primary" to="/register">
                Đăng ký <ArrowUpRight size={15} />
              </Link>
            </div>
          </nav>
          <div className="header-actions">
            <Link
              className="login-link"
              to={authenticated ? "/dashboard" : "/login"}
            >
              {authenticated ? "Tài khoản của tôi" : "Đăng nhập"}
            </Link>
            <Link className="button button-primary header-cta" to="/register">
              Tạo tài khoản <ArrowUpRight size={15} />
            </Link>
          </div>
          <button
            ref={menuToggleRef}
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={menuOpen}
            aria-controls="public-navigation"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </header>
    </>
  );
}

export function PublicFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-main">
          <div className="footer-brand">
            <ShipFlowBrand />
            <p>
              Kết nối mọi miền, giao trọn an tâm.
              <br />
              Đồng hành cùng bạn trên mỗi hành trình.
            </p>
          </div>
          <div className="footer-column">
            <h3>Khám phá</h3>
            <Link to="/">Trang chủ</Link>
            <Link to="/#dich-vu">Dịch vụ</Link>
            <Link to="/tra-cuu">Tra cứu vận đơn</Link>
          </div>
          <div className="footer-column">
            <h3>Tài khoản</h3>
            <Link to="/login">Đăng nhập</Link>
            <Link to="/register">Đăng ký</Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 ShipFlow.</span>
          <span className="footer-locale">
            <span className="locale-dot" /> Việt Nam
          </span>
        </div>
      </div>
    </footer>
  );
}
