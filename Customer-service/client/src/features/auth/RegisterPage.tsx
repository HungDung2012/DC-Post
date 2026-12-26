import { applyFieldErrors } from "./form-errors";
import { useState } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Link, Navigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { PublicHeader, PublicFooter } from "@/components/public-site-chrome";
import { AuthVisual } from "./AuthVisual";
import {
  emailSchema,
  fullNameSchema,
  phoneSchema,
  passwordSchema,
} from "./schema";
import { http } from "@/lib/http";
import { errorMessage } from "@/lib/format";
const schema = z
  .object({
    fullName: fullNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmation: z.string(),
  })
  .refine((v) => v.password === v.confirmation, {
    path: ["confirmation"],
    message: "Mật khẩu xác nhận chưa khớp.",
  });
export function RegisterPage() {
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const { status } = useAuth();
  const [notice, setNotice] = useState("");
  const [success, setSuccess] = useState(false);
  const {
    register,
    handleSubmit,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
  });
  const fields = [
    { key: "fullName", label: "Họ và tên", type: "text", auto: "name" },
    { key: "email", label: "Email", type: "email", auto: "email" },
    { key: "phone", label: "Số điện thoại", type: "tel", auto: "tel" },
    {
      key: "password",
      label: "Mật khẩu",
      type: "password",
      auto: "new-password",
    },
    {
      key: "confirmation",
      label: "Xác nhận mật khẩu",
      type: "password",
      auto: "new-password",
    },
  ] as const;
  if (status === "authenticated") return <Navigate to="/dashboard" replace />;
  if (success)
    return <Navigate to="/login" state={{ registered: true }} replace />;
  return (
    <main className="public-page">
      <PublicHeader />
      <section className="auth-layout auth-layout--register">
        <AuthVisual registration />
        <div className="auth-form-side">
          <div className="auth-form-card auth-form-card--register">
            <Link className="auth-back-link" to="/">
              ← Về trang chủ
            </Link>
            <span className="auth-overline">BẮT ĐẦU CÙNG SHIPFLOW</span>
            <h1>Tạo tài khoản</h1>
            <p className="auth-intro">Chỉ vài thông tin để bắt đầu gửi hàng.</p>
            {success ? (
              <div role="status">
                <p>
                  Đăng ký thành công. Bạn có thể đăng nhập bằng tài khoản vừa
                  tạo.
                </p>
                <Link className="button button-primary" to="/login">
                  Đăng nhập
                </Link>
              </div>
            ) : (
              <form
                className="auth-form"
                noValidate
                onSubmit={handleSubmit(
                  async ({ confirmation: _, ...values }) => {
                    setNotice("");
                    try {
                      await http.post("/api/v1/auth/register", values);
                      setSuccess(true);
                    } catch (e) {
                      applyFieldErrors(e, setFieldError, [
                        "fullName",
                        "email",
                        "phone",
                        "password",
                      ]);
                      setNotice(errorMessage(e));
                    }
                  },
                )}
              >
                {fields.map((f) => (
                  <div className="auth-field" key={f.key}>
                    <label htmlFor={`register-${f.key}`}>{f.label}</label>
                    <div className="auth-input-wrap">
                      {f.type === "password" && <LockKeyhole size={17} aria-hidden="true" />}
                      <input
                        id={`register-${f.key}`}
                        type={f.type === "password" && visible[f.key] ? "text" : f.type}
                        autoComplete={f.auto}
                        {...register(f.key)}
                        aria-invalid={!!errors[f.key]}
                      />
                      {f.type === "password" && <button type="button" className="password-toggle" aria-label={`${visible[f.key] ? "Ẩn" : "Hiện"} ${f.label.toLocaleLowerCase("vi")}`} aria-pressed={!!visible[f.key]} onClick={() => setVisible(values => ({ ...values, [f.key]: !values[f.key] }))}>{visible[f.key] ? <EyeOff size={17} /> : <Eye size={17} />}</button>}
                    </div>
                    {errors[f.key] && (
                      <p role="alert">{errors[f.key]?.message}</p>
                    )}
                  </div>
                ))}
                {notice && (
                  <p className="auth-notice" role="alert">
                    {notice}
                  </p>
                )}
                <button
                  className="button button-primary auth-submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Đang đăng ký…" : "Tạo tài khoản →"}
                </button>
              </form>
            )}
            <p className="auth-switch">
              Đã có tài khoản? <Link to="/login">Đăng nhập</Link>
            </p>
          </div>
        </div>
      </section>
      <PublicFooter />
    </main>
  );
}
