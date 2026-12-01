"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import {
  ArrowLeft, ArrowRight, Check, CircleAlert, CircleCheck, Eye, EyeOff,
  KeyRound, LoaderCircle, LockKeyhole, Menu, ShieldCheck, X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./change-password-page.module.css"

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
  newPassword: z.string().min(1, "Vui lòng nhập mật khẩu mới."),
  confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
}).refine((values) => values.newPassword === values.confirmPassword, {
  message: "Mật khẩu xác nhận chưa khớp với mật khẩu mới.",
  path: ["confirmPassword"],
})
type PasswordValues = z.infer<typeof passwordSchema>
type FormStatus = "idle" | "loading" | "current-password" | "invalid-password" | "success" | "unavailable"

const emptyValues: PasswordValues = { currentPassword: "", newPassword: "", confirmPassword: "" }

function passwordStrength(password: string) {
  if (!password) return 0
  return [password.length >= 8, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d/.test(password), /[^a-zA-Z0-9]/.test(password)].filter(Boolean).length
}

function PasswordField({ id, label, value, error, autoComplete, name, inputRef, onChange, onBlur }: {
  id: keyof PasswordValues
  label: string
  value: string
  error?: string
  autoComplete: string
  name: string
  inputRef: React.RefCallback<HTMLInputElement>
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  onBlur: React.FocusEventHandler<HTMLInputElement>
}) {
  const [visible, setVisible] = useState(false)
  const errorId = `${id}-error`
  return (
    <div className={styles.field} data-invalid={error ? "true" : undefined}>
      <label htmlFor={id}>{label} <i aria-hidden="true">*</i></label>
      <div className={styles.inputWrap}>
        <LockKeyhole aria-hidden="true" />
        <input id={id} name={name} ref={inputRef} type={visible ? "text" : "password"} autoComplete={autoComplete} value={value} onChange={onChange} onBlur={onBlur} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined} />
        <button className={styles.visibilityButton} type="button" onClick={() => setVisible((current) => !current)} aria-label={visible ? `Ẩn ${label.toLocaleLowerCase("vi")}` : `Hiện ${label.toLocaleLowerCase("vi")}`} aria-pressed={visible}>
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {error && <p className={styles.fieldError} id={errorId} role="alert">{error}</p>}
    </div>
  )
}

export function ChangePasswordPage() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [status, setStatus] = useState<FormStatus>("idle")
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const { register, handleSubmit, watch, reset, formState: { errors, isDirty } } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: emptyValues,
    mode: "onBlur",
  })
  const currentPasswordField = register("currentPassword")
  const newPasswordField = register("newPassword")
  const confirmPasswordField = register("confirmPassword")
  const currentPassword = watch("currentPassword")
  const newPassword = watch("newPassword")
  const confirmPassword = watch("confirmPassword")
  const strength = passwordStrength(newPassword || "")
  const confirmationMatches = Boolean(confirmPassword) && newPassword === confirmPassword
  const submitting = status === "loading"

  useEffect(() => {
    if (!mobileOpen) return
    drawerRef.current?.querySelector<HTMLElement>("a[href], button:not(:disabled)")?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
        mobileTriggerRef.current?.focus()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [mobileOpen])

  const onSubmit = async (_values: PasswordValues) => {
    setStatus("loading")
    try {
      // No password is sent, persisted, or changed in this isolated preview; connect the real backend before enabling this action.
      await new Promise((resolve) => window.setTimeout(resolve, 650))
      setStatus("unavailable")
    } catch {
      setStatus("unavailable")
    } finally {
      reset(emptyValues)
    }
  }

  const cancel = () => {
    reset(emptyValues)
    setStatus("idle")
  }

  const strengthLabel = ["Chưa nhập", "Cần cải thiện", "Trung bình", "Khá tốt", "Mạnh"][strength]

  return (
    <div className={styles.root}>
      <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={drawerRef} activePage="change-password" />
      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <Button ref={mobileTriggerRef} className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>
              {mobileOpen ? <X /> : <Menu />}
            </Button>
            <Breadcrumb><BreadcrumbList className={styles.breadcrumbList}><BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard/profile" />}>Thông tin cá nhân</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Đổi mật khẩu</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
          </div>
          <div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.smallAvatar}><AvatarFallback>MA</AvatarFallback></Avatar><strong>Minh Anh</strong></div>
        </header>

        <main className={styles.content}>
          <section className={styles.heading} aria-labelledby="password-title">
            <div><p className={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</p><h1 id="password-title">Đổi mật khẩu</h1><p className={styles.description}>Cập nhật mật khẩu định kỳ để giúp bảo vệ tài khoản và thông tin vận đơn của bạn.</p></div>
            <span className={styles.secureMark}><ShieldCheck aria-hidden="true" />Bảo mật tài khoản</span>
          </section>

          {status === "unavailable" && <Alert variant="destructive" className={styles.statusAlert} role="alert"><CircleAlert aria-hidden="true" /><AlertTitle>Chưa thể đổi mật khẩu</AlertTitle><AlertDescription>Dịch vụ đổi mật khẩu chưa được kết nối. Mật khẩu của bạn chưa được thay đổi. Vui lòng thử lại khi hệ thống sẵn sàng.</AlertDescription></Alert>}
          {status === "current-password" && <Alert variant="destructive" className={styles.statusAlert} role="alert"><CircleAlert aria-hidden="true" /><AlertTitle>Mật khẩu hiện tại không chính xác</AlertTitle><AlertDescription>Hãy kiểm tra lại mật khẩu hiện tại và thử lại.</AlertDescription></Alert>}
          {status === "invalid-password" && <Alert variant="destructive" className={styles.statusAlert} role="alert"><CircleAlert aria-hidden="true" /><AlertTitle>Mật khẩu mới chưa hợp lệ</AlertTitle><AlertDescription>Mật khẩu mới không đáp ứng chính sách bảo mật của tài khoản. Vui lòng kiểm tra hướng dẫn hoặc thông báo từ hệ thống.</AlertDescription></Alert>}
          {status === "success" && <Alert className={styles.successAlert} role="status"><CircleCheck aria-hidden="true" /><AlertTitle>Đổi mật khẩu thành công</AlertTitle><AlertDescription>Mật khẩu tài khoản của bạn đã được cập nhật. Hãy sử dụng mật khẩu mới trong lần đăng nhập tiếp theo.</AlertDescription></Alert>}

          <div className={styles.layoutGrid}>
            <Card className={styles.panel}>
              <CardHeader className={styles.panelHeader}><div className={styles.cardHeading}><span className={styles.headingIcon}><KeyRound aria-hidden="true" /></span><div><CardTitle>Thiết lập mật khẩu mới</CardTitle><p>Nhập mật khẩu hiện tại để xác nhận thay đổi.</p></div></div><span className={styles.requiredNote}><i aria-hidden="true">*</i> Trường bắt buộc</span></CardHeader>
              <CardContent className={styles.panelContent}>
                <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
                  <div className={styles.fields}>
                    <PasswordField id="currentPassword" label="Mật khẩu hiện tại" autoComplete="current-password" value={currentPassword || ""} error={errors.currentPassword?.message} name={currentPasswordField.name} inputRef={currentPasswordField.ref} onChange={currentPasswordField.onChange} onBlur={currentPasswordField.onBlur} />
                    <div className={styles.fieldBlock}>
                      <PasswordField id="newPassword" label="Mật khẩu mới" autoComplete="new-password" value={newPassword || ""} error={errors.newPassword?.message} name={newPasswordField.name} inputRef={newPasswordField.ref} onChange={newPasswordField.onChange} onBlur={newPasswordField.onBlur} />
                      <div className={styles.strength} aria-live="polite">
                        <div className={styles.strengthHeader}><span>Độ mạnh tham khảo</span><strong>{strengthLabel}</strong></div>
                        <div className={styles.strengthTrack} role="progressbar" aria-label="Độ mạnh mật khẩu tham khảo" aria-valuemin={0} aria-valuemax={4} aria-valuenow={strength}><span style={{ width: `${strength * 25}%` }} /></div>
                        <span className={styles.fieldHint}>Đánh giá này chỉ mang tính gợi ý, không thay thế chính sách của hệ thống.</span>
                      </div>
                    </div>
                    <div className={styles.fieldBlock}>
                      <PasswordField id="confirmPassword" label="Xác nhận mật khẩu mới" autoComplete="new-password" value={confirmPassword || ""} error={errors.confirmPassword?.message} name={confirmPasswordField.name} inputRef={confirmPasswordField.ref} onChange={confirmPasswordField.onChange} onBlur={confirmPasswordField.onBlur} />
                      {confirmPassword && !errors.confirmPassword && <p className={confirmationMatches ? styles.matchSuccess : styles.matchError} role="status">{confirmationMatches ? <><Check aria-hidden="true" />Mật khẩu xác nhận khớp.</> : <><CircleAlert aria-hidden="true" />Mật khẩu xác nhận chưa khớp.</>}</p>}
                    </div>
                  </div>
                  <div className={styles.formFooter}>
                    <span className={isDirty ? styles.unsaved : styles.noChanges} role="status">{isDirty ? <><CircleAlert aria-hidden="true" />Thông tin chỉ được giữ tạm trong biểu mẫu.</> : <><ShieldCheck aria-hidden="true" />Không lưu mật khẩu trên thiết bị.</>}</span>
                    <div className={styles.actions}>
                      <Button type="button" variant="outline" disabled={!isDirty || submitting} onClick={cancel}>Hủy <ArrowLeft data-icon="inline-start" /></Button>
                      <Button type="submit" disabled={submitting}>{submitting ? <><LoaderCircle className={styles.spinner} aria-hidden="true" />Đang xử lý…</> : <>Lưu mật khẩu <ArrowRight data-icon="inline-end" /></>}</Button>
                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className={`${styles.panel} ${styles.guidanceCard}`}>
              <CardHeader className={styles.guidanceHeader}><span className={styles.guidanceIcon}><ShieldCheck aria-hidden="true" /></span><div><CardTitle>Gợi ý bảo mật</CardTitle><p>Một vài cách giúp bảo vệ tài khoản tốt hơn.</p></div></CardHeader>
              <CardContent className={styles.guidanceContent}>
                <ul><li><Check aria-hidden="true" /><span>Ưu tiên mật khẩu dài, khó đoán và không trùng với mật khẩu ở dịch vụ khác.</span></li><li><Check aria-hidden="true" /><span>Tránh dùng thông tin cá nhân dễ nhận biết như ngày sinh hoặc số điện thoại.</span></li><li><Check aria-hidden="true" /><span>Không chia sẻ mật khẩu; cân nhắc dùng trình quản lý mật khẩu đáng tin cậy.</span></li><li><Check aria-hidden="true" /><span>Đăng xuất khỏi thiết bị dùng chung sau khi hoàn tất.</span></li></ul>
                <div className={styles.guidanceNote}><CircleAlert aria-hidden="true" /><p>Yêu cầu thực tế về mật khẩu sẽ do hệ thống xác thực của ShipFlow quy định.</p></div>
              </CardContent>
            </Card>
          </div>

          <div className={styles.previewNotice}><CircleAlert aria-hidden="true" /><p><strong>Chế độ xem trước:</strong> Biểu mẫu chưa kết nối hệ thống xác thực, vì vậy không có mật khẩu nào được gửi hoặc thay đổi.</p></div>
          <footer className={styles.footer}><Link href="/dashboard/profile"><ArrowLeft aria-hidden="true" />Quay lại thông tin cá nhân</Link><span>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</span></footer>
        </main>
      </div>
    </div>
  )
}
