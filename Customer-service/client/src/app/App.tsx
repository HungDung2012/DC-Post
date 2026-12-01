import { lazy, Suspense, useEffect } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios from "axios";
import { AuthProvider, useAuth } from "@/features/auth/AuthProvider";
import { CustomerLayout } from "@/layouts/CustomerLayout";
import { AsyncState } from "@/components/shared/AsyncState";
import { refreshSession } from "@/lib/http";

const HomePage = lazy(() =>
  import("@/features/home/HomePage").then((m) => ({ default: m.HomePage })),
);
const LoginPage = lazy(() =>
  import("@/features/auth/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const RegisterPage = lazy(() =>
  import("@/features/auth/RegisterPage").then((m) => ({
    default: m.RegisterPage,
  })),
);
const TrackingPage = lazy(() =>
  import("@/features/tracking/TrackingPage").then((m) => ({
    default: m.TrackingPage,
  })),
);
const ProfilePage = lazy(() =>
  import("@/features/profile/ProfilePage").then((m) => ({
    default: m.ProfilePage,
  })),
);
const ChangePasswordPage = lazy(() =>
  import("@/features/profile/ChangePasswordPage").then((m) => ({
    default: m.ChangePasswordPage,
  })),
);
const CreateShipmentPage = lazy(() =>
  import("@/features/shipments/pages/CreateShipmentPage").then((m) => ({
    default: m.CreateShipmentPage,
  })),
);
const ShipmentsPage = lazy(() =>
  import("@/features/shipments/pages/ShipmentsPage").then((m) => ({
    default: m.ShipmentsPage,
  })),
);
const ShipmentDetailPage = lazy(() =>
  import("@/features/shipments/pages/ShipmentDetailPage").then((m) => ({
    default: m.ShipmentDetailPage,
  })),
);
const DashboardPage = lazy(() =>
  import("@/features/dashboard/DashboardPage").then((m) => ({
    default: m.DashboardPage,
  })),
);
const PaymentsPage = lazy(() =>
  import("@/features/payments/PaymentsPage").then((m) => ({
    default: m.PaymentsPage,
  })),
);
const PaymentResultPage = lazy(() =>
  import("@/features/payments/PaymentResultPage").then((m) => ({
    default: m.PaymentResultPage,
  })),
);
const RefundsPage = lazy(() =>
  import("@/features/refunds/RefundsPage").then((m) => ({
    default: m.RefundsPage,
  })),
);
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        count < 1 &&
        axios.isAxiosError(error) &&
        (!error.response || error.response.status >= 500),
    },
    mutations: { retry: false },
  },
});

function RequireCustomer() {
  const { status, account, version } = useAuth();
  const location = useLocation();
  if (status === "loading") return <AsyncState loading />;
  if (status === "error")
    return (
      <main className="not-found">
        <h1>Chưa khôi phục được phiên đăng nhập</h1>
        <p>Vui lòng kiểm tra kết nối hoặc thử lại sau.</p>
        <button
          className="button button-primary"
          onClick={() => void refreshSession().catch(() => {})}
        >
          Thử lại
        </button>
        <Link to="/login">Đăng nhập</Link>
      </main>
    );
  if (status !== "authenticated")
    return (
      <Navigate
        to={`/login?returnTo=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  return <Outlet key={`${account?.id}:${version}`} />;
}
function TrackingAlias() {
  const location = useLocation();
  const code = new URLSearchParams(location.search).get("ma")?.trim();
  return (
    <Navigate
      to={code ? `/tracking/${encodeURIComponent(code)}` : "/tracking"}
      replace
    />
  );
}
function NavigationEffects() {
  const location = useLocation();
  useEffect(() => {
    const titles: Record<string, string> = {
      "/": "Gửi hàng an tâm",
      "/login": "Đăng nhập",
      "/register": "Đăng ký",
      "/dashboard": "Tổng quan",
      "/dashboard/shipments/create": "Tạo vận đơn",
      "/dashboard/shipments": "Quản lý vận đơn",
      "/dashboard/payments": "Lịch sử thanh toán",
      "/dashboard/payments/result": "Kết quả thanh toán",
      "/dashboard/refunds": "Lịch sử hoàn tiền",
      "/dashboard/profile": "Thông tin cá nhân",
      "/dashboard/change-password": "Đổi mật khẩu",
    };
    document.title = `${titles[location.pathname] || (location.pathname.startsWith("/tracking") ? "Tra cứu vận đơn" : "Thông tin vận đơn")} · ShipFlow`;
    const timer = window.setTimeout(() => {
      if (location.hash) {
        const target = document.getElementById(
          decodeURIComponent(location.hash.slice(1)),
        );
        if (target) {
          target.scrollIntoView();
          return;
        }
      }
      window.scrollTo(0, 0);
    }, 100);
    return () => window.clearTimeout(timer);
  }, [location.pathname, location.hash]);
  return null;
}
function NotFound() {
  return (
    <main className="not-found">
      <h1>Không tìm thấy trang</h1>
      <p>Đường dẫn này không tồn tại.</p>
      <Link className="button button-primary" to="/">
        Về trang chủ
      </Link>
    </main>
  );
}
export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <NavigationEffects />
          <Suspense fallback={<AsyncState loading />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/tracking" element={<TrackingPage />} />
              <Route
                path="/tracking/:trackingCode"
                element={<TrackingPage />}
              />
              <Route path="/tra-cuu" element={<TrackingAlias />} />
              <Route element={<RequireCustomer />}>
                <Route
                  path="/dashboard/payments/result"
                  element={<PaymentResultPage />}
                />
                <Route
                  path="/dashboard/payment-result"
                  element={<Navigate to="/dashboard/payments/result" replace />}
                />
                <Route path="/dashboard" element={<CustomerLayout />}>
                  <Route index element={<DashboardPage />} />
                  <Route
                    path="shipments/create"
                    element={<CreateShipmentPage />}
                  />
                  <Route path="shipments" element={<ShipmentsPage />} />
                  <Route
                    path="shipments/:id"
                    element={<ShipmentDetailPage />}
                  />
                  <Route path="payments" element={<PaymentsPage />} />
                  <Route path="refunds" element={<RefundsPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route
                    path="change-password"
                    element={<ChangePasswordPage />}
                  />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
