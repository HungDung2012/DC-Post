import { useState } from "react"
import type { ChangeEvent, FocusEventHandler, RefCallback } from "react"
import { Link, useNavigate } from "react-router-dom"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import axios from "axios"
import { ArrowLeft, ArrowRight, Check, CircleAlert, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { passwordSchema as newPasswordSchema } from "@/features/auth/schema"
import { applyFieldErrors } from "@/features/auth/form-errors"
import { useAuth } from "@/features/auth/AuthProvider"
import { http } from "@/lib/http"
import { errorMessage } from "@/lib/format"
import styles from "./change-password-page.module.css"
const passwordSchema = z.object({currentPassword:z.string().min(1).max(72),newPassword:newPasswordSchema,confirmPassword:z.string()}).refine(v=>v.newPassword===v.confirmPassword,{path:["confirmPassword"],message:"Mật khẩu xác nhận chưa khớp."})
type PasswordValues=z.infer<typeof passwordSchema>
const emptyValues:PasswordValues={currentPassword:"",newPassword:"",confirmPassword:""}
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
  inputRef: RefCallback<HTMLInputElement>
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
  onBlur: FocusEventHandler<HTMLInputElement>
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
 const {clearSession}=useAuth();const navigate=useNavigate();const [error,setError]=useState("")
 const {register,handleSubmit,watch,reset,setError:setFieldError,formState:{errors,isDirty,isSubmitting:submitting}}=useForm<PasswordValues>({resolver:zodResolver(passwordSchema),defaultValues:emptyValues,mode:"onBlur"})
 const currentPasswordField=register("currentPassword"),newPasswordField=register("newPassword"),confirmPasswordField=register("confirmPassword")
 const currentPassword=watch("currentPassword"),newPassword=watch("newPassword"),confirmPassword=watch("confirmPassword")
 const strength=passwordStrength(newPassword||""),confirmationMatches=Boolean(confirmPassword)&&newPassword===confirmPassword
  const strengthLabel = ["Chưa nhập", "Cần cải thiện", "Trung bình", "Khá tốt", "Mạnh"][strength]
 async function onSubmit({confirmPassword:_,...values}:PasswordValues){setError("");try{await http.post("/api/v1/customer/change-password",values);clearSession();navigate("/login",{replace:true,state:{passwordChanged:true}})}catch(e){applyFieldErrors(e,setFieldError,["currentPassword","newPassword"]);if(axios.isAxiosError(e)&&e.response?.data?.code==="CURRENT_PASSWORD_INVALID")setFieldError("currentPassword",{type:"server",message:errorMessage(e)});setError(errorMessage(e))}}
 function cancel(){reset(emptyValues);setError("")}
 return (
        <main className={styles.content}>
          <section className={styles.heading} aria-labelledby="password-title">
            <div><p className={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</p><h1 id="password-title">Đổi mật khẩu</h1><p className={styles.description}>Cập nhật mật khẩu định kỳ để giúp bảo vệ tài khoản và thông tin vận đơn của bạn.</p></div>
            <span className={styles.secureMark}><ShieldCheck aria-hidden="true" />Bảo mật tài khoản</span>
          </section>

          {error && <p className={styles.statusAlert} role="alert">{error}</p>}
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

          <footer className={styles.footer}><Link to="/dashboard/profile"><ArrowLeft aria-hidden="true" />Quay lại thông tin cá nhân</Link><span>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</span></footer>
        </main>
 )
}
