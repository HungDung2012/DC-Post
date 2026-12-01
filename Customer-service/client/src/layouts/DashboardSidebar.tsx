"use client";

import { Link } from "react-router-dom";
import { useEffect, useRef } from "react";
import {
  ArrowLeftToLine,
  CreditCard,
  Home,
  LayoutDashboard,
  LocateFixed,
  PackageCheck,
  PackagePlus,
  RotateCcw,
  UserRound,
  KeyRound,
  X,
} from "lucide-react";

import { ShipFlowBrand } from "@/components/public-site-chrome";
import styles from "./customer-dashboard.module.css";

type Props = {
  collapsed: boolean;
  mobileOpen: boolean;
  onClose: () => void;
  onToggleCollapse: () => void;
  drawerRef: React.RefObject<HTMLElement | null>;
  activePage?:
    | "dashboard"
    | "create"
    | "shipments"
    | "payments"
    | "refunds"
    | "profile"
    | "change-password";
};

const groups = [
  {
    title: "Quản lý vận đơn",
    items: [
      {
        label: "Tổng quan",
        icon: LayoutDashboard,
        href: "/dashboard",
        page: "dashboard",
      },
      {
        label: "Tạo vận đơn",
        icon: PackagePlus,
        href: "/dashboard/shipments/create",
        page: "create",
      },
      {
        label: "Quản lý vận đơn",
        icon: PackageCheck,
        href: "/dashboard/shipments",
        page: "shipments",
      },
      { label: "Tra cứu vận đơn", icon: LocateFixed, href: "/tra-cuu" },
    ],
  },
  {
    title: "Tài chính",
    items: [
      {
        label: "Lịch sử thanh toán",
        icon: CreditCard,
        href: "/dashboard/payments",
        page: "payments",
      },
      {
        label: "Lịch sử hoàn tiền",
        icon: RotateCcw,
        href: "/dashboard/refunds",
        page: "refunds",
      },
    ],
  },
  {
    title: "Tài khoản",
    items: [
      {
        label: "Thông tin cá nhân",
        icon: UserRound,
        href: "/dashboard/profile",
        page: "profile",
      },
      {
        label: "Đổi mật khẩu",
        icon: KeyRound,
        href: "/dashboard/change-password",
        page: "change-password",
      },
      { label: "Về trang chủ", icon: Home, href: "/" },
    ],
  },
];

export function DashboardSidebar({
  collapsed,
  mobileOpen,
  onClose,
  onToggleCollapse,
  drawerRef,
  activePage = "dashboard",
}: Props) {
  const closeHandlerRef = useRef(onClose);

  useEffect(() => {
    closeHandlerRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!mobileOpen) return;

    const sidebar = document.getElementById("customer-navigation");
    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusable = () =>
      Array.from(
        sidebar?.querySelectorAll<HTMLElement>(
          "a[href], button:not(:disabled)",
        ) ?? [],
      );
    focusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeHandlerRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const items = focusable();
      if (!items.length) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (
        event.shiftKey &&
        (document.activeElement === first ||
          !sidebar?.contains(document.activeElement))
      ) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        (document.activeElement === last ||
          !sidebar?.contains(document.activeElement))
      ) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, [mobileOpen]);

  return (
    <>
      {mobileOpen && (
        <button
          className={styles.drawerBackdrop}
          type="button"
          aria-label="Đóng thanh điều hướng"
          onClick={onClose}
        />
      )}
      <aside
        id="customer-navigation"
        ref={drawerRef}
        className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ""} ${mobileOpen ? styles.sidebarOpen : ""}`}
        aria-label="Điều hướng khách hàng"
        role={mobileOpen ? "dialog" : undefined}
        aria-modal={mobileOpen ? true : undefined}
      >
        <div className={styles.sidebarHeader}>
          <ShipFlowBrand />
          <button
            className={styles.sidebarCollapse}
            type="button"
            onClick={onToggleCollapse}
            aria-label={
              collapsed
                ? "Mở rộng thanh điều hướng"
                : "Thu gọn thanh điều hướng"
            }
            title={collapsed ? "Mở rộng" : "Thu gọn"}
          >
            <ArrowLeftToLine aria-hidden="true" />
          </button>
          <button
            className={styles.sidebarClose}
            type="button"
            onClick={onClose}
            aria-label="Đóng thanh điều hướng"
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <nav className={styles.sidebarNav} aria-label="Menu chính">
          {groups.map((group) => (
            <section className={styles.navGroup} key={group.title}>
              <h2 className={styles.navGroupTitle}>{group.title}</h2>
              <ul className={styles.navList}>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const className = `${styles.navItem} ${"page" in item && item.page === activePage ? styles.navItemActive : ""}`;
                  const icon = (
                    <Icon className={styles.navIcon} aria-hidden="true" />
                  );

                  return (
                    <li key={item.label}>
                      {"href" in item && item.href ? (
                        <Link
                          to={item.href}
                          className={className}
                          aria-current={
                            "page" in item && item.page === activePage
                              ? "page"
                              : undefined
                          }
                          onClick={onClose}
                          title={collapsed ? item.label : undefined}
                        >
                          {icon}
                          <span className={styles.navLabel}>{item.label}</span>
                        </Link>
                      ) : (
                        <button
                          className={className}
                          type="button"
                          disabled
                          title={
                            collapsed
                              ? `${item.label} — Chưa khả dụng`
                              : undefined
                          }
                          aria-label={item.label}
                        >
                          {icon}
                          <span className={styles.navLabel}>{item.label}</span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
        <div className={styles.sidebarFooter}>
          <span className={styles.footerMark} aria-hidden="true">
            SF
          </span>
          <div className={styles.footerCopy}>
            <strong>ShipFlow</strong>
            <span>Cổng khách hàng</span>
          </div>
        </div>
      </aside>
    </>
  );
}
