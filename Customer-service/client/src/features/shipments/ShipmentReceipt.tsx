import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, FileText, LoaderCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncState } from "@/components/shared/AsyncState";
import { money } from "@/lib/format";
import { getShipment } from "./api";
import { receiptFilename, receiptInfo, receiptPdf, receiptQr } from "./receipt";
import type { ReceiptShipment } from "./receipt";
import styles from "./shipment-receipt.module.css";

export function CreatedShipmentReceipt({ id, accountId }: { id: number; accountId: number }) {
  const detail = useQuery({
    queryKey: ["shipment", accountId, id],
    queryFn: ({ signal }) => getShipment(id, signal),
    retry: false,
  });
  return (
    <div className={styles.created}>
      <AsyncState loading={detail.isPending} error={detail.error} onRetry={() => void detail.refetch()}>
        {detail.data && <ShipmentReceipt shipment={detail.data.shipment} />}
      </AsyncState>
    </div>
  );
}

export function ShipmentReceipt({ shipment }: { shipment: ReceiptShipment }) {
  const [qr, setQr] = useState({ code: "", url: "", error: "" });
  const [qrAttempt, setQrAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  const working = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    void receiptQr(shipment.trackingCode).then(
      (url) => { if (active) setQr({ code: shipment.trackingCode, url, error: "" }); },
      () => { if (active) setQr({ code: shipment.trackingCode, url: "", error: "Chưa tạo được QR. Vui lòng thử lại." }); },
    );
    return () => { active = false; };
  }, [shipment.trackingCode, qrAttempt]);
  const qrUrl = qr.code === shipment.trackingCode ? qr.url : "";
  const info = receiptInfo(shipment);

  async function exportPdf(action: "download" | "open") {
    if (!qrUrl || working.current) return;
    setExportError("");
    // Reserve the tab during the click so asynchronous font/PDF loading won't trigger popup blocking.
    const tab = action === "open" ? window.open("", "_blank") : null;
    if (action === "open" && !tab) {
      setExportError("Cho phép mở tab mới để xem và in PDF, hoặc chọn Tải PDF.");
      return;
    }
    if (tab) {
      tab.opener = null;
      tab.document.title = "Đang tạo phiếu gửi hàng";
      tab.document.body.textContent = "Đang tạo PDF, vui lòng đợi…";
    }
    working.current = true;
    setBusy(true);
    try {
      const blob = await receiptPdf(shipment, qrUrl);
      if (!mounted.current) { tab?.close(); return; }
      if (tab?.closed) throw new Error("PDF tab closed");
      const url = URL.createObjectURL(blob);
      // The viewer reads the full blob immediately; release it after downloads/viewer navigation settle.
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (tab) {
        tab.location.replace(url);
      } else {
        const link = document.createElement("a");
        link.href = url;
        link.download = receiptFilename(shipment.trackingCode);
        document.body.append(link);
        link.click();
        link.remove();
      }
    } catch {
      tab?.close();
      if (mounted.current) setExportError("Chưa tạo được PDF. Vui lòng thử lại.");
    } finally {
      working.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section className={styles.receipt} aria-label="Phiếu gửi hàng">
      <div className={styles.toolbar}>
        <div><FileText aria-hidden="true" /><strong>Phiếu gửi hàng</strong></div>
        <div className={styles.actions}>
          <Button type="button" variant="outline" disabled={!qrUrl || busy} onClick={() => void exportPdf("open")}>
            <Printer /> Mở PDF / In
          </Button>
          <Button type="button" disabled={!qrUrl || busy} onClick={() => void exportPdf("download")}>
            {busy ? <LoaderCircle className="spin" /> : <Download />} Tải PDF
          </Button>
        </div>
      </div>
      {exportError && <p className={styles.error} role="alert">{exportError}</p>}
      <article className={styles.paper}>
        <header className={styles.header}>
          <div>
            <p className={styles.brand}>ShipFlow <span>· DC POST</span></p>
            <h2>PHIẾU GỬI HÀNG</h2>
            <p className={styles.code}>{shipment.trackingCode}</p>
            <p className={styles.muted}>Ngày tạo: {info.createdAt} (giờ Việt Nam)</p>
            {info.cancellation && <p className={styles.cancelled}>{info.cancellation}</p>}
          </div>
          <div className={styles.qr}>
            {qrUrl ? <img src={qrUrl} width={128} height={128} alt={`QR mã vận đơn ${shipment.trackingCode}`} />
              : qr.error && qr.code === shipment.trackingCode ? <div role="alert">
                <p>{qr.error}</p><button type="button" onClick={() => setQrAttempt((value) => value + 1)}>Thử tạo QR lại</button>
              </div> : <p role="status">Đang tạo QR…</p>}
            <span>Quét để đọc mã vận đơn</span>
          </div>
        </header>
        <div className={styles.contacts}>
          {(["sender", "recipient"] as const).map((kind) => (
            <div key={kind}>
              <h3>{kind === "sender" ? "NGƯỜI GỬI" : "NGƯỜI NHẬN"}</h3>
              <p><strong>{shipment[kind].name}</strong></p>
              <p>{shipment[kind].phone}</p>
              <p>{shipment[kind].address}</p>
            </div>
          ))}
        </div>
        <div className={styles.parcel}>
          <h3>THÔNG TIN KIỆN HÀNG</h3>
          <p>Khối lượng: {shipment.parcel.weightKg} kg · Kích thước: {shipment.parcel.lengthCm} × {shipment.parcel.widthCm} × {shipment.parcel.heightCm} cm</p>
          <p>Hình thức gửi: {info.pickup}{shipment.pickupMethod === "DROP_OFF" && shipment.dropOffWarehouseId ? ` · Bưu cục gửi: ${shipment.dropOffWarehouseId}` : ""}</p>
          <p>Hình thức thanh toán: {info.payment}</p>
        </div>
        <table className={styles.items}>
          <thead><tr><th scope="col">Tên hàng</th><th scope="col">SL</th><th scope="col">Giá trị khai báo</th></tr></thead>
          <tbody>{shipment.items.map((item) => <tr key={item.itemId}>
            <td><strong>{item.name}</strong><span>{item.category}</span>{item.note && <span>{item.note}</span>}</td>
            <td>{item.quantity}</td><td>{money(item.declaredValue)}</td>
          </tr>)}</tbody>
        </table>
        <div className={styles.totals}>
          <p><span>Tổng giá trị khai báo</span><span>{info.declaredValue}</span></p>
          <p className={styles.total}><strong>Tổng phí vận chuyển</strong><strong>{info.shippingFee}</strong></p>
          <p><span>Người trả cước</span><span>{info.shippingPayer}</span></p>
          <p><span>Tiền thu hộ (COD)</span><span>{info.codAmount}</span></p>
          <p className={styles.total}><strong>Tổng tiền thu người nhận</strong><strong>{info.recipientCollectAmount}</strong></p>
          <small>Giá trị khai báo không cộng vào phí vận chuyển.</small>
        </div>
        {shipment.note && <div className={styles.note}><h3>GHI CHÚ</h3><p>{shipment.note}</p></div>}
        <p className={styles.footer}>Phiếu gửi hàng không thay thế hóa đơn thuế hoặc xác nhận thanh toán.</p>
      </article>
    </section>
  );
}
