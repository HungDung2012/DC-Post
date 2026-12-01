import { useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, Menu } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/AuthProvider";
import { http } from "@/lib/http";
import { errorMessage } from "@/lib/format";
import { DashboardSidebar } from "./DashboardSidebar";
import styles from "./customer-dashboard.module.css";

const titles: Record<string, string> = {
  dashboard: "Tổng quan",
  create: "Tạo vận đơn",
  shipments: "Quản lý vận đơn",
  payments: "Lịch sử thanh toán",
  refunds: "Lịch sử hoàn tiền",
  profile: "Thông tin cá nhân",
  "change-password": "Đổi mật khẩu",
};
export function CustomerLayout() {
  const { account, logout } = useAuth();
  const navigate = useNavigate();
  const path = useLocation().pathname;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const drawer = useRef<HTMLElement>(null);
  const active = path.endsWith("/create")
    ? "create"
    : ((path.split("/")[2] || "dashboard") as keyof typeof titles);
  const profile = useQuery({
    queryKey: ["profile", account?.id],
    queryFn: async ({ signal }) =>
      (
        await http.get<{ fullName: string }>("/api/v1/customer/profile", {
          signal,
        })
      ).data,
  });
  const name = profile.data?.fullName || account?.fullName || "";
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={styles.dashboardRoot}>
      <DashboardSidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        drawerRef={drawer}
        activePage={active as "dashboard"}
      />
      <div className={styles.mainColumn} inert={mobileOpen ? true : undefined}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <button
              className={styles.mobileMenuButton}
              onClick={() => setMobileOpen(true)}
              aria-label="Mở menu"
              aria-expanded={mobileOpen}
              aria-controls="customer-navigation"
            >
              <Menu />
            </button>
            <nav aria-label="Đường dẫn">
              <Link to="/">Trang chủ</Link>
              <span className="crumb-separator">/</span>
              <Link to="/dashboard">Tổng quan</Link>
              {active !== "dashboard" && (
                <>
                  <span className="crumb-separator">/</span>
                  <span>{titles[active]}</span>
                </>
              )}
            </nav>
          </div>
          <div className={styles.topbarActions}>
            <span className={styles.accountLabel}>Tài khoản khách hàng</span>
            <Link to="/dashboard/profile" className="account-link">
              <span className="account-avatar">{initials}</span>
              <span className={styles.profileName}>{name}</span>
            </Link>
            <button
              className="icon-button"
              disabled={busy}
              onClick={() => void signOut()}
              aria-label="Đăng xuất"
              title="Đăng xuất"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>
        {error && (
          <p className="inline-error" role="alert">
            Chưa xác nhận đăng xuất phía máy chủ. {error}
          </p>
        )}
        <div key={path} className="customer-content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
