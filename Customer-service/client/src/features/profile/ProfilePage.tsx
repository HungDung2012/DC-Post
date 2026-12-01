import { applyFieldErrors } from "@/features/auth/form-errors";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  MapPin,
  LockKeyhole,
} from "lucide-react";
import { useAuth } from "@/features/auth/AuthProvider";
import { fullNameSchema, phoneSchema } from "@/features/auth/schema";
import { http } from "@/lib/http";
import { errorMessage, dateTime } from "@/lib/format";
import styles from "./profile-page.module.css";
export interface CustomerProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  address: string | null;
  createdAt: string;
}
const schema = z.object({
  fullName: fullNameSchema,
  phone: phoneSchema,
  address: z.string().trim().max(500, "Địa chỉ tối đa 500 ký tự."),
});
export function ProfilePage() {
  const { account } = useAuth();
  const cache = useQueryClient();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const key = ["profile", account?.id];
  const profile = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      (await http.get<CustomerProfile>("/api/v1/customer/profile", { signal }))
        .data,
    enabled: !!account,
  });
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: "", phone: "", address: "" },
  });
  useEffect(() => {
    if (profile.data)
      reset({ ...profile.data, address: profile.data.address ?? "" });
  }, [profile.data, reset]);
  const saved = profile.data;
  return (
    <main className={styles.content}>
      <section className={styles.heading}>
        <div>
          <p className={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</p>
          <h1>Thông tin cá nhân</h1>
          <p className={styles.description}>
            Quản lý thông tin tài khoản và địa chỉ gửi hàng mặc định của bạn.
          </p>
        </div>
        <span className={styles.secureMark}>
          <ShieldCheck />
          Tài khoản khách hàng
        </span>
      </section>
      {profile.isPending ? (
        <p role="status">Đang tải thông tin cá nhân…</p>
      ) : profile.isError ? (
        <div role="alert">
          <p>{errorMessage(profile.error)}</p>
          <button onClick={() => void profile.refetch()}>Thử lại</button>
        </div>
      ) : (
        saved && (
          <>
            <section className={styles.summaryCard}>
              <div className={styles.summaryContent}>
                <span className={styles.largeAvatar}>
                  <UserRound />
                </span>
                <div className={styles.identity}>
                  <h2>{saved.fullName}</h2>
                  <div className={styles.identityMeta}>
                    <span>
                      <Mail />
                      {saved.email}
                    </span>
                    <span>
                      <Phone />
                      {saved.phone}
                    </span>
                  </div>
                </div>
                <div className={styles.accountMeta}>
                  <span className={styles.customerBadge}>Khách hàng</span>
                  <span className={styles.createdAt}>
                    Thành viên từ {dateTime(saved.createdAt)}
                  </span>
                </div>
              </div>
            </section>
            <section className={styles.panel}>
              <header className={styles.panelHeader}>
                <div>
                  <h2>Thông tin cá nhân</h2>
                  <p>Cập nhật thông tin liên hệ và địa chỉ mặc định của bạn.</p>
                </div>
              </header>
              <div className={styles.panelContent}>
                {notice && (
                  <p className={styles.successAlert} role="status">
                    {notice}
                  </p>
                )}
                {error && (
                  <p className={styles.errorAlert} role="alert">
                    {error}
                  </p>
                )}
                <form
                  className={styles.form}
                  noValidate
                  onSubmit={handleSubmit(async (values) => {
                    setError("");
                    setNotice("");
                    try {
                      const { data } = await http.put<CustomerProfile>(
                        "/api/v1/customer/profile",
                        { ...values, address: values.address || null },
                      );
                      cache.setQueryData(key, data);
                      reset({ ...data, address: data.address ?? "" });
                      setNotice("Thông tin cá nhân đã được cập nhật.");
                    } catch (e) {
                      applyFieldErrors(e, setFieldError, [
                        "fullName",
                        "phone",
                        "address",
                      ]);
                      setError(errorMessage(e));
                    }
                  })}
                >
                  <div className={styles.fieldsGrid}>
                    <div className={styles.field}>
                      <label htmlFor="profile-name">Họ và tên *</label>
                      <div className={styles.inputWrap}>
                        <UserRound />
                        <input
                          id="profile-name"
                          autoComplete="name"
                          {...register("fullName")}
                          aria-invalid={!!errors.fullName}
                        />
                      </div>
                      {errors.fullName && (
                        <p className={styles.fieldError} role="alert">
                          {errors.fullName.message}
                        </p>
                      )}
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="profile-email">Email</label>
                      <div className={styles.inputWrap}>
                        <Mail />
                        <input
                          id="profile-email"
                          value={saved.email}
                          readOnly
                        />
                      </div>
                      <span className={styles.fieldHint}>
                        Email đăng nhập không thể thay đổi.
                      </span>
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="profile-phone">Số điện thoại *</label>
                      <div className={styles.inputWrap}>
                        <Phone />
                        <input
                          id="profile-phone"
                          type="tel"
                          autoComplete="tel"
                          {...register("phone")}
                          aria-invalid={!!errors.phone}
                        />
                      </div>
                      {errors.phone && (
                        <p className={styles.fieldError} role="alert">
                          {errors.phone.message}
                        </p>
                      )}
                    </div>
                    <div className={`${styles.field} ${styles.fullWidth}`}>
                      <label htmlFor="profile-address">
                        Địa chỉ mặc định (không bắt buộc)
                      </label>
                      <div className={styles.inputWrap}>
                        <MapPin />
                        <input
                          id="profile-address"
                          autoComplete="street-address"
                          {...register("address")}
                          aria-invalid={!!errors.address}
                        />
                      </div>
                      {errors.address && (
                        <p className={styles.fieldError} role="alert">
                          {errors.address.message}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className={styles.formFooter}>
                    <span>
                      {isDirty
                        ? "Bạn có thay đổi chưa được lưu."
                        : "Thông tin đã được lưu."}
                    </span>
                    <div className={styles.formActions}>
                      <button
                        className="button button-ghost"
                        type="button"
                        disabled={!isDirty || isSubmitting}
                        onClick={() => {
                          reset({ ...saved, address: saved.address ?? "" });
                          setNotice("");
                          setError("");
                        }}
                      >
                        Hủy thay đổi
                      </button>
                      <button
                        className="button button-primary"
                        disabled={!isDirty || isSubmitting}
                      >
                        {isSubmitting ? "Đang lưu…" : "Lưu thay đổi →"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </section>
            <section className={styles.secondaryGrid}>
              <div className={styles.panel}>
                <header className={styles.secondaryHeader}>
                  <span className={styles.securityIcon}>
                    <LockKeyhole />
                  </span>
                  <div>
                    <h2>Bảo mật tài khoản</h2>
                    <p>Quản lý mật khẩu đăng nhập.</p>
                  </div>
                </header>
                <div className={styles.securityContent}>
                  <Link
                    className={styles.textLink}
                    to="/dashboard/change-password"
                  >
                    Đổi mật khẩu →
                  </Link>
                </div>
              </div>
              <div className={styles.panel}>
                <header className={styles.secondaryHeader}>
                  <span className={styles.addressIcon}>
                    <MapPin />
                  </span>
                  <h2>Địa chỉ người gửi mặc định</h2>
                </header>
                <div className={styles.senderContent}>
                  {saved.address || "Chưa có địa chỉ mặc định."}
                </div>
              </div>
            </section>
            <p className={styles.privacyAlert}>
              Thay đổi hồ sơ không làm thay đổi thông tin trong các vận đơn đã
              tạo.
            </p>
          </>
        )
      )}
    </main>
  );
}
