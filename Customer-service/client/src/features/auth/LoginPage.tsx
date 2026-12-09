import { applyFieldErrors } from "./form-errors";
import { useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { Link, Navigate, useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PublicHeader, PublicFooter } from "@/components/public-site-chrome";
import { AuthVisual } from "./AuthVisual";
import { useAuth } from "./AuthProvider";
import { emailSchema } from "./schema";
import { errorMessage, safeReturnTo } from "@/lib/format";
const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Vui lòng nhập mật khẩu.").max(72),
});
export function LoginPage() {
  const { login, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });
  if (status === "authenticated")
    return (
      <Navigate
        to={safeReturnTo(new URLSearchParams(location.search).get("returnTo"))}
        replace
      />
    );
  return (
    <main className="public-page">
      <PublicHeader />
      <section className="auth-layout">
        <AuthVisual />
        <div className="auth-form-side">
          <div className="auth-form-card">
            <Link className="auth-back-link" to="/">
              ← Về trang chủ
            </Link>
            <span className="auth-overline">CHÀO MỪNG TRỞ LẠI</span>
            <h1>Đăng nhập</h1>
            <p className="auth-intro">Tiếp tục hành trình cùng ShipFlow.</p>
            {(location.state as { registered?: boolean } | null)
              ?.registered && (
              <p role="status">Đăng ký thành công. Vui lòng đăng nhập.</p>
            )}
            <form
              className="auth-form"
              noValidate
              onSubmit={handleSubmit(async (values) => {
                setError("");
                try {
                  await login(values.email, values.password);
                  const from = (
                    location.state as {
                      from?: string | { pathname?: string; search?: string };
                    } | null
                  )?.from;
                  const next =
                    typeof from === "string"
                      ? from
                      : from?.pathname
                        ? from.pathname + (from.search ?? "")
                        : new URLSearchParams(location.search).get("returnTo");
                  navigate(safeReturnTo(next ?? null), { replace: true });
                } catch (e) {
                  applyFieldErrors(e, setFieldError, ["email", "password"]);
                  setError(errorMessage(e));
                }
              })}
            >
              <div className="auth-field">
                <label htmlFor="login-email">Email</label>
                <div className="auth-input-wrap">
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    {...register("email")}
                    aria-invalid={!!errors.email}
                  />
                </div>
                {errors.email && <p role="alert">{errors.email.message}</p>}
              </div>
              <div className="auth-field">
                <label htmlFor="login-password">Mật khẩu</label>
                <div className="auth-input-wrap">
                  <LockKeyhole size={17} aria-hidden="true" />
                  <input
                    id="login-password"
                    type={passwordVisible ? "text" : "password"}
                    autoComplete="current-password"
                    {...register("password")}
                    aria-invalid={!!errors.password}
                  />
                  <button type="button" className="password-toggle" aria-label={passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(value => !value)}>{passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                </div>
                {errors.password && (
                  <p role="alert">{errors.password.message}</p>
                )}
              </div>
              {error && (
                <p className="auth-notice" role="alert">
                  {error}
                </p>
              )}
              <button
                className="button button-primary auth-submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Đang đăng nhập…" : "Đăng nhập →"}
              </button>
            </form>
            <p className="auth-switch">
              Chưa có tài khoản? <Link to="/register">Đăng ký ngay</Link>
            </p>
            {(location.state as { passwordChanged?: boolean } | null)
              ?.passwordChanged && (
              <p role="status">Đã đổi mật khẩu. Vui lòng đăng nhập lại.</p>
            )}
          </div>
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}
