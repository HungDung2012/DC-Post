"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { zodResolver } from "@hookform/resolvers/zod"
import { useFieldArray, useForm } from "react-hook-form"
import { z } from "zod"
import {
  ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronRight, CreditCard, MapPin, Package,
  Menu, Plus, Search, ShieldCheck, Store, Trash2, Truck, Wallet, X,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DashboardSidebar } from "./dashboard-sidebar"
import { postOfficePreview, requestShippingFeePreview, senderProfilePreview } from "./shipment-preview-data"
import styles from "./create-shipment.module.css"

const itemSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên hàng hóa."),
  category: z.string().min(1, "Vui lòng chọn loại hàng hóa."),
  quantity: z.number().int("Số lượng phải là số nguyên.").min(1, "Số lượng tối thiểu là 1."),
  value: z.number().min(0, "Giá trị không được nhỏ hơn 0."),
  note: z.string(),
})
const shipmentSchema = z.object({
  senderName: z.string().trim().min(1, "Vui lòng nhập họ và tên người gửi."),
  senderPhone: z.string().trim().regex(/^(0|\+84)[0-9 .-]{8,14}$/, "Số điện thoại chưa đúng định dạng."),
  senderAddress: z.string().trim().min(8, "Vui lòng nhập địa chỉ chi tiết."),
  pickupMethod: z.enum(["home", "office"]),
  postOfficeId: z.string(),
  recipientName: z.string().trim().min(1, "Vui lòng nhập họ và tên người nhận."),
  recipientPhone: z.string().trim().regex(/^(0|\+84)[0-9 .-]{8,14}$/, "Số điện thoại chưa đúng định dạng."),
  recipientAddress: z.string().trim().min(8, "Vui lòng nhập địa chỉ giao hàng chi tiết."),
  items: z.array(itemSchema).min(1, "Vui lòng thêm ít nhất một hàng hóa."),
  weight: z.number().positive("Khối lượng phải lớn hơn 0."),
  length: z.number().positive("Chiều dài phải lớn hơn 0."),
  width: z.number().positive("Chiều rộng phải lớn hơn 0."),
  height: z.number().positive("Chiều cao phải lớn hơn 0."),
  parcelNote: z.string(),
  payment: z.enum(["vnpay", "cash"]),
}).superRefine((values, context) => {
  if (values.pickupMethod === "office" && !values.postOfficeId) {
    context.addIssue({ code: "custom", path: ["postOfficeId"], message: "Vui lòng chọn bưu cục gửi hàng." })
  }
})
type ShipmentValues = z.infer<typeof shipmentSchema>
type FeeState = "idle" | "loading" | "ready" | "error"
const steps = ["Người gửi", "Người nhận", "Hàng hóa", "Xác nhận"]
const currency = (value: number) => `${value.toLocaleString("vi-VN")} ₫`
const defaultValues: ShipmentValues = {
  senderName: senderProfilePreview.fullName,
  senderPhone: senderProfilePreview.phone,
  senderAddress: senderProfilePreview.address,
  pickupMethod: "home",
  postOfficeId: "",
  recipientName: "",
  recipientPhone: "",
  recipientAddress: "",
  items: [{ name: "", category: "", quantity: 1, value: 0, note: "" }],
  weight: 1,
  length: 25,
  width: 18,
  height: 12,
  parcelNote: "",
  payment: "vnpay",
}

export function CreateShipment() {
  const [step, setStep] = useState(0)
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const mobileTriggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const [officeSearch, setOfficeSearch] = useState("")
  const [feeState, setFeeState] = useState<FeeState>("idle")
  const [fee, setFee] = useState<number | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [createdCode, setCreatedCode] = useState("")
  const [paymentNotice, setPaymentNotice] = useState(false)
  const { register, control, getValues, setValue, trigger, watch, reset, formState: { errors } } = useForm<ShipmentValues>({
    resolver: zodResolver(shipmentSchema), mode: "onTouched", defaultValues,
  })
  const { fields, append, remove } = useFieldArray({ control, name: "items" })
  const values = watch()
  const declaredTotal = (values.items ?? []).reduce((total, item) => total + (Number(item.value) || 0), 0)
  const selectedOffice = postOfficePreview.find((office) => office.id === values.postOfficeId)
  const filteredOffices = useMemo(() => postOfficePreview.filter((office) => `${office.name} ${office.address}`.toLocaleLowerCase("vi").includes(officeSearch.toLocaleLowerCase("vi"))), [officeSearch])

  useEffect(() => {
    if (step !== 3 || createdCode) return
    let active = true
    setFeeState("loading")
    requestShippingFeePreview().then((price) => {
      if (active) { setFee(price); setFeeState("ready") }
    }).catch(() => { if (active) setFeeState("error") })
    return () => { active = false }
  }, [step, createdCode])

  const fieldsByStep: (keyof ShipmentValues)[][] = [
    ["senderName", "senderPhone", "senderAddress", "pickupMethod", "postOfficeId"],
    ["recipientName", "recipientPhone", "recipientAddress"],
    ["items", "weight", "length", "width", "height"],
    ["payment"],
  ]
  async function goNext() {
    const valid = await trigger(fieldsByStep[step], { shouldFocus: true })
    if (valid) setStep((current) => Math.min(current + 1, 3))
  }
  function createShipment() {
    if (!confirmed || feeState !== "ready") return
    setCreatedCode(`SF${new Date().toISOString().slice(2, 10).replaceAll("-", "")}${Math.floor(1000 + Math.random() * 9000)}`)
  }
  function createAnother() {
    reset(defaultValues)
    setStep(0)
    setFee(null)
    setConfirmed(false)
    setCreatedCode("")
    setFeeState("idle")
    setPaymentNotice(false)
  }

  const renderError = (message?: string) => message ? <span className={styles.fieldError} role="alert">{message}</span> : null
  const input = (name: keyof ShipmentValues, label: string, placeholder: string, required = true, type = "text") => {
    const error = errors[name]
    return <label className={styles.field} key={name}><span className={styles.label}>{label}{required && <b aria-hidden="true">*</b>}</span><input type={type} className={styles.input} placeholder={placeholder} aria-invalid={Boolean(error)} aria-describedby={error ? `${name}-error` : undefined} {...register(name)} />{error && <span id={`${name}-error`} className={styles.fieldError} role="alert">{error.message as string}</span>}</label>
  }

  return (
    <div className={styles.dashboardRoot}>
      <DashboardSidebar collapsed={collapsed} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} onToggleCollapse={() => setCollapsed((value) => !value)} drawerRef={drawerRef} activePage="create" />
      <div className={styles.mainColumn}>
        <header className={styles.topbar}>
          <div className={styles.topbarLeft}><Button ref={mobileTriggerRef} className={styles.mobileMenuButton} variant="outline" size="icon" aria-label={mobileOpen ? "Đóng menu" : "Mở menu"} aria-expanded={mobileOpen} aria-controls="customer-navigation" onClick={() => setMobileOpen((value) => !value)}>{mobileOpen ? <X data-icon="inline-start" /> : <Menu data-icon="inline-start" />}</Button><Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink render={<Link href="/dashboard" />}>Tổng quan</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>Tạo vận đơn</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb></div>
          <div className={styles.topbarActions}><span className={styles.accountLabel}>Tài khoản khách hàng</span><DropdownMenu><DropdownMenuTrigger render={<Button variant="ghost" className={styles.profileTrigger} aria-label="Mở menu tài khoản"><Avatar className={styles.profileAvatar}><AvatarFallback>MA</AvatarFallback></Avatar><span className={styles.profileName}>Minh Anh</span></Button>} /><DropdownMenuContent align="end"><div className={styles.profileSummary}><strong>Nguyễn Minh Anh</strong><span>minhanh@example.vn</span></div><DropdownMenuSeparator /><DropdownMenuItem render={<Link href="/dashboard/profile" />}>Thông tin cá nhân</DropdownMenuItem><DropdownMenuItem render={<Link href="/dashboard/change-password" />}>Đổi mật khẩu</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem render={<Link href="/" />}>Về trang chủ</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>
        </header>
        <main className={styles.page}>
          <div className={styles.pageHeading}><div><p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p><h1>{createdCode ? "Tạo vận đơn thành công" : "Tạo vận đơn mới"}</h1><p>{createdCode ? "Thông tin vận đơn đã được ghi nhận trong bản xem trước." : "Khai báo thông tin để gửi một kiện hàng đến người nhận."}</p></div><Link href="/dashboard" className={styles.cancelLink}><X aria-hidden="true" />Thoát</Link></div>
          {createdCode ? (
            <Card className={styles.successCard}><CardContent className={styles.successContent}><span className={styles.successIcon}><CheckCircle2 aria-hidden="true" /></span><p className={styles.eyebrow}>ĐÃ GHI NHẬN VẬN ĐƠN</p><h2>Tạo vận đơn thành công</h2><p>Mã vận đơn của bạn</p><strong className={styles.trackingCode}>{createdCode}</strong><div className={styles.successNotice}><ShieldCheck aria-hidden="true" /><span>Thông tin đã xác nhận và không thể chỉnh sửa sau khi tạo vận đơn.</span></div><div className={styles.successActions}><Button nativeButton={false} role="link" render={<Link href={`/dashboard/shipments/${encodeURIComponent(createdCode)}`} />}>Xem chi tiết vận đơn<ArrowRight data-icon="inline-end" /></Button>{values.payment === "vnpay" && <Button variant="outline" onClick={() => setPaymentNotice(true)}>Tiếp tục thanh toán<CreditCard data-icon="inline-start" /></Button>}<Button variant="ghost" onClick={createAnother}>Tạo vận đơn khác</Button></div><p className={styles.previewNote} role={paymentNotice ? "status" : undefined}>{paymentNotice ? "Thanh toán VNPay chưa được kết nối trong bản xem trước." : "Bản xem trước: thao tác thanh toán chưa kết nối VNPay."}</p></CardContent></Card>
          ) : <>
            <nav className={styles.stepper} aria-label="Các bước tạo vận đơn">{steps.map((label, index) => <div className={`${styles.stepItem} ${index < step ? styles.stepComplete : ""} ${index === step ? styles.stepCurrent : ""}`} key={label} aria-current={index === step ? "step" : undefined}><span className={styles.stepCircle}>{index < step ? <Check aria-hidden="true" /> : `0${index + 1}`}</span><span className={styles.stepLabel}>{label}</span>{index < steps.length - 1 && <span className={styles.stepLine} aria-hidden="true" />}</div>)}</nav>
            <div className={styles.contentGrid}>
              <Card className={styles.formCard}><CardHeader className={styles.formHeader}><div><p className={styles.stepKicker}>BƯỚC 0{step + 1} / 04</p><CardTitle>{["Thông tin người gửi", "Thông tin người nhận", "Thông tin hàng hóa", "Xác nhận và thanh toán"][step]}</CardTitle><p>{["Thông tin sẽ được dùng để nhận hàng và liên hệ với bạn.", "Nhập chính xác địa chỉ để việc giao hàng thuận tiện.", "Mỗi vận đơn gồm một kiện hàng với một hoặc nhiều mặt hàng.", "Kiểm tra lại thông tin trước khi xác nhận tạo vận đơn."][step]}</p></div></CardHeader><CardContent className={styles.formBody}>
                {step === 0 && <section className={styles.formSection} aria-label="Thông tin người gửi"><div className={styles.formGrid}>{input("senderName", "Họ và tên người gửi", "Nguyễn Văn An")}{input("senderPhone", "Số điện thoại", "090 123 4567", true, "tel")}<div className={styles.fullWidth}>{input("senderAddress", "Địa chỉ lấy hàng", "Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành")}</div></div><div className={styles.prefillNote}><CheckCircle2 aria-hidden="true" />Đã điền từ hồ sơ khách hàng. Bạn có thể cập nhật trước khi tiếp tục.</div><fieldset className={styles.choiceGroup}><legend className={styles.sectionTitle}>Phương thức gửi hàng <b aria-hidden="true">*</b></legend><div className={styles.choiceGrid}><label className={`${styles.choiceCard} ${values.pickupMethod === "home" ? styles.choiceSelected : ""}`}><input type="radio" value="home" {...register("pickupMethod")} /><span className={styles.choiceIcon}><Truck aria-hidden="true" /></span><span><strong>Lấy hàng tận nơi</strong><small>Nhân viên đến nhận kiện hàng tại địa chỉ của bạn.</small></span>{values.pickupMethod === "home" && <CheckCircle2 className={styles.choiceCheck} aria-hidden="true" />}</label><label className={`${styles.choiceCard} ${values.pickupMethod === "office" ? styles.choiceSelected : ""}`}><input type="radio" value="office" {...register("pickupMethod")} /><span className={styles.choiceIcon}><Store aria-hidden="true" /></span><span><strong>Gửi hàng tại bưu cục</strong><small>Bạn mang kiện hàng đến bưu cục thuận tiện.</small></span>{values.pickupMethod === "office" && <CheckCircle2 className={styles.choiceCheck} aria-hidden="true" />}</label></div></fieldset>{values.pickupMethod === "office" && <div className={styles.officePicker}><label className={styles.label} htmlFor="office-search">Chọn bưu cục <b aria-hidden="true">*</b></label><div className={styles.searchBox}><Search aria-hidden="true" /><input id="office-search" value={officeSearch} onChange={(event) => setOfficeSearch(event.target.value)} placeholder="Tìm theo tên hoặc địa chỉ bưu cục" /></div><div className={styles.officeList} role="radiogroup" aria-label="Danh sách bưu cục">{filteredOffices.map((office) => <button type="button" role="radio" aria-checked={values.postOfficeId === office.id} key={office.id} className={`${styles.officeOption} ${values.postOfficeId === office.id ? styles.officeSelected : ""}`} onClick={() => setValue("postOfficeId", office.id, { shouldValidate: true })}><MapPin aria-hidden="true" /><span><strong>{office.name}</strong><small>{office.address}</small></span>{values.postOfficeId === office.id && <CheckCircle2 aria-hidden="true" />}</button>)}{filteredOffices.length === 0 && <p className={styles.noResults}>Không tìm thấy bưu cục phù hợp.</p>}</div>{renderError(errors.postOfficeId?.message)}</div>}</section>}
                {step === 1 && <section className={styles.formSection} aria-label="Thông tin người nhận"><div className={styles.formGrid}>{input("recipientName", "Họ và tên người nhận", "Nguyễn Thị Bình")}<div className={styles.fullWidth}>{input("recipientPhone", "Số điện thoại người nhận", "091 234 5678", true, "tel")}</div><div className={styles.fullWidth}>{input("recipientAddress", "Địa chỉ giao hàng", "Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành")}</div></div><div className={styles.hintBox}><MapPin aria-hidden="true" /><span>Vui lòng ghi rõ số nhà, tên đường và phường/xã để nhân viên giao hàng tìm đúng địa chỉ.</span></div></section>}
                {step === 2 && <section className={styles.formSection} aria-label="Khai báo hàng hóa"><div className={styles.tableWrap}><table className={styles.itemTable}><thead><tr><th>Tên hàng hóa <b>*</b></th><th>Loại hàng hóa <b>*</b></th><th>Số lượng</th><th>Tổng giá trị dòng hàng</th><th>Ghi chú</th><th><span className="sr-only">Thao tác</span></th></tr></thead><tbody>{fields.map((field, index) => <tr key={field.id}><td><input aria-label={`Tên hàng hóa ${index + 1}`} placeholder="Ví dụ: Áo sơ mi" aria-invalid={Boolean(errors.items?.[index]?.name)} {...register(`items.${index}.name`)} />{errors.items?.[index]?.name && <small className={styles.fieldError}>{errors.items[index]?.name?.message}</small>}</td><td><select aria-label={`Loại hàng hóa ${index + 1}`} aria-invalid={Boolean(errors.items?.[index]?.category)} {...register(`items.${index}.category`)}><option value="">Chọn loại</option><option value="clothing">Quần áo</option><option value="documents">Tài liệu</option><option value="household">Đồ gia dụng</option><option value="other">Khác</option></select>{errors.items?.[index]?.category && <small className={styles.fieldError}>{errors.items[index]?.category?.message}</small>}</td><td><input type="number" min="1" aria-label={`Số lượng ${index + 1}`} {...register(`items.${index}.quantity`, { valueAsNumber: true })} /></td><td><input type="number" min="0" step="1000" aria-label={`Tổng giá trị dòng hàng ${index + 1}`} placeholder="0" {...register(`items.${index}.value`, { valueAsNumber: true })} /></td><td><input aria-label={`Ghi chú hàng hóa ${index + 1}`} placeholder="Không bắt buộc" {...register(`items.${index}.note`)} /></td><td><button className={styles.removeItem} type="button" aria-label={`Xóa hàng hóa ${index + 1}`} disabled={fields.length === 1} onClick={() => remove(index)}><Trash2 aria-hidden="true" /></button></td></tr>)}</tbody></table></div><Button type="button" variant="outline" size="sm" onClick={() => append({ name: "", category: "", quantity: 1, value: 0, note: "" })}><Plus data-icon="inline-start" />Thêm hàng hóa</Button><div className={styles.declaredValue}><span><Package aria-hidden="true" />Tổng giá trị hàng hóa khai báo</span><strong>{currency(declaredTotal)}</strong><small>Giá trị khai báo phục vụ thông tin vận chuyển.</small></div>{errors.items?.message && renderError(errors.items.message)}<div className={styles.sectionDivider} /><div className={styles.parcelHeading}><div><h3>Thông tin kiện hàng</h3><p>Một vận đơn tương ứng với duy nhất một kiện hàng.</p></div><span className={styles.singleParcel}><Package aria-hidden="true" />01 kiện hàng</span></div><div className={styles.parcelGrid}><label className={styles.field}><span className={styles.label}>Khối lượng (kg) <b>*</b></span><input type="number" min="0.1" step="0.1" className={styles.input} aria-invalid={Boolean(errors.weight)} {...register("weight", { valueAsNumber: true })} />{renderError(errors.weight?.message)}</label><label className={styles.field}><span className={styles.label}>Chiều dài (cm) <b>*</b></span><input type="number" min="1" className={styles.input} aria-invalid={Boolean(errors.length)} {...register("length", { valueAsNumber: true })} />{renderError(errors.length?.message)}</label><label className={styles.field}><span className={styles.label}>Chiều rộng (cm) <b>*</b></span><input type="number" min="1" className={styles.input} aria-invalid={Boolean(errors.width)} {...register("width", { valueAsNumber: true })} />{renderError(errors.width?.message)}</label><label className={styles.field}><span className={styles.label}>Chiều cao (cm) <b>*</b></span><input type="number" min="1" className={styles.input} aria-invalid={Boolean(errors.height)} {...register("height", { valueAsNumber: true })} />{renderError(errors.height?.message)}</label></div><figure className={styles.dimensionFigure}><svg viewBox="0 0 220 120" role="img" aria-labelledby="dimension-title dimension-desc"><title id="dimension-title">Minh họa kích thước kiện hàng</title><desc id="dimension-desc">Hình hộp minh họa chiều dài, chiều rộng và chiều cao.</desc><path d="M53 43 110 16l57 27-57 28z" fill="#eff6ff" stroke="#7da9f5" strokeWidth="2"/><path d="M53 43v43l57 29V71z" fill="#dbeafe" stroke="#7da9f5" strokeWidth="2"/><path d="M167 43v43l-57 29V71z" fill="#bfdbfe" stroke="#7da9f5" strokeWidth="2"/><path d="M43 91 99 119M112 14l59 28M179 42v43" fill="none" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 3"/><text x="57" y="110" fill="#1d4ed8" fontSize="10">Dài</text><text x="156" y="103" fill="#1d4ed8" fontSize="10">Rộng</text><text x="184" y="67" fill="#1d4ed8" fontSize="10">Cao</text></svg><figcaption>Đo ba chiều ngoài cùng của kiện hàng để cung cấp kích thước chính xác.</figcaption></figure><label className={styles.field}><span className={styles.label}>Ghi chú vận chuyển</span><textarea className={styles.textarea} placeholder="Lưu ý khi vận chuyển hoặc giao hàng (không bắt buộc)" rows={3} {...register("parcelNote")} /></label></section>}
                {step === 3 && <section className={styles.formSection} aria-label="Xác nhận và thanh toán"><div className={styles.reviewSections}><ReviewSection title="Người gửi" onEdit={() => setStep(0)}><p><strong>{values.senderName}</strong> · {values.senderPhone}</p><p>{values.senderAddress}</p><p className={styles.reviewMeta}>{values.pickupMethod === "home" ? "Lấy hàng tận nơi" : `Gửi tại bưu cục · ${selectedOffice?.name ?? "Chưa chọn bưu cục"}`}</p></ReviewSection><ReviewSection title="Người nhận" onEdit={() => setStep(1)}><p><strong>{values.recipientName}</strong> · {values.recipientPhone}</p><p>{values.recipientAddress}</p></ReviewSection><ReviewSection title="Hàng hóa và kiện hàng" onEdit={() => setStep(2)}><div className={styles.reviewItems}>{values.items.map((item, index) => <div key={`${item.name}-${index}`}><span>{item.name || "Hàng hóa"} × {item.quantity}</span><span>{currency(Number(item.value) || 0)}</span></div>)}</div><p>{values.weight} kg · {values.length} × {values.width} × {values.height} cm</p>{values.parcelNote && <p>Ghi chú: {values.parcelNote}</p>}<p className={styles.reviewMeta}>Tổng giá trị khai báo: {currency(declaredTotal)}</p></ReviewSection></div><div className={styles.feePanel}><span><Truck aria-hidden="true" />Phí vận chuyển</span>{feeState === "loading" ? <span className={styles.feeLoading} role="status">Đang nhận báo giá…</span> : feeState === "error" ? <div className={styles.feeError}><span>Chưa nhận được phí vận chuyển.</span><Button type="button" variant="outline" size="sm" onClick={() => { setFeeState("loading"); requestShippingFeePreview().then((price) => { setFee(price); setFeeState("ready") }).catch(() => setFeeState("error")) }}>Thử lại</Button></div> : <strong>{currency(fee ?? 0)}</strong>}</div><p className={styles.apiNote}>Phí được cung cấp bởi dịch vụ báo giá bên ngoài (dữ liệu xem trước).</p><fieldset className={styles.choiceGroup}><legend className={styles.sectionTitle}>Phương thức thanh toán <b aria-hidden="true">*</b></legend><div className={styles.choiceGrid}><label className={`${styles.paymentCard} ${values.payment === "vnpay" ? styles.choiceSelected : ""}`}><input type="radio" value="vnpay" {...register("payment")} /><span className={`${styles.choiceIcon} ${styles.vnpayIcon}`}><CreditCard aria-hidden="true" /></span><span><strong>Thanh toán qua VNPay</strong><small>Thanh toán trực tuyến an toàn.</small></span>{values.payment === "vnpay" && <CheckCircle2 className={styles.choiceCheck} aria-hidden="true" />}</label><label className={`${styles.paymentCard} ${values.payment === "cash" ? styles.choiceSelected : ""}`}><input type="radio" value="cash" {...register("payment")} /><span className={`${styles.choiceIcon} ${styles.cashIcon}`}><Wallet aria-hidden="true" /></span><span><strong>Thanh toán tiền mặt</strong><small>Thanh toán phí vận chuyển bằng tiền mặt.</small></span>{values.payment === "cash" && <CheckCircle2 className={styles.choiceCheck} aria-hidden="true" />}</label></div></fieldset><label className={styles.confirmCheck}><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Tôi xác nhận thông tin vận đơn là chính xác và hiểu rằng không thể chỉnh sửa sau khi tạo.</span></label></section>}
                <div className={styles.formFooter}>{step > 0 ? <Button type="button" variant="outline" onClick={() => setStep((current) => current - 1)}><ArrowLeft data-icon="inline-start" />Quay lại</Button> : <span className={styles.requiredHint}><b>*</b> Thông tin bắt buộc</span>}{step < 3 ? <Button type="button" onClick={goNext}>Tiếp tục<ChevronRight data-icon="inline-end" /></Button> : <Button type="button" disabled={!confirmed || feeState !== "ready"} onClick={createShipment}><CheckCircle2 data-icon="inline-start" />Xác nhận tạo vận đơn</Button>}</div>
              </CardContent></Card>
              <aside className={styles.summaryAside} aria-label="Tóm tắt vận đơn"><Card className={styles.summaryCard}><CardHeader><CardTitle>Tóm tắt vận đơn</CardTitle><p>Thông tin được cập nhật theo nội dung bạn nhập.</p></CardHeader><CardContent><div className={styles.summaryRoute}><span className={styles.summaryPin}><MapPin aria-hidden="true" /></span><div><small>NGƯỜI GỬI</small><strong>{values.senderName || "Chưa nhập thông tin"}</strong><span>{values.senderAddress || "Địa chỉ lấy hàng"}</span></div></div><span className={styles.routeConnector} aria-hidden="true" /><div className={styles.summaryRoute}><span className={`${styles.summaryPin} ${styles.recipientPin}`}><MapPin aria-hidden="true" /></span><div><small>NGƯỜI NHẬN</small><strong>{values.recipientName || "Chưa nhập thông tin"}</strong><span>{values.recipientAddress || "Địa chỉ giao hàng"}</span></div></div><div className={styles.summaryDivider} /><div className={styles.summaryRow}><span>Hình thức nhận hàng</span><strong>{values.pickupMethod === "home" ? "Lấy tận nơi" : "Gửi tại bưu cục"}</strong></div>{values.pickupMethod === "office" && selectedOffice && <div className={styles.summaryRow}><span>Bưu cục</span><strong>{selectedOffice.name}</strong></div>}<div className={styles.summaryRow}><span>Số mặt hàng</span><strong>{values.items.length} mặt hàng</strong></div><div className={styles.summaryRow}><span>Giá trị khai báo</span><strong>{currency(declaredTotal)}</strong></div><div className={styles.summaryRow}><span>Kiện hàng</span><strong>{values.weight || 0} kg</strong></div><div className={styles.summaryDivider} /><div className={styles.summaryTotal}><span>Phí vận chuyển</span><strong>{feeState === "ready" && fee !== null ? currency(fee) : feeState === "error" ? "Chưa có báo giá" : feeState === "idle" ? "Chưa báo giá" : "Đang báo giá…"}</strong></div></CardContent></Card><div className={styles.supportNote}><ShieldCheck aria-hidden="true" /><span><strong>An tâm gửi hàng cùng ShipFlow</strong><small>Thông tin của bạn được bảo vệ trong quá trình tạo vận đơn.</small></span></div></aside>
            </div>
          </>}
        </main>
      </div>
    </div>
  )
}

function ReviewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return <section className={styles.reviewSection}><div className={styles.reviewHeading}><h3>{title}</h3><button type="button" onClick={onEdit}>Chỉnh sửa</button></div>{children}</section>
}
