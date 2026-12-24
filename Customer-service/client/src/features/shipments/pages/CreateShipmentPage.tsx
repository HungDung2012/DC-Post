import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import type { FieldPath } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  MapPin,
  Package,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { LocationPickerMap } from "@/components/shared/LocationPickerMap";
import { parseCoordinates } from "@/components/shared/location-picker";
import { useAuth } from "@/features/auth/AuthProvider";
import { startVnpay } from "@/features/payments/api";
import { getDropOffWarehouses } from "@/features/tracking/api";
import { http } from "@/lib/http";
import { errorMessage, money, safeId } from "@/lib/format";
import { createShipment, quoteShipment } from "../api";
import { declaredTotal, emptyShipment, shipmentSchema } from "../schemas";
import { applyDropOffSender, createShipmentBody, recipientCollectTotal, shipmentContentKey, shippingPayerLabel } from "../workflow";
import { CreatedShipmentReceipt } from "../ShipmentReceipt";
import type { ShipmentForm, ValidShipmentForm } from "../schemas";
import type { CreateShipmentRequest, ShipmentCreated } from "../types";
import styles from "./create-shipment.module.css";
const steps = ["Người gửi", "Người nhận", "Hàng hóa", "Xác nhận"];
const stepFields: FieldPath<ShipmentForm>[][] = [
  ["sender", "pickupMethod", "dropOffWarehouseId"],
  ["recipient"],
  ["items", "parcel", "note"],
  ["shippingPayer", "paymentMethod", "hasCod", "codAmount"],
];
const validFee = (amount: unknown): amount is number | string =>
  (typeof amount === "number" || typeof amount === "string") &&
  /^\d{1,13}$/.test(String(amount));
export function CreateShipmentPage() {
  const { account } = useAuth();
  const client = useQueryClient();
  const [step, setStep] = useState(0);
  const [confirmedFee, setConfirmedFee] = useState<string | null>(null);
  const [created, setCreated] = useState<ShipmentCreated | null>(null);
  const [paymentError, setPaymentError] = useState("");
  const [paying, setPaying] = useState(false);
  const [feeChange, setFeeChange] = useState<{
    input: string;
    amount: number | string;
    previous: number | string;
  } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [reloadNotice, setReloadNotice] = useState(false);
  const intent = useRef<{ key: string; body: CreateShipmentRequest } | null>(
    null,
  );
  const clickLock = useRef(false);
  const prefilled = useRef(false);
  const homePickupLocation = useRef<{
    address: string;
    latitude?: number | null;
    longitude?: number | null;
    addressNote?: string | null;
  } | null>(null);
  const previousPickupMethod = useRef<ShipmentForm["pickupMethod"]>("HOME_PICKUP");
  const form = useForm<ShipmentForm, unknown, ValidShipmentForm>({
    resolver: zodResolver(shipmentSchema),
    defaultValues: emptyShipment,
    mode: "onTouched",
  });
  const {
    register,
    control,
    watch,
    trigger,
    getValues,
    setValue,
    formState: { errors },
  } = form;
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const values = watch();
  const shippingPayer = values.shippingPayer ?? "SENDER";
  const contentKey = shipmentContentKey(values);
  const pickupLabel = values.pickupMethod === "DROP_OFF" ? "Gửi tại bưu cục" : "Lấy hàng tận nơi";
  const parcel = values.parcel;
  const quoteInput = JSON.stringify({
    originAddress: values.sender.address,
    destinationAddress: values.recipient.address,
    parcel,
  });
  const parsed = shipmentSchema.safeParse(values);
  const quoteInputsValid = shipmentSchema.safeParse({
    ...values, paymentMethod: "CASH", hasCod: false,
  }).success;
  const dropOffs = useQuery({
    queryKey: ["drop-off-warehouses"],
    queryFn: ({ signal }) => getDropOffWarehouses(signal),
    enabled: Boolean(account),
    staleTime: 60000,
    retry: false,
  });
  const isDropOff = values.pickupMethod === "DROP_OFF";
  const selectedDropOff = isDropOff
    ? dropOffs.data?.items.find(item => item.warehouseId === values.dropOffWarehouseId)
    : undefined;
  useEffect(() => {
    const selected = values.dropOffWarehouseId;
    if (selected != null && (!isDropOff ||
      (dropOffs.data && !dropOffs.data.items.some(item => item.warehouseId === selected)))) {
      setValue("dropOffWarehouseId", null, { shouldValidate: true });
    }
  }, [isDropOff, values.dropOffWarehouseId, dropOffs.data, setValue]);
  useEffect(() => {
    const prev = previousPickupMethod.current;
    previousPickupMethod.current = values.pickupMethod;
    if (prev !== "DROP_OFF" && isDropOff) {
      const current = getValues("sender");
      homePickupLocation.current = {
        address: current.address,
        latitude: current.latitude ?? null,
        longitude: current.longitude ?? null,
        addressNote: current.addressNote ?? "",
      };
    } else if (prev === "DROP_OFF" && !isDropOff) {
      const saved = homePickupLocation.current;
      if (saved) {
        setValue("sender.address", saved.address, { shouldValidate: false });
        setValue("sender.latitude", saved.latitude ?? null, { shouldValidate: false });
        setValue("sender.longitude", saved.longitude ?? null, { shouldValidate: false });
        setValue("sender.addressNote", saved.addressNote ?? "", { shouldValidate: false });
      }
      return;
    }
    if (!isDropOff) return;
    const synced = applyDropOffSender(getValues("sender"), selectedDropOff ?? null);
    setValue("sender.address", synced.address, { shouldValidate: Boolean(selectedDropOff) });
    setValue("sender.latitude", synced.latitude ?? null, { shouldValidate: false });
    setValue("sender.longitude", synced.longitude ?? null, { shouldValidate: false });
    setValue("sender.addressNote", synced.addressNote ?? "", { shouldValidate: false });
    if (!selectedDropOff) {
      form.clearErrors(["sender.address", "sender.latitude", "sender.longitude", "sender.addressNote"]);
    }
  }, [isDropOff, selectedDropOff, getValues, setValue, form]);
  const profile = useQuery({
    queryKey: ["profile", account?.id],
    queryFn: async ({ signal }) =>
      (
        await http.get<{
          fullName: string;
          phone: string;
          address: string | null;
        }>("/api/v1/customer/profile", { signal })
      ).data,
    enabled: Boolean(account),
  });
  useEffect(() => {
    if (!profile.data || prefilled.current) return;
    prefilled.current = true;
    const source = profile.data;
    (["name", "phone", "address"] as const).forEach((key) => {
      if (
        !form.getFieldState(`sender.${key}`).isDirty &&
        !getValues(`sender.${key}`)
      )
        setValue(
          `sender.${key}`,
          key === "name"
            ? source.fullName
            : key === "phone"
              ? source.phone
              : (source.address ?? ""),
        );
    });
  }, [profile.data, getValues, setValue, form]);
  useEffect(() => {
    setConfirmedFee(null);
  }, [contentKey]);
  useEffect(() => {
    try {
      setReloadNotice(
        sessionStorage.getItem(`shipment-create-pending:${account?.id}`) ===
          "1",
      );
    } catch {}
  }, [account?.id]);
  const quote = useQuery({
    queryKey: ["shipment-quote", account?.id, quoteInput],
    queryFn: ({ signal }) => quoteShipment(getValues(), signal),
    enabled:
      Boolean(account) &&
      step === 3 &&
      quoteInputsValid &&
      !intent.current &&
      !created,
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
  });
  const fee =
    feeChange?.input === quoteInput ? feeChange.amount : quote.data?.amount;
  const confirmed = fee !== undefined && confirmedFee === String(fee);
  const feeReady =
    validFee(fee) &&
    !quote.isFetching &&
    !quote.error &&
    quote.data?.currency === "VND";
  const codAmount = values.hasCod ? (parsed.success ? parsed.data.codAmount : null) : "0";
  const recipientCollect = codAmount !== null && (shippingPayer === "SENDER" || feeReady)
    ? recipientCollectTotal(fee ?? 0, shippingPayer, codAmount)
    : null;
  async function beginPayment(id: number) {
    if (paying || !account || !safeId(id) || !safeId(account.id)) return;
    setPaying(true);
    setPaymentError("");
    try {
      await startVnpay(id, account.id);
    } catch (error) {
      setPaymentError(
        `${errorMessage(error)} Vận đơn đã được tạo. Kiểm tra lịch sử thanh toán trước khi thử lại.`,
      );
    } finally {
      setPaying(false);
    }
  }
  const mutation = useMutation({
    mutationFn: async () => {
      if (!intent.current) throw new Error("Missing shipment intent");
      return createShipment(intent.current.body, intent.current.key);
    },
    retry: false,
    onSuccess: async (data) => {
      setCreated(data);
      setUncertain(false);
      try {
        sessionStorage.removeItem(`shipment-create-pending:${account?.id}`);
      } catch {}
      await Promise.all(
        [
          ["shipments", account?.id],
          ["dashboard", account?.id],
        ].map((queryKey) => client.invalidateQueries({ queryKey })),
      );
      if (data.shippingPayer !== "RECIPIENT" && data.paymentMethod === "VNPAY") await beginPayment(data.shipmentId);
    },
    onError: (error) => {
      if (
        axios.isAxiosError(error) &&
        error.response &&
        error.response.status >= 400 &&
        error.response.status < 500 &&
        error.response.data?.code !== "IDEMPOTENCY_CONFLICT"
      ) {
        if (
          error.response.data?.code === "FEE_CHANGED" &&
          validFee(error.response.data.currentFee)
        ) {
          setFeeChange({
            input: quoteInput,
            amount: error.response.data.currentFee,
            previous: intent.current!.body.confirmedFee,
          });
        }
        intent.current = null;
        setUncertain(false);
        try {
          sessionStorage.removeItem(`shipment-create-pending:${account?.id}`);
        } catch {}
      } else setUncertain(true);
    },
    onSettled: () => {
      clickLock.current = false;
    },
  });
  async function submit() {
    if (clickLock.current || mutation.isPending) return;
    clickLock.current = true;
    if (!intent.current) {
      if (!confirmed || !feeReady || fee === undefined || !(await trigger())) {
        clickLock.current = false;
        return;
      }
      const result = shipmentSchema.parse(getValues());
      intent.current = {
        key: crypto.randomUUID(),
        body: createShipmentBody(result, fee),
      };
      try {
        sessionStorage.setItem(`shipment-create-pending:${account?.id}`, "1");
      } catch {}
    }
    clickLock.current = true;
    mutation.mutate();
  }
  function createAnother() {
    intent.current = null;
    clickLock.current = false;
    setCreated(null);
    setStep(0);
    setConfirmedFee(null);
    setFeeChange(null);
    setPaymentError("");
    setUncertain(false);
    setReloadNotice(false);
    mutation.reset();
    form.reset({
      ...emptyShipment,
      sender: profile.data
        ? {
            name: profile.data.fullName,
            phone: profile.data.phone,
            address: profile.data.address ?? "",
          }
        : { ...emptyShipment.sender },
    });
  }
  async function next() {
    const fieldsToValidate: FieldPath<ShipmentForm>[] =
      step === 0 && isDropOff && !selectedDropOff
        ? ["sender.name", "sender.phone", "pickupMethod", "dropOffWarehouseId"]
        : stepFields[step];
    if (await trigger(fieldsToValidate, { shouldFocus: true }))
      setStep((s) => Math.min(3, s + 1));
  }
  const renderError = (message?: string) =>
    message ? (
      <span className={styles.fieldError} role="alert">
        {message}
      </span>
    ) : null;
  const contactInput = (
    kind: "sender" | "recipient",
    key: "name" | "phone" | "address",
    label: string,
    options?: { readOnly?: boolean; placeholder?: string; required?: boolean },
  ) => {
    const name = `${kind}.${key}` as const;
    const error = options?.readOnly ? undefined : errors[kind]?.[key];
    return (
      <label
        className={`${styles.field} ${key === "address" ? styles.fullWidth : ""}`}
      >
        <span className={styles.label}>
          {label}
          {options?.required !== false && <b>*</b>}
        </span>
        <input
          className={styles.input}
          readOnly={options?.readOnly}
          aria-readonly={options?.readOnly || undefined}
          tabIndex={options?.readOnly ? -1 : undefined}
          style={
            options?.readOnly
              ? { backgroundColor: "#f3f4f6", color: "#4b5563", cursor: "not-allowed" }
              : undefined
          }
          placeholder={options?.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${kind}-${key}-error` : undefined}
          maxLength={key === "address" ? 500 : key === "name" ? 255 : 30}
          {...register(name)}
        />
        {error && (
          <span
            id={`${kind}-${key}-error`}
            className={styles.fieldError}
            role="alert"
          >
            {error.message}
          </span>
        )}
      </label>
    );
  };
  const contactLocation = (kind: "sender" | "recipient") => {
    const contact = values[kind];
    const noteError = errors[kind]?.addressNote;
    return <>
      <label className={styles.field}>
        <span className={styles.label}>Ghi chú địa chỉ chi tiết</span>
        <textarea className={styles.textarea} rows={2} maxLength={500}
          placeholder="Số nhà, ngõ/ngách, tầng/tòa nhà, hướng dẫn tìm đường..."
          aria-invalid={Boolean(noteError)} {...register(`${kind}.addressNote`)} />
        {noteError && <span className={styles.fieldError} role="alert">{noteError.message}</span>}
      </label>
      <LocationPickerMap label={kind === "sender" ? "Bản đồ địa chỉ người gửi" : "Bản đồ địa chỉ người nhận"}
        pin={parseCoordinates(contact.latitude, contact.longitude)}
        referencePin={kind === "sender" && selectedDropOff ? {
          label: selectedDropOff.name, color: "orange", latitude: selectedDropOff.latitude, longitude: selectedDropOff.longitude,
        } : undefined}
        onAddressChange={address => setValue(`${kind}.address`, address, { shouldDirty: true, shouldValidate: true })}
        onPinChange={pin => {
          setValue(`${kind}.latitude`, pin?.latitude ?? null, { shouldDirty: true });
          setValue(`${kind}.longitude`, pin?.longitude ?? null, { shouldDirty: true });
          void trigger([`${kind}.latitude`, `${kind}.longitude`]);
        }} />
      {errors[kind]?.latitude && <p className={styles.fieldError} role="alert">{errors[kind]?.latitude?.message}</p>}
      {errors[kind]?.longitude && <p className={styles.fieldError} role="alert">{errors[kind]?.longitude?.message}</p>}
    </>;
  };
  const locked = mutation.isPending || uncertain;
  const total = declaredTotal(values.items);
  return (
    <main className={styles.page}>
      <div className={styles.pageHeading}>
        <div>
          <p className={styles.eyebrow}>CỔNG KHÁCH HÀNG SHIPFLOW</p>
          <h1>{created ? "Tạo vận đơn thành công" : "Tạo vận đơn mới"}</h1>
          <p>Khai báo thông tin để gửi một kiện hàng đến người nhận.</p>
        </div>
        <Link to="/dashboard/shipments" className={styles.cancelLink}>
          <X />
          Thoát
        </Link>
      </div>
      {reloadNotice && !created && (
        <div role="alert" className={styles.hintBox}>
          Lần tạo vận đơn trước có thể đã được tiếp nhận.{" "}
          <Link to="/dashboard/shipments">Kiểm tra danh sách vận đơn</Link>{" "}
          trước khi tạo lại. Dữ liệu yêu cầu cũ không được tự gửi lại sau khi
          tải lại trang.
        </div>
      )}
      {created ? (
        <>
        <Card className={styles.successCard}>
          <CardContent className={styles.successContent}>
            <span className={styles.successIcon}>
              <CheckCircle2 />
            </span>
            <p className={styles.eyebrow}>ĐÃ GHI NHẬN VẬN ĐƠN</p>
            <h2>Tạo vận đơn thành công</h2>
            <p>Mã vận đơn của bạn</p>
            <strong className={styles.trackingCode}>
              {created.trackingCode}
            </strong>
            <p>
              {created.paymentMethod === "CASH"
                ? "Chưa có xác nhận thu tiền mặt."
                : "Kiểm tra kết quả thanh toán trong lịch sử thanh toán."}
            </p>
            {paymentError && <p role="alert">{paymentError}</p>}
            <div className={styles.successActions}>
              <Button
                variant="outline"
                disabled={mutation.isPending || paying}
                onClick={createAnother}
              >
                Tạo vận đơn khác
              </Button>
              <Button
                render={
                  <Link to={`/dashboard/shipments/${created.shipmentId}`} />
                }
                nativeButton={false}
              >
                Xem chi tiết vận đơn
              </Button>
              <Button
                variant="outline"
                render={<Link to="/dashboard/payments" />}
                nativeButton={false}
              >
                Lịch sử thanh toán
              </Button>
            </div>
          </CardContent>
        </Card>
        {account && <CreatedShipmentReceipt key={created.shipmentId} id={created.shipmentId} accountId={account.id} />}
        </>
      ) : (
        <>
          <ol className={styles.stepper} aria-label="Tiến trình tạo vận đơn">
            {steps.map((label, index) => (
              <li
                key={label}
                className={`${styles.stepItem} ${index === step ? styles.stepCurrent : index < step ? styles.stepComplete : ""}`}
                aria-current={step === index ? "step" : undefined}
              >
                <span className={styles.stepCircle}>
                  {index < step ? <Check /> : index + 1}
                </span>
                <span className={styles.stepLabel}>{label}</span>
                {index < 3 && <span className={styles.stepLine} />}
              </li>
            ))}
          </ol>
          <div className={styles.contentGrid}>
            <Card className={styles.formCard}>
              <CardHeader className={styles.formHeader}>
                <div>
                  <p className={styles.stepKicker}>BƯỚC {step + 1} / 4</p>
                  <CardTitle>
                    {
                      [
                        "Thông tin người gửi",
                        "Thông tin người nhận",
                        "Thông tin hàng hóa",
                        "Xác nhận và thanh toán",
                      ][step]
                    }
                  </CardTitle>
                  <p>
                    {
                      [
                        "Thông tin liên hệ và địa chỉ lấy hàng.",
                        "Địa chỉ để giao kiện hàng đến đúng người nhận.",
                        "Khai báo từng mặt hàng và kích thước một kiện.",
                        "Kiểm tra thông tin và xác nhận phí vận chuyển.",
                      ][step]
                    }
                  </p>
                </div>
              </CardHeader>
              <CardContent className={styles.formBody}>
                <fieldset
                  disabled={locked}
                  style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
                >
                  {step === 0 && (
                    <section className={styles.formSection}>
                      <AsyncState
                        loading={profile.isLoading}
                        error={profile.error}
                        onRetry={() => profile.refetch()}
                      >
                        <p className={styles.apiNote}>
                          Thông tin ban đầu từ hồ sơ; thay đổi ở đây chỉ áp dụng
                          cho vận đơn mới.
                        </p>
                      </AsyncState>
                      <div className={styles.formGrid}>
                        {contactInput("sender", "name", "Họ và tên người gửi")}
                        {contactInput("sender", "phone", "Số điện thoại")}
                        {contactInput(
                          "sender",
                          "address",
                          isDropOff ? "Địa chỉ lấy hàng (theo bưu cục đã chọn)" : "Địa chỉ lấy hàng",
                          isDropOff
                            ? {
                                readOnly: true,
                                required: false,
                                placeholder: "Tự động điền khi chọn bưu cục nhận hàng bên dưới",
                              }
                            : undefined,
                        )}
                      </div>
                      <fieldset className={styles.choiceGroup}>
                        <legend className={styles.sectionTitle}>
                          Hình thức gửi hàng
                        </legend>
                        <div className={styles.choiceGrid}>
                          <label
                            className={`${styles.choiceCard} ${values.pickupMethod === "HOME_PICKUP" ? styles.choiceSelected : ""}`}
                          >
                            <input
                              type="radio"
                              value="HOME_PICKUP"
                              {...register("pickupMethod")}
                            />
                            <span className={styles.choiceIcon}>
                              <Truck />
                            </span>
                            <span>
                              <strong>Lấy hàng tận nơi</strong>
                              <small>
                                Nhân viên đến địa chỉ người gửi để nhận kiện
                                hàng.
                              </small>
                            </span>
                            <CheckCircle2 className={styles.choiceCheck} />
                          </label>
                          <label
                            className={`${styles.choiceCard} ${values.pickupMethod === "DROP_OFF" ? styles.choiceSelected : ""}`}
                          >
                            <input type="radio" value="DROP_OFF" {...register("pickupMethod")} />
                            <span className={styles.choiceIcon}>
                              <Store />
                            </span>
                            <span>
                              <strong>Gửi tại bưu cục</strong>
                              <small>
                                Mang kiện hàng đến bưu cục bạn chọn.
                              </small>
                            </span>
                          </label>
                        </div>
                      </fieldset>
                      {values.pickupMethod === "DROP_OFF" && (
                        <div className={styles.formGrid}>
                          <label className={styles.field}>
                            <span>Bưu cục nhận hàng</span>
                            <select
                              {...register("dropOffWarehouseId", {
                                setValueAs: value => value === "" ? null : Number(value),
                              })}
                              disabled={dropOffs.isPending || Boolean(dropOffs.error)}
                              aria-invalid={Boolean(errors.dropOffWarehouseId)}
                            >
                              <option value="">Chọn bưu cục</option>
                              {dropOffs.data?.items.map(item => (
                                <option key={item.warehouseId} value={item.warehouseId}>
                                  {item.name} — {item.address}
                                </option>
                              ))}
                            </select>
                            {errors.dropOffWarehouseId && (
                              <small role="alert">{errors.dropOffWarehouseId.message}</small>
                            )}
                          </label>
                          {dropOffs.isPending && <p role="status">Đang tải bưu cục…</p>}
                          {dropOffs.error && (
                            <div role="alert">
                              <p>{errorMessage(dropOffs.error)}</p>
                              <button type="button" className="button button-ghost" onClick={() => void dropOffs.refetch()}>
                                Tải lại bưu cục
                              </button>
                            </div>
                          )}
                          {dropOffs.data?.items.length === 0 && <p>Chưa có bưu cục nhận hàng. Bạn có thể chọn lấy hàng tận nơi.</p>}
                        </div>
                      )}
                      {!isDropOff && contactLocation("sender")}
                    </section>
                  )}
                  {step === 1 && (
                    <section className={styles.formSection}>
                      <div className={styles.formGrid}>
                        {contactInput(
                          "recipient",
                          "name",
                          "Họ và tên người nhận",
                        )}
                        {contactInput("recipient", "phone", "Số điện thoại")}
                        {contactInput(
                          "recipient",
                          "address",
                          "Địa chỉ giao hàng",
                        )}
                      </div>
                      {contactLocation("recipient")}
                    </section>
                  )}
                  {step === 2 && (
                    <section className={styles.formSection}>
                      <div className={styles.tableWrap}>
                        <table className={styles.itemTable}>
                          <thead>
                            <tr>
                              {[
                                "Tên hàng hóa *",
                                "Loại hàng hóa *",
                                "Số lượng",
                                "Tổng giá trị dòng hàng",
                                "Ghi chú",
                                "Thao tác",
                              ].map((t) => (
                                <th key={t}>{t}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {fields.map((field, index) => (
                              <tr key={field.id}>
                                <td>
                                  <input
                                    aria-label={`Tên hàng hóa ${index + 1}`}
                                    maxLength={255}
                                    {...register(`items.${index}.name`)}
                                  />
                                  {renderError(
                                    errors.items?.[index]?.name?.message,
                                  )}
                                </td>
                                <td>
                                  <input
                                    aria-label={`Loại hàng hóa ${index + 1}`}
                                    maxLength={100}
                                    placeholder="Khai báo loại hàng"
                                    {...register(`items.${index}.category`)}
                                  />
                                  {renderError(
                                    errors.items?.[index]?.category?.message,
                                  )}
                                </td>
                                <td>
                                  <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    aria-label={`Số lượng ${index + 1}`}
                                    {...register(`items.${index}.quantity`, {
                                      valueAsNumber: true,
                                    })}
                                  />
                                  {renderError(
                                    errors.items?.[index]?.quantity?.message,
                                  )}
                                </td>
                                <td>
                                  <input
                                    inputMode="decimal"
                                    aria-label={`Tổng giá trị dòng hàng ${index + 1}`}
                                    {...register(
                                      `items.${index}.declaredValue`,
                                    )}
                                  />
                                  {renderError(
                                    errors.items?.[index]?.declaredValue
                                      ?.message,
                                  )}
                                </td>
                                <td>
                                  <input
                                    aria-label={`Ghi chú hàng hóa ${index + 1}`}
                                    maxLength={500}
                                    {...register(`items.${index}.note`)}
                                  />
                                  {renderError(
                                    errors.items?.[index]?.note?.message,
                                  )}
                                </td>
                                <td>
                                  <button
                                    className={styles.removeItem}
                                    type="button"
                                    disabled={fields.length === 1}
                                    aria-label={`Xóa hàng hóa ${index + 1}`}
                                    onClick={() => remove(index)}
                                  >
                                    <Trash2 />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() =>
                          append({
                            name: "",
                            category: "",
                            quantity: 1,
                            declaredValue: "0",
                            note: "",
                          })
                        }
                      >
                        <Plus />
                        Thêm hàng hóa
                      </Button>
                      <div className={styles.declaredValue}>
                        <span>
                          <Package />
                          Tổng giá trị khai báo
                        </span>
                        <strong>{money(total)}</strong>
                        <small>
                          Nhập tổng giá trị của từng dòng; không nhân thêm với
                          số lượng.
                        </small>
                      </div>
                      <div className={styles.sectionDivider} />
                      <div className={styles.parcelHeading}>
                        <div>
                          <h3>Thông tin kiện hàng</h3>
                          <p>
                            Một vận đơn tương ứng với duy nhất một kiện hàng.
                          </p>
                        </div>
                        <span className={styles.singleParcel}>
                          <Package />
                          01 kiện hàng
                        </span>
                      </div>
                      <div className={styles.parcelGrid}>
                        {(
                          [
                            "weightKg",
                            "lengthCm",
                            "widthCm",
                            "heightCm",
                          ] as const
                        ).map((key, index) => (
                          <label key={key} className={styles.field}>
                            <span className={styles.label}>
                              {
                                [
                                  "Khối lượng (kg)",
                                  "Chiều dài (cm)",
                                  "Chiều rộng (cm)",
                                  "Chiều cao (cm)",
                                ][index]
                              }{" "}
                              <b>*</b>
                            </span>
                            <input
                              className={styles.input}
                              inputMode="decimal"
                              aria-invalid={Boolean(errors.parcel?.[key])}
                              {...register(`parcel.${key}`)}
                            />
                            {renderError(errors.parcel?.[key]?.message)}
                          </label>
                        ))}
                      </div>
                      <figure className={styles.dimensionFigure}>
                        <svg
                          viewBox="0 0 220 120"
                          role="img"
                          aria-label="Minh họa kích thước kiện hàng"
                        >
                          <path
                            d="M53 43 110 16l57 27-57 28z"
                            fill="#eff6ff"
                            stroke="#7da9f5"
                            strokeWidth="2"
                          />
                          <path
                            d="M53 43v43l57 29V71z"
                            fill="#dbeafe"
                            stroke="#7da9f5"
                            strokeWidth="2"
                          />
                          <path
                            d="M167 43v43l-57 29V71z"
                            fill="#bfdbfe"
                            stroke="#7da9f5"
                            strokeWidth="2"
                          />
                          <text x="57" y="110" fill="#1d4ed8" fontSize="10">
                            Dài
                          </text>
                          <text x="156" y="103" fill="#1d4ed8" fontSize="10">
                            Rộng
                          </text>
                          <text x="184" y="67" fill="#1d4ed8" fontSize="10">
                            Cao
                          </text>
                        </svg>
                        <figcaption>
                          Đo ba chiều ngoài cùng của kiện hàng để cung cấp kích
                          thước chính xác.
                        </figcaption>
                      </figure>
                      <label className={styles.field}>
                        <span className={styles.label}>Ghi chú vận chuyển</span>
                        <textarea
                          className={styles.textarea}
                          rows={3}
                          maxLength={16383}
                          {...register("note")}
                        />
                        {renderError(errors.note?.message)}
                      </label>
                    </section>
                  )}
                  {step === 3 && (
                    <section className={styles.formSection}>
                      <div className={styles.reviewSections}>
                        {(["sender", "recipient"] as const).map(
                          (kind, index) => {
                            const contact = values[kind];
                            const pin = parseCoordinates(contact.latitude, contact.longitude);
                            const addressNote = contact.addressNote?.trim();
                            return (
                              <ReviewSection key={kind} title={index === 0 ? "Người gửi" : "Người nhận"}
                                onEdit={() => setStep(index)}>
                                <p><strong>{contact.name}</strong> · {contact.phone}</p>
                                <p>{contact.address}</p>
                                {addressNote && <p className={styles.reviewMeta}>
                                  Ghi chú địa chỉ chi tiết · {addressNote}
                                </p>}
                                {pin && <span className="inline-flex w-fit rounded-full bg-muted px-2 py-1 text-xs">
                                  {pin.latitude.toFixed(5)}, {pin.longitude.toFixed(5)}
                                </span>}
                                {index === 0 && <p className={styles.reviewMeta}>{pickupLabel}</p>}
                              </ReviewSection>
                            );
                          },
                        )}
                        <ReviewSection
                          title="Hàng hóa và kiện hàng"
                          onEdit={() => setStep(2)}
                        >
                          <div className={styles.reviewItems}>
                            {values.items.map((item, index) => (
                              <div key={index}>
                                <span>
                                  {item.name} × {item.quantity}
                                </span>
                                <span>{money(item.declaredValue)}</span>
                              </div>
                            ))}
                          </div>
                          <p>
                            {parcel.weightKg} kg · {parcel.lengthCm} ×{" "}
                            {parcel.widthCm} × {parcel.heightCm} cm
                          </p>
                          <p>{values.note}</p>
                          <p className={styles.reviewMeta}>
                            Tổng giá trị khai báo: {money(total)}
                          </p>
                        </ReviewSection>
                      </div>
                      <div className={styles.feePanel}>
                        <span>
                          <Truck />
                          Cước vận chuyển
                        </span>
                        {quote.isFetching ? (
                          <span className={styles.feeLoading} role="status">
                            Đang nhận báo giá…
                          </span>
                        ) : feeReady ? (
                          <strong>{money(fee!)}</strong>
                        ) : (
                          <div className={styles.feeError}>
                            <span>
                              {quote.error
                                ? errorMessage(quote.error)
                                : "Chưa nhận được báo giá VND hợp lệ."}
                            </span>
                            <Button
                              variant="outline"
                              onClick={() => quote.refetch()}
                            >
                              Thử lại
                            </Button>
                          </div>
                        )}
                      </div>
                      {feeChange?.input === quoteInput && (
                        <p role="alert" className={styles.fieldError}>
                          Phí đã thay đổi từ {money(feeChange.previous)} thành{" "}
                          {money(feeChange.amount)}. Vui lòng xác nhận lại mức
                          phí mới.
                        </p>
                      )}
                      <p className={styles.apiNote}>
                        Phí được cung cấp từ dịch vụ báo giá. Hệ thống sẽ kiểm
                        tra lại khi tạo vận đơn.
                      </p>
                      <fieldset className={styles.choiceGroup}>
                        <legend className={styles.sectionTitle}>
                          Người trả cước vận chuyển <b>*</b>
                        </legend>
                        <div className={styles.choiceGrid}>
                          {(["SENDER", "RECIPIENT"] as const).map((payer) => (
                            <label
                              key={payer}
                              className={`${styles.choiceCard} ${shippingPayer === payer ? styles.choiceSelected : ""}`}
                            >
                              <input
                                type="radio"
                                value={payer}
                                {...register("shippingPayer", {
                                  onChange: (event) => {
                                    if (event.target.value === "RECIPIENT")
                                      setValue("paymentMethod", "CASH", { shouldValidate: true });
                                  },
                                })}
                              />
                              <span className={styles.choiceIcon}><Wallet /></span>
                              <span><strong>{payer === "SENDER"
                                ? "Người gửi tự thanh toán"
                                : "Người nhận thanh toán cước"}</strong></span>
                              {shippingPayer === payer && <CheckCircle2 className={styles.choiceCheck} />}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      {shippingPayer === "RECIPIENT" ? (
                        <p className={styles.hintBox}>Người nhận thanh toán cước vận chuyển khi nhận hàng</p>
                      ) : (
                      <fieldset className={styles.choiceGroup}>
                        <legend className={styles.sectionTitle}>
                          Phương thức thanh toán <b>*</b>
                        </legend>
                        <div className={styles.choiceGrid}>
                          {(["VNPAY", "CASH"] as const).map((method) => (
                            <label
                              key={method}
                              className={`${styles.paymentCard} ${values.paymentMethod === method ? styles.choiceSelected : ""}`}
                            >
                              <input
                                type="radio"
                                value={method}
                                {...register("paymentMethod")}
                              />
                              <span
                                className={`${styles.choiceIcon} ${method === "VNPAY" ? styles.vnpayIcon : styles.cashIcon}`}
                              >
                                {method === "VNPAY" ? (
                                  <CreditCard />
                                ) : (
                                  <Wallet />
                                )}
                              </span>
                              <span>
                                <strong>
                                  {method === "VNPAY"
                                    ? "VNPay"
                                    : "Tiền mặt khi gửi"}
                                </strong>
                                <small>
                                  {method === "VNPAY"
                                    ? "Chuyển đến cổng thanh toán sau khi tạo."
                                    : "Thanh toán phí vận chuyển bằng tiền mặt."}
                                </small>
                              </span>
                              {values.paymentMethod === method && (
                                <CheckCircle2 className={styles.choiceCheck} />
                              )}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                      )}
                      <label className={styles.confirmCheck}>
                        <input type="checkbox" {...register("hasCod")} />
                        <span>Thu hộ tiền hàng (COD)</span>
                      </label>
                      {values.hasCod && (
                        <label className={styles.field}>
                          <span className={styles.label}>Tiền thu hộ (COD) · VND</span>
                          <input
                            className={styles.input}
                            inputMode="numeric"
                            maxLength={13}
                            aria-invalid={Boolean(errors.codAmount)}
                            aria-describedby={errors.codAmount ? "cod-amount-error" : undefined}
                            {...register("codAmount")}
                          />
                          {errors.codAmount && (
                            <span id="cod-amount-error">{renderError(errors.codAmount.message)}</span>
                          )}
                        </label>
                      )}
                      <label className={styles.confirmCheck}>
                        <input
                          type="checkbox"
                          checked={confirmed}
                          onChange={(e) => setConfirmedFee(e.target.checked && fee !== undefined ? String(fee) : null)}
                        />
                        <span>
                          Tôi xác nhận thông tin vận đơn và các khoản thu là
                          chính xác, hiểu rằng không thể chỉnh sửa sau khi tạo.
                        </span>
                      </label>
                    </section>
                  )}
                </fieldset>
                {mutation.error && (
                  <p role="alert" className={styles.fieldError}>
                    {errorMessage(mutation.error)}
                    {uncertain &&
                      " Kết quả chưa xác định. Bạn chỉ có thể thử lại cùng nội dung và mã yêu cầu. Kiểm tra danh sách trước khi tạo đơn khác."}
                  </p>
                )}
                <div className={styles.formFooter}>
                  {step > 0 ? (
                    <Button
                      variant="outline"
                      disabled={locked}
                      onClick={() => setStep((s) => s - 1)}
                    >
                      <ArrowLeft />
                      Quay lại
                    </Button>
                  ) : (
                    <span className={styles.requiredHint}>
                      <b>*</b> Thông tin bắt buộc
                    </span>
                  )}
                  {step < 3 ? (
                    <Button onClick={next}>
                      Tiếp tục
                      <ChevronRight />
                    </Button>
                  ) : (
                    <Button
                      disabled={
                        mutation.isPending ||
                        (!uncertain && (!confirmed || !feeReady || !parsed.success))
                      }
                      onClick={submit}
                    >
                      {mutation.isPending
                        ? "Đang tạo…"
                        : uncertain
                          ? "Thử lại cùng yêu cầu"
                          : "Xác nhận tạo vận đơn"}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
            <aside className={styles.summaryAside} aria-label="Tóm tắt vận đơn">
              <Card className={styles.summaryCard}>
                <CardHeader>
                  <CardTitle>Tóm tắt vận đơn</CardTitle>
                  <p>Thông tin cập nhật theo nội dung bạn nhập.</p>
                </CardHeader>
                <CardContent>
                  {(["sender", "recipient"] as const).map((kind, index) => (
                    <div key={kind}>
                      <div className={styles.summaryRoute}>
                        <span
                          className={`${styles.summaryPin} ${index ? styles.recipientPin : ""}`}
                        >
                          <MapPin />
                        </span>
                        <div>
                          <small>{index ? "NGƯỜI NHẬN" : "NGƯỜI GỬI"}</small>
                          <strong>
                            {values[kind].name || "Chưa nhập thông tin"}
                          </strong>
                          <span>
                            {values[kind].address || "Chưa nhập địa chỉ"}
                          </span>
                        </div>
                      </div>
                      {!index && <span className={styles.routeConnector} />}
                    </div>
                  ))}
                  <div className={styles.summaryDivider} />
                  <div className={styles.summaryRow}>
                    <span>Hình thức nhận hàng</span>
                    <strong>{pickupLabel}</strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Số mặt hàng</span>
                    <strong>{values.items.length} mặt hàng</strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Giá trị khai báo</span>
                    <strong>{money(total)}</strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Kiện hàng</span>
                    <strong>{parcel.weightKg || "—"} kg</strong>
                  </div>
                  <div className={styles.summaryDivider} />
                  <div className={styles.summaryRow}>
                    <span>Cước vận chuyển</span>
                    <strong>
                      {feeReady ? money(fee!) : "Chưa có báo giá"}
                    </strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Người trả cước</span>
                    <strong>{shippingPayerLabel(shippingPayer)}</strong>
                  </div>
                  <div className={styles.summaryRow}>
                    <span>Tiền thu hộ (COD)</span>
                    <strong>{codAmount === null ? "—" : money(codAmount)}</strong>
                  </div>
                  <div className={styles.summaryTotal}>
                    <span>Tổng tiền Shipper thu người nhận</span>
                    <strong>{recipientCollect === null ? "—" : money(recipientCollect)}</strong>
                  </div>
                </CardContent>
              </Card>
              <div className={styles.supportNote}>
                <ShieldCheck />
                <span>
                  <strong>An tâm gửi hàng cùng ShipFlow</strong>
                  <small>
                    Kiểm tra thông tin trước khi xác nhận tạo vận đơn.
                  </small>
                </span>
              </div>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
function ReviewSection({
  title,
  onEdit,
  children,
}: {
  title: string;
  onEdit: () => void;
  children: ReactNode;
}) {
  return (
    <section className={styles.reviewSection}>
      <div className={styles.reviewHeading}>
        <h3>{title}</h3>
        <button type="button" onClick={onEdit}>
          Chỉnh sửa
        </button>
      </div>
      {children}
    </section>
  );
}
