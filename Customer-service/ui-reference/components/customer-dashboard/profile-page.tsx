"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import {
  ArrowRight, Check, CircleAlert, CircleCheck, KeyRound, LoaderCircle, LockKeyhole,
  Mail, MapPin, Menu, Phone, RotateCcw, ShieldCheck, UserRound, X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { DashboardSidebar } from "./dashboard-sidebar"
import styles from "./profile-page.module.css"

const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Vui lòng nhập họ và tên (ít nhất 2 ký tự)."),
  email: z.string().trim().email("Vui lòng nhập địa chỉ email hợp lệ."),
  phone: z.string().trim().regex(/^(\+?84|0)(3|5|7|8|9)\d{8}$/, "Vui lòng nhập số điện thoại Việt Nam hợp lệ."),
  address: z.string().trim().min(5, "Vui lòng nhập địa chỉ mặc định (ít nhất 5 ký tự)."),
})
type ProfileValues = z.infer<typeof profileSchema>

const initialProfile: ProfileValues = {
  fullName: "Nguyễn Minh Anh",
  email: "minhanh@example.vn",
  phone: "0912345678",
  address: "28 Nguyễn Huệ, phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
}
const accountCreatedAt = "12 tháng 03, 2024"

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("").toLocaleUpperCase("vi") || "KH"
}

export function ProfilePage() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [savedProfile, setSavedProfile] = useState(initialProfile)
  const [saveError, setSaveError] = useState("")
  const [savedNotice, setSavedNotice] = useState(false)
  const [saving, setSaving] = useState(false)
  const [menuNotice, setMenuNotice] = useState("")
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)

  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: initialProfile,
    mode: "onBlur",
  })
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = form
  const currentName = form.watch("fullName") || savedProfile.fullName
  const initials = useMemo(() => getInitials(currentName), [currentName])

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 350)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const firstLink = drawerRef.current?.querySelector<HTMLElement>("a[href], button:not(:disabled)")
    firstLink?.focus()
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false)
        mobileTriggerRef.current?.focus()
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [mobileOpen])

  const onSubmit = async (values: ProfileValues) => {
    setSaving(true)
    setSaveError("")
    setSavedNotice(false)
    try {
      // Isolated preview only: profile changes are kept in component memory and are not sent to an API.
      await new Promise((resolve) => window.setTimeout(resolve, 700))
      setSavedProfile(values)
      reset(values)
      setSavedNotice(true)
    } catch {
      setSaveError("Chưa thể cập nhật thông tin lúc này. Vui lòng thử lại sau.")
    } finally {
      setSaving(false)
    }
  }

  const cancelChanges = () => {
    reset(savedProfile)
    setSaveError("")
    setSavedNotice(false)
  }

  return (
    <div className={styles.root}>
      <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={drawerRef} activePage="profile" />
      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}>
            <Button ref={mobileTriggerRef} className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>
              {mobileOpen ? <X /> : <Menu />}
            </Button>
            <Breadcrumb>
              <BreadcrumbList className={styles.breadcrumbList}>
                <BreadcrumbItem><BreadcrumbLink render={<Link href="/" />}>Trang chủ</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem><BreadcrumbPage>Thông tin cá nhân</BreadcrumbPage></BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
          </div>
          <div className={styles.account}><span>Tài khoản khách hàng</span><Avatar className={styles.smallAvatar}><AvatarFallback>{getInitials(savedProfile.fullName)}</AvatarFallback></Avatar><strong>{savedProfile.fullName.split(" ").slice(-2).join(" ")}</strong></div>
        </header>

        <main className={styles.content}>
          <section className={styles.heading} aria-labelledby="profile-title">
            <div><p className={styles.eyebrow}>TÀI KHOẢN CỦA BẠN</p><h1 id="profile-title">Thông tin cá nhân</h1><p className={styles.description}>Quản lý thông tin tài khoản và địa chỉ gửi hàng mặc định của bạn.</p></div>
            <span className={styles.secureMark}><ShieldCheck aria-hidden="true" />Thông tin được bảo mật</span>
          </section>

          {menuNotice && <div className={styles.menuNotice} role="status">{menuNotice}<button type="button" aria-label="Đóng thông báo" onClick={() => setMenuNotice("")}><X /></button></div>}

          {loading ? <section className={styles.loadingState} aria-label="Đang tải thông tin cá nhân" role="status"><Skeleton className={styles.summarySkeleton} /><Skeleton className={styles.formSkeleton} /><span className="sr-only">Đang tải thông tin cá nhân…</span></section> : <>
            <Card className={styles.summaryCard}>
              <CardContent className={styles.summaryContent}>
                <Avatar className={styles.largeAvatar}><AvatarFallback>{initials}</AvatarFallback></Avatar>
                <div className={styles.identity}><h2>{savedProfile.fullName}</h2><div className={styles.identityMeta}><span><Mail aria-hidden="true" />{savedProfile.email}</span><span><Phone aria-hidden="true" />{savedProfile.phone}</span></div></div>
                <div className={styles.accountMeta}><span className={styles.customerBadge}><UserRound aria-hidden="true" />Khách hàng</span><span className={styles.createdAt}>Thành viên từ <strong>{accountCreatedAt}</strong></span></div>
              </CardContent>
            </Card>

            <Card className={styles.panel}>
              <CardHeader className={styles.panelHeader}><div><CardTitle>Thông tin cá nhân</CardTitle><p>Cập nhật thông tin liên hệ và địa chỉ mặc định của bạn.</p></div><span className={styles.requiredNote}><i aria-hidden="true">*</i> Trường bắt buộc</span></CardHeader>
              <CardContent className={styles.panelContent}>
                {savedNotice && <Alert className={styles.successAlert}><CircleCheck aria-hidden="true" /><AlertTitle>Cập nhật thành công</AlertTitle><AlertDescription>Thông tin cá nhân của bạn đã được cập nhật.</AlertDescription></Alert>}
                {saveError && <Alert variant="destructive" className={styles.errorAlert}><CircleAlert aria-hidden="true" /><AlertTitle>Không thể cập nhật thông tin</AlertTitle><AlertDescription>{saveError}</AlertDescription></Alert>}
                <form className={styles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
                  <div className={styles.fieldsGrid}>
                    <div className={styles.field} data-invalid={errors.fullName ? "true" : undefined}><label htmlFor="fullName">Họ và tên <i aria-hidden="true">*</i></label><div className={styles.inputWrap}><UserRound aria-hidden="true" /><input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} aria-describedby={errors.fullName ? "fullName-error" : undefined} {...register("fullName")} /></div>{errors.fullName && <p className={styles.fieldError} id="fullName-error" role="alert">{errors.fullName.message}</p>}</div>
                    <div className={styles.field} data-invalid={errors.email ? "true" : undefined}><label htmlFor="email">Email <i aria-hidden="true">*</i></label><div className={styles.inputWrap}><Mail aria-hidden="true" /><input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} {...register("email")} /></div>{errors.email && <p className={styles.fieldError} id="email-error" role="alert">{errors.email.message}</p>}</div>
                    <div className={styles.field} data-invalid={errors.phone ? "true" : undefined}><label htmlFor="phone">Số điện thoại <i aria-hidden="true">*</i></label><div className={styles.inputWrap}><Phone aria-hidden="true" /><input id="phone" type="tel" autoComplete="tel" inputMode="tel" aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "phone-error" : undefined} {...register("phone")} /></div>{errors.phone && <p className={styles.fieldError} id="phone-error" role="alert">{errors.phone.message}</p>}</div>
                    <div className={`${styles.field} ${styles.fullWidth}`} data-invalid={errors.address ? "true" : undefined}><label htmlFor="address">Địa chỉ mặc định <i aria-hidden="true">*</i></label><div className={styles.inputWrap}><MapPin aria-hidden="true" /><input id="address" autoComplete="street-address" aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "address-error" : undefined} {...register("address")} /></div>{errors.address && <p className={styles.fieldError} id="address-error" role="alert">{errors.address.message}</p>}<span className={styles.fieldHint}>Địa chỉ này sẽ được gợi ý khi bạn tạo vận đơn mới.</span></div>
                  </div>
                  <div className={styles.formFooter}>
                    {isDirty ? <span className={styles.unsaved} role="status"><CircleAlert aria-hidden="true" />Bạn có thay đổi chưa được lưu.</span> : <span className={styles.noChanges} role="status"><Check aria-hidden="true" />Thông tin đã được lưu.</span>}
                    <div className={styles.formActions}><Button type="button" variant="outline" disabled={!isDirty || saving} onClick={cancelChanges}><RotateCcw data-icon="inline-start" />Hủy thay đổi</Button><Button type="submit" disabled={!isDirty || saving}>{saving ? <><LoaderCircle className={styles.spinner} aria-hidden="true" />Đang lưu…</> : <>Lưu thay đổi <ArrowRight data-icon="inline-end" /></>}</Button></div>
                  </div>
                </form>
              </CardContent>
            </Card>

            <section className={styles.secondaryGrid} aria-label="Cài đặt tài khoản">
              <Card className={styles.panel}>
                <CardHeader className={styles.secondaryHeader}><span className={styles.securityIcon}><LockKeyhole aria-hidden="true" /></span><div><CardTitle>Bảo mật tài khoản</CardTitle><p>Bảo vệ tài khoản của bạn bằng mật khẩu an toàn.</p></div></CardHeader>
                <CardContent className={styles.securityContent}><div className={styles.passwordInfo}><span className={styles.passwordDots} aria-label="Mật khẩu được bảo vệ">••••••••••••</span><span>Mật khẩu được mã hóa và bảo mật.</span></div><Link className={styles.textLink} href="/dashboard/change-password">Đổi mật khẩu <ArrowRight aria-hidden="true" /></Link></CardContent>
              </Card>
              <Card className={styles.panel}>
                <CardHeader className={styles.secondaryHeader}><span className={styles.addressIcon}><MapPin aria-hidden="true" /></span><div><CardTitle>Địa chỉ người gửi mặc định</CardTitle><p>Tiết kiệm thời gian khi tạo vận đơn mới.</p></div></CardHeader>
                <CardContent className={styles.senderContent}><p>Địa chỉ mặc định sẽ được điền sẵn vào thông tin người gửi khi bạn tạo vận đơn. Bạn có thể thay đổi địa chỉ này bất cứ lúc nào.</p><span className={styles.senderAddress}><MapPin aria-hidden="true" />{savedProfile.address}</span></CardContent>
              </Card>
            </section>
            <Alert className={styles.privacyAlert}><ShieldCheck aria-hidden="true" /><AlertTitle>Lưu ý về thông tin vận đơn</AlertTitle><AlertDescription>Thay đổi thông tin cá nhân không làm thay đổi thông tin người gửi hoặc người nhận đã lưu trong các vận đơn trước đây.</AlertDescription></Alert>
            <footer className={styles.footer}>ShipFlow · Kết nối mọi miền, giao trọn an tâm.</footer>
          </>}
        </main>
      </div>
    </div>
  )
}
