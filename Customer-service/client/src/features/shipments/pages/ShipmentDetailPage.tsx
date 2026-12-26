import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  FileText,
  Info,
  MapPin,
  Package,
  RefreshCw,
  Truck,
  UserRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AsyncState } from "@/components/shared/AsyncState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { LocationOverviewMap } from "@/components/shared/LocationPickerMap";
import { useAuth } from "@/features/auth/AuthProvider";
import { startVnpay } from "@/features/payments/api";
import type { PaymentPage } from "@/features/payments/api";
import { http } from "@/lib/http";
import { getDropOffWarehouses } from "@/features/tracking/api";
import { money, dateTime, errorMessage, safeId } from "@/lib/format";
import { getShipment } from "../api";
import { declaredTotal } from "../schemas";
import { canCancelShipment, recipientCollectTotal, shipmentRefreshInterval, shippingPayerLabel } from "../workflow";
import { ShipmentReceipt } from "../ShipmentReceipt";
import { ShipmentGpsCard } from "../components/ShipmentGpsCard";
import {
  CancelShipmentDialog,
  cancellationMessage,
} from "../components/CancelShipmentDialog";
import type { Contact } from "../types";
import styles from "./shipment-details.module.css";
export function ShipmentDetailPage() {
  const { id: routeId } = useParams();
  const id = Number(routeId);
  const valid = Boolean(
    routeId && /^[1-9]\d*$/.test(routeId) && Number.isSafeInteger(id),
  );
  const { account } = useAuth();
  const started = useRef(Date.now());
  const [cancelOpen, setCancelOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [paymentPage, setPaymentPage] = useState(0);
  const [paying, setPaying] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  useEffect(() => {
    started.current = Date.now();
    setPaymentPage(0);
    setPaymentError("");
    setCancelOpen(false);
  }, [id, account?.id]);
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const detail = useQuery({
    queryKey: ["shipment", account?.id, id],
    queryFn: ({ signal }) => getShipment(id, signal),
    enabled: valid && Boolean(account),
    refetchInterval: q => shipmentRefreshInterval(
      q.state.data,
      axios.isAxiosError(q.state.error) ? q.state.error.response?.status : undefined,
    ),
    refetchIntervalInBackground: false,
    retry: false,
  });
  const dropOffWarehouseId = detail.data?.shipment.dropOffWarehouseId;
  const dropOffs = useQuery({
    queryKey: ["drop-off-warehouses"],
    queryFn: ({ signal }) => getDropOffWarehouses(signal),
    enabled: detail.data?.shipment.pickupMethod === "DROP_OFF" && dropOffWarehouseId != null,
    staleTime: 60000,
    retry: false,
  });
  const dropOff = dropOffs.data?.items.find(item => item.warehouseId === dropOffWarehouseId);
  const paymentFilters = { shipmentId: id, page: paymentPage, size: 10 };
  const payments = useQuery({
    queryKey: ["payments", account?.id, paymentFilters],
    queryFn: async ({ signal }) =>
      (
        await http.get<PaymentPage>("/api/v1/customer/payments", {
          params: paymentFilters,
          signal,
        })
      ).data,
    enabled: valid && Boolean(account) && Boolean(detail.data),
    refetchInterval: (q) =>
      Date.now() - started.current < 120000 &&
      q.state.data?.items.some(
        (p) => p.paymentStatus === "PENDING" || p.paymentStatus === "UNKNOWN",
      ) &&
      !(
        axios.isAxiosError(q.state.error) &&
        q.state.error.response?.status === 429
      )
        ? 10000
        : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const pendingFilters = {
    shipmentId: id,
    paymentStatus: "PENDING",
    page: 0,
    size: 1,
  };
  const unknownFilters = {
    shipmentId: id,
    paymentStatus: "UNKNOWN",
    page: 0,
    size: 1,
  };
  const blockersEnabled = valid && Boolean(account) && Boolean(detail.data);
  const pending = useQuery({
    queryKey: ["payments", account?.id, pendingFilters],
    queryFn: async ({ signal }) =>
      (
        await http.get<PaymentPage>("/api/v1/customer/payments", {
          params: pendingFilters,
          signal,
        })
      ).data,
    enabled: blockersEnabled,
    retry: false,
    refetchInterval: (q) =>
      Date.now() - started.current < 120000 &&
      Boolean(q.state.data?.totalElements) &&
      !(
        axios.isAxiosError(q.state.error) &&
        q.state.error.response?.status === 429
      )
        ? 10000
        : false,
    refetchIntervalInBackground: false,
  });
  const unknown = useQuery({
    queryKey: ["payments", account?.id, unknownFilters],
    queryFn: async ({ signal }) =>
      (
        await http.get<PaymentPage>("/api/v1/customer/payments", {
          params: unknownFilters,
          signal,
        })
      ).data,
    enabled: blockersEnabled,
    retry: false,
    refetchInterval: (q) =>
      Date.now() - started.current < 120000 &&
      Boolean(q.state.data?.totalElements) &&
      !(
        axios.isAxiosError(q.state.error) &&
        q.state.error.response?.status === 429
      )
        ? 10000
        : false,
    refetchIntervalInBackground: false,
  });
  const paidFilters = {
    shipmentId: id,
    paymentStatus: "PAID",
    page: 0,
    size: 1,
  };
  const paid = useQuery({
    queryKey: ["payments", account?.id, paidFilters],
    queryFn: async ({ signal }) =>
      (
        await http.get<PaymentPage>("/api/v1/customer/payments", {
          params: paidFilters,
          signal,
        })
      ).data,
    enabled: valid && Boolean(account) && Boolean(detail.data),
    refetchInterval: (q) =>
      !(
        axios.isAxiosError(q.state.error) &&
        q.state.error.response?.status === 429
      ) &&
      Date.now() - started.current < 120000 &&
      payments.data?.items.some(
        (p) => p.paymentStatus === "PENDING" || p.paymentStatus === "UNKNOWN",
      ) &&
      !payments.error
        ? 10000
        : false,
    refetchIntervalInBackground: false,
    retry: false,
  });
  useEffect(() => {
    const rateLimited = axios.isAxiosError(paid.error) && paid.error.response?.status === 429;
    if (pending.isSuccess && unknown.isSuccess && !rateLimited) void paid.refetch();
  }, [pending.dataUpdatedAt, unknown.dataUpdatedAt]);

  async function refresh() {
    started.current = Date.now();
    await Promise.all([
      detail.refetch(),
      payments.refetch(),
      paid.refetch(),
      pending.refetch(),
      unknown.refetch(),
    ]);
  }
  async function pay() {
    if (paying || !account || !safeId(id) || !safeId(account.id)) return;
    setPaying(true);
    setPaymentError("");
    try {
      await startVnpay(id, account.id);
    } catch (error) {
      setPaymentError(
        `${errorMessage(error)} Kiểm tra lại các lần thanh toán trước khi thử lại.`,
      );
      await Promise.all([
        payments.refetch(),
        paid.refetch(),
        pending.refetch(),
        unknown.refetch(),
      ]);
    } finally {
      setPaying(false);
    }
  }
  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setCopyError("");
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError(
        "Không sao chép được mã. Bạn có thể chọn mã vận đơn để sao chép.",
      );
    }
  }
  if (!valid)
    return (
      <main className={styles.content}>
        <Link to="/dashboard/shipments">Quay lại danh sách</Link>
        <p role="alert">
          Mã định danh vận đơn không hợp lệ. Đường dẫn cần ID số của vận đơn.
        </p>
      </main>
    );
  const data = detail.data;
  const shipment = data?.shipment;
  const tracking = data?.tracking;
  const cancelAllowed = shipment !== undefined && canCancelShipment(shipment.cancellationStatus, tracking?.sourceStatus);
  const cancellationBlocked = shipment?.cancellationStatus === "NONE" && !cancelAllowed;
  const hasPaid = Boolean(paid.data?.totalElements);
  const noBlockers = [paid, pending, unknown].every(
    (query) =>
      query.isSuccess &&
      !query.error &&
      !query.isFetching &&
      query.data?.totalElements === 0,
  ) && paid.dataUpdatedAt >= pending.dataUpdatedAt && paid.dataUpdatedAt >= unknown.dataUpdatedAt;
  const canPay =
    shipment &&
    safeId(shipment.shipmentId) &&
    shipment.shipmentId === id &&
    shipment.shippingPayer !== "RECIPIENT" &&
    shipment.paymentMethod === "VNPAY" &&
    shipment.syncStatus === "WAITING_PAYMENT" &&
    ["NONE", "REJECTED"].includes(shipment.cancellationStatus) &&
    noBlockers;
  return (
    <main className={styles.content}>
      <div className={styles.backLine}>
        <Button
          variant="ghost"
          render={<Link to="/dashboard/shipments" />}
          nativeButton={false}
        >
          <ArrowLeft />
          Quay lại danh sách
        </Button>
        <Button
          variant="outline"
          onClick={refresh}
          disabled={detail.isFetching || payments.isFetching}
        >
          <RefreshCw />
          Làm mới
        </Button>
      </div>
      <AsyncState
        loading={detail.isLoading}
        error={!data ? detail.error : undefined}
        onRetry={() => detail.refetch()}
      >
        {shipment && tracking && (
          <>
            {detail.error && (
              <p className={styles.notice} role="alert">
                {errorMessage(detail.error)} Dữ liệu đã tải trước đó vẫn đang
                được hiển thị.
              </p>
            )}
            <div className={styles.pageHeading}>
              <div className={styles.headingMain}>
                <p className={styles.eyebrow}>CHI TIẾT VẬN ĐƠN</p>
                <div className={styles.titleLine}>
                  <h1>{shipment.trackingCode}</h1>
                  <Button
                    className={styles.copyButton}
                    variant="outline"
                    size="icon"
                    aria-label={
                      copied ? "Đã sao chép mã vận đơn" : "Sao chép mã vận đơn"
                    }
                    onClick={() => copy(shipment.trackingCode)}
                  >
                    {copied ? <Check /> : <Copy />}
                  </Button>
                </div>
                {copyError && <p role="alert">{copyError}</p>}
                <div className={styles.headingMeta}>
                  <span>
                    <CalendarDays />
                    Tạo lúc {dateTime(shipment.createdAt)}
                  </span>
                  <span>
                    <Package />
                    {shipment.creationChannel === "ONLINE"
                      ? "Tạo trực tuyến"
                      : "Tạo tại quầy"}
                  </span>
                </div>
              </div>
              {cancelAllowed && (
                <Button
                  variant="outline"
                  className={styles.cancelButton}
                  onClick={() => setCancelOpen(true)}
                >
                  <X />
                  Yêu cầu hủy
                </Button>
              )}
            </div>
            {cancellationBlocked && (
              <p className={styles.notice}>Đơn hàng đang được giao cho người nhận hoặc đã hoàn tất nên không thể hủy.</p>
            )}
            <div>
              <Button type="button" variant="outline" aria-expanded={receiptOpen} onClick={() => setReceiptOpen((value) => !value)}>
                <FileText /> {receiptOpen ? "Ẩn phiếu gửi hàng" : "Xem phiếu gửi hàng"}
              </Button>
            </div>
            {receiptOpen && <ShipmentReceipt key={shipment.shipmentId} shipment={shipment} />}
            <div className={styles.statusGrid}>
              <StatusCard
                icon={<Truck />}
                label="Trạng thái vận chuyển"
                value={
                  tracking.availability === "AVAILABLE"
                    ? tracking.sourceStatus
                    : null
                }
                note={
                  tracking.availability === "NOT_READY"
                    ? "Thông tin vận chuyển sẽ hiển thị sau khi vận đơn được tiếp nhận."
                    : tracking.availability === "UNAVAILABLE"
                      ? "Dịch vụ theo dõi tạm thời chưa khả dụng."
                      : `Cập nhật ${dateTime(tracking.updatedAt)}`
                }
              />
              <StatusCard
                icon={<CreditCard />}
                label="Thanh toán"
                value={hasPaid ? "PAID" : null}
                note={
                  paid.isError
                    ? "Chưa tải được kết quả thanh toán."
                    : hasPaid
                      ? "Có giao dịch đã thanh toán được hệ thống xác nhận."
                      : "Xem các lần thanh toán bên dưới; chưa kết luận từ một trang dữ liệu."
                }
              />
              <StatusCard
                icon={<Package />}
                label="Tiếp nhận vận đơn"
                value={shipment.syncStatus}
                shipmentSync
                note={
                  hasPaid && shipment.cancellationStatus === "CONFIRMED"
                    ? "Đã thanh toán; vận đơn đã hủy. Hoàn tiền được theo dõi riêng."
                    : hasPaid && shipment.syncStatus !== "SYNCED"
                      ? shipment.syncStatus === "BLOCKED"
                        ? "Đã thanh toán. Vận đơn cần được hỗ trợ để tiếp nhận."
                        : "Đã thanh toán. Vận đơn đang chờ tiếp nhận."
                      : undefined
                }
              />
            </div>
            {!detail.error && data && account && (
              <ShipmentGpsCard key={`${account.id}:${id}`} id={id} detail={data} />
            )}
            <div className={styles.columns}>
              <div className={styles.leftColumn}>
                <Section title="Thông tin vận đơn" icon={<Package />}>
                  <div className={styles.detailGrid}>
                    <Row label="Mã vận đơn" value={shipment.trackingCode} />
                    <Row
                      label="Hình thức gửi"
                      value={<StatusBadge value={shipment.pickupMethod} />}
                    />
                    {shipment.pickupMethod === "DROP_OFF" && (
                      <Row
                        label="Bưu cục gửi"
                        value={
                          dropOff?.name ?? (shipment.dropOffWarehouseId
                            ? `ID ${shipment.dropOffWarehouseId} · Chưa có tên bưu cục`
                            : "Chưa có dữ liệu")
                        }
                      />
                    )}
                    <Row
                      label="Kiện hàng"
                      value={`${shipment.parcel.weightKg} kg · ${shipment.parcel.lengthCm} × ${shipment.parcel.widthCm} × ${shipment.parcel.heightCm} cm`}
                    />
                    <Row label="Ghi chú" value={shipment.note || "—"} />
                  </div>
                </Section>
                <div className={styles.contactGrid}>
                  <ContactCard label="Người gửi" contact={shipment.sender} />
                  <ContactCard
                    label="Người nhận"
                    contact={shipment.recipient}
                  />
                </div>
                <LocationOverviewMap label="Bản đồ điểm gửi và nhận" pins={[
                  { label: "Người gửi", latitude: shipment.sender.latitude, longitude: shipment.sender.longitude, color: "blue" },
                  ...(dropOff ? [{ label: dropOff.name, latitude: dropOff.latitude, longitude: dropOff.longitude, color: "orange" as const }] : []),
                  { label: "Người nhận", latitude: shipment.recipient.latitude, longitude: shipment.recipient.longitude, color: "green" },
                ]} />
                <Section title="Hàng hóa trong kiện" icon={<Package />}>
                  <div className={styles.tableWrap}>
                    <table className={styles.goodsTable}>
                      <thead>
                        <tr>
                          <th>Hàng hóa</th>
                          <th>Loại hàng</th>
                          <th>Số lượng</th>
                          <th>Tổng giá trị dòng</th>
                          <th>Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shipment.items.map((item) => (
                          <tr key={item.itemId}>
                            <td>
                              <strong>{item.name}</strong>
                            </td>
                            <td>{item.category}</td>
                            <td>{item.quantity}</td>
                            <td>{money(item.declaredValue)}</td>
                            <td>{item.note || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <td colSpan={4}>Tổng giá trị khai báo</td>
                          <td>{money(declaredTotal(shipment.items))}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                  <div className={styles.mobileGoods}>
                    {shipment.items.map((item) => (
                      <article key={item.itemId}>
                        <strong>{item.name}</strong>
                        <span>
                          {item.category} · Số lượng: {item.quantity}
                        </span>
                        <b>{money(item.declaredValue)}</b>
                        {item.note && <small>{item.note}</small>}
                      </article>
                    ))}
                    <div className={styles.mobileGoodsTotal}>
                      <span>Tổng giá trị khai báo</span>
                      <strong>{money(declaredTotal(shipment.items))}</strong>
                    </div>
                  </div>
                </Section>
                <Section title="Yêu cầu hủy vận đơn" icon={<Info />}>
                  <div className={styles.detailGrid}>
                    <Row
                      label="Trạng thái"
                      value={
                        <StatusBadge value={shipment.cancellationStatus} />
                      }
                    />
                    <p className={styles.cardIntro}>
                      {cancellationMessage(shipment.cancellationStatus)}
                    </p>
                    {shipment.cancelReason && (
                      <Row label="Lý do hủy" value={shipment.cancelReason} />
                    )}
                    <Row
                      label="Xác nhận hủy lúc"
                      value={dateTime(shipment.cancelledAt)}
                    />
                  </div>
                </Section>
                <div className={styles.infoNote}>
                  <Info />
                  <p>
                    Hoàn tiền có trạng thái riêng. Chưa có xác nhận luồng tự
                    hoàn tiền đang hoạt động.{" "}
                    <Link to="/dashboard/refunds">Xem lịch sử hoàn tiền</Link>.
                  </p>
                </div>
              </div>
              <div className={styles.rightColumn}>
                <Section
                  title="Hành trình vận chuyển"
                  icon={<Truck />}
                  timeline
                >
                  <p className={styles.cardIntro}>
                    Chỉ hiển thị sự kiện, thời điểm và khu vực do dịch vụ vận
                    chuyển cung cấp.
                  </p>
                  {tracking.availability !== "AVAILABLE" ? (
                    <div className={styles.stateBox}>
                      <span className={styles.stateIcon}>
                        <Truck />
                      </span>
                      <strong>
                        {tracking.availability === "NOT_READY"
                          ? "Chưa sẵn sàng theo dõi"
                          : "Chưa tải được hành trình"}
                      </strong>
                      <span>
                        {tracking.availability === "NOT_READY"
                          ? "Thông tin theo dõi sẽ hiển thị khi vận đơn được tiếp nhận."
                          : "Dữ liệu vận đơn vẫn được giữ. Hãy làm mới để kiểm tra lại."}
                      </span>
                    </div>
                  ) : tracking.events.length === 0 ? (
                    <div className={styles.stateBox}>
                      <strong>Chưa có sự kiện vận chuyển</strong>
                      <span>
                        Dịch vụ vận chuyển đã phản hồi nhưng chưa cung cấp lịch
                        sử.
                      </span>
                    </div>
                  ) : (
                    <ol className={styles.timeline}>
                      {[...tracking.events]
                        .sort(
                          (a, b) =>
                            new Date(b.occurredAt).getTime() -
                            new Date(a.occurredAt).getTime(),
                        )
                        .map((event, index) => (
                          <li
                            key={`${event.occurredAt}:${event.sourceStatus}:${index}`}
                            className={`${styles.timelineItem} ${index === 0 ? styles.timelineLatest : ""}`}
                          >
                            <span className={styles.timelineRail}>
                              <span className={styles.timelineMarker}>
                                <MapPin />
                              </span>
                            </span>
                            <div className={styles.timelineBody}>
                              <div className={styles.timelineTitleLine}>
                                <strong><StatusBadge value={event.sourceStatus} /></strong>
                              </div>
                              <time dateTime={event.occurredAt}>
                                {dateTime(event.occurredAt)}
                              </time>
                              {event.area && (
                                <span className={styles.timelineLocation}>
                                  <MapPin />
                                  {event.area}
                                </span>
                              )}
                            </div>
                          </li>
                        ))}
                    </ol>
                  )}
                </Section>
                <Section title="Thông tin thanh toán" icon={<CreditCard />}>
                  <div className={styles.paymentAmount}>
                    <span>Phí vận chuyển</span>
                    <strong>{money(shipment.shippingFee)}</strong>
                  </div>
                  <div className={styles.detailGrid}>
                    <Row label="Người trả cước" value={shippingPayerLabel(shipment.shippingPayer)} />
                    <Row label="Tiền thu hộ (COD)" value={money(shipment.codAmount ?? 0)} />
                    <Row
                      label="Tổng tiền thu người nhận"
                      value={money(shipment.recipientCollectAmount ??
                        recipientCollectTotal(shipment.shippingFee, shipment.shippingPayer, shipment.codAmount))}
                    />
                    <Row
                      label="Phương thức"
                      value={<StatusBadge value={shipment.paymentMethod} />}
                    />
                    {hasPaid && (
                      <Row
                        label="Đã xác nhận"
                        value={<StatusBadge value="PAID" />}
                      />
                    )}
                  </div>
                  <AsyncState
                    loading={payments.isLoading}
                    error={payments.error}
                    onRetry={() => payments.refetch()}
                    empty={Boolean(
                      payments.data && payments.data.items.length === 0,
                    )}
                    message="Chưa có giao dịch thanh toán được ghi nhận."
                  >
                    <div className={styles.detailGrid}>
                      {payments.data?.items.map((attempt) => (
                        <article
                          key={attempt.paymentId}
                          className={styles.outcomeBox}
                        >
                          <Row
                            label="Mã giao dịch"
                            value={
                              attempt.transactionRef || "Chưa được cung cấp"
                            }
                          />
                          <Row
                            label="Trạng thái"
                            value={
                              <StatusBadge value={attempt.paymentStatus} />
                            }
                          />
                          <Row label="Số tiền" value={money(attempt.amount)} />
                          <Row
                            label="Tạo lúc"
                            value={dateTime(attempt.createdAt)}
                          />
                          {attempt.paidAt && (
                            <Row
                              label="Thanh toán lúc"
                              value={dateTime(attempt.paidAt)}
                            />
                          )}
                          {safeId(attempt.paymentId) &&
                          safeId(attempt.shipmentId) &&
                          attempt.shipmentId === id ? (
                            <Link
                              to={`/dashboard/payments?shipmentId=${shipment.shipmentId}&paymentId=${attempt.paymentId}`}
                            >
                              Xem giao dịch
                            </Link>
                          ) : (
                            <span>Định danh giao dịch không hợp lệ.</span>
                          )}
                        </article>
                      ))}
                    </div>
                  </AsyncState>
                  {[paid.error, pending.error, unknown.error].map(
                    (error, index) =>
                      error ? (
                        <p key={index} role="alert">
                          {errorMessage(error)}
                        </p>
                      ) : null,
                  )}
                  {payments.data && payments.data.totalPages > 1 && (
                    <div className={styles.headingMeta}>
                      <Button
                        variant="outline"
                        disabled={paymentPage === 0 || payments.isFetching}
                        onClick={() => setPaymentPage((p) => p - 1)}
                      >
                        Trước
                      </Button>
                      <span>
                        Trang {paymentPage + 1} / {payments.data.totalPages}
                      </span>
                      <Button
                        variant="outline"
                        disabled={
                          paymentPage + 1 >= payments.data.totalPages ||
                          payments.isFetching
                        }
                        onClick={() => setPaymentPage((p) => p + 1)}
                      >
                        Sau
                      </Button>
                    </div>
                  )}
                  {canPay && (
                    <Button
                      className={styles.retryButton}
                      disabled={paying || Boolean(paymentError)}
                      onClick={pay}
                    >
                      <CreditCard />
                      {paying
                        ? "Đang chuyển đến VNPay…"
                        : "Thanh toán qua VNPay"}
                    </Button>
                  )}
                  {paymentError && (
                    <p role="alert">
                      {paymentError}{" "}
                      <Link to="/dashboard/payments">
                        Mở lịch sử thanh toán
                      </Link>
                    </p>
                  )}
                  {shipment.paymentMethod === "CASH" && (
                    <p className={styles.cardIntro}>
                      Tiền mặt chỉ được xác nhận bởi nhân viên. Không có giao
                      dịch không đồng nghĩa đã thu tiền.
                    </p>
                  )}
                  <p className={styles.cardIntro}>
                    Hệ thống chỉ tự làm mới trong tối đa 2 phút khi có xử lý
                    đang chờ. Sau đó, dùng nút Làm mới để kiểm tra kết quả.
                  </p>
                </Section>
                <Section title="Kết quả giao hàng" icon={<Package />}>
                  <div className={styles.stateBox}>
                    <strong>Chưa có dữ liệu kết quả giao hàng</strong>
                    <span>
                      Kết quả sẽ hiển thị khi nhân viên giao hàng cập nhật.
                    </span>
                  </div>
                </Section>
              </div>
            </div>
            <CancelShipmentDialog
              shipmentId={shipment.shipmentId}
              trackingCode={shipment.trackingCode}
              status={shipment.cancellationStatus}
              open={cancelOpen && !cancellationBlocked}
              onRequested={() => {
                started.current = Date.now();
              }}
              onClose={() => setCancelOpen(false)}
            />
          </>
        )}
      </AsyncState>
    </main>
  );
}
function Section({
  title,
  icon,
  children,
  timeline = false,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
  timeline?: boolean;
}) {
  return (
    <Card className={`${styles.card} ${timeline ? styles.timelineCard : ""}`}>
      <CardHeader className={styles.cardHeader}>
        <span className={styles.sectionIcon}>{icon}</span>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className={styles.cardContent}>{children}</CardContent>
    </Card>
  );
}
function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className={styles.detailRow}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
function ContactCard({ label, contact }: { label: string; contact: Contact }) {
  return (
    <Section title={label} icon={<UserRound />}>
      <div className={styles.contactIdentity}>
        <div>
          <strong>{contact.name}</strong>
          <span>{contact.phone}</span>
        </div>
      </div>
      <div className={styles.address}>
        <MapPin />
        {contact.address}
      </div>
      {contact.addressNote && <Row label="Ghi chú địa chỉ chi tiết" value={contact.addressNote} />}
    </Section>
  );
}
function StatusCard({
  icon,
  label,
  value,
  note,
  shipmentSync,
}: {
  icon: ReactNode;
  label: string;
  value: string | null;
  note?: string;
  shipmentSync?: boolean;
}) {
  return (
    <article className={styles.statusCard}>
      <span className={styles.statusIcon}>{icon}</span>
      <div>
        <span>{label}</span>
        {value ? (
          <StatusBadge value={value} shipmentSync={shipmentSync} />
        ) : (
          <span>Chưa có dữ liệu</span>
        )}
      </div>
      {note && <small>{note}</small>}
    </article>
  );
}
