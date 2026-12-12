import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { ShipmentDetail } from "./types";
import { declaredTotal } from "./schemas.ts";
import { recipientCollectTotal, shippingPayerLabel } from "./workflow.ts";

export type ReceiptShipment = ShipmentDetail["shipment"];

const currency = (value: string | number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(Number(value));

export function receiptInfo(shipment: ReceiptShipment) {
  return {
    createdAt: new Intl.DateTimeFormat("vi-VN", {
      dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
    }).format(new Date(shipment.createdAt)),
    shippingFee: currency(shipment.shippingFee),
    shippingPayer: shippingPayerLabel(shipment.shippingPayer),
    codAmount: currency(shipment.codAmount ?? 0),
    recipientCollectAmount: currency(shipment.recipientCollectAmount ??
      recipientCollectTotal(shipment.shippingFee, shipment.shippingPayer, shipment.codAmount)),
    declaredValue: currency(declaredTotal(shipment.items)),
    payment: shipment.paymentMethod === "VNPAY" ? "VNPay" : "Tiền mặt",
    pickup: shipment.pickupMethod === "DROP_OFF" ? "Gửi tại bưu cục" : "Lấy hàng tận nơi",
    cancellation: shipment.cancellationStatus === "CONFIRMED"
      ? "ĐÃ HỦY"
      : shipment.cancellationStatus === "NONE" ? "" : "Có yêu cầu hủy — xem chi tiết vận đơn",
  };
}

export async function receiptQr(trackingCode: string): Promise<string> {
  const { default: QRCode } = await import("qrcode");
  return QRCode.toDataURL(trackingCode, {
    type: "image/png", errorCorrectionLevel: "M", width: 256, margin: 4,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

export function receiptFilename(trackingCode: string) {
  const code = trackingCode.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100) || "van-don";
  return `phieu-gui-hang-${code}.pdf`;
}

export function receiptDocument(shipment: ReceiptShipment, qr: string): TDocumentDefinitions {
  const info = receiptInfo(shipment);
  const contact = (title: string, value: ReceiptShipment["sender"]): Content => ({
    stack: [
      { text: title, style: "section" },
      { text: value.name, bold: true, margin: [0, 5, 0, 3] },
      { text: value.phone, margin: [0, 0, 0, 3] },
      { text: value.address },
    ],
  });
  return {
    pageSize: "A4", pageMargins: [36, 32, 36, 42],
    info: { title: `Phiếu gửi hàng ${shipment.trackingCode}`, author: "ShipFlow · DC POST" },
    defaultStyle: { font: "Roboto", fontSize: 10, lineHeight: 1.2, color: "#17243b" },
    styles: {
      title: { fontSize: 21, bold: true, color: "#1e4f9e" },
      section: { fontSize: 10, bold: true, color: "#1e4f9e", margin: [0, 12, 0, 6] },
      muted: { fontSize: 8, color: "#526079" },
      tableHeader: { bold: true, fillColor: "#edf3fc", margin: [0, 5, 0, 5] },
    },
    content: [
      {
        columns: [
          { width: "*", stack: [
            { text: "ShipFlow · DC POST", style: "section", margin: [0, 0, 0, 8] },
            { text: "PHIẾU GỬI HÀNG", style: "title" },
            { text: shipment.trackingCode, bold: true, margin: [0, 10, 0, 4] },
            { text: `Ngày tạo: ${info.createdAt} (giờ Việt Nam)`, style: "muted" },
            ...(info.cancellation ? [{ text: info.cancellation, bold: true, color: "#b42318", margin: [0, 8, 0, 0] } as Content] : []),
          ] },
          { width: 100, stack: [
            { image: qr, width: 100 },
            { text: "Quét để đọc mã vận đơn", style: "muted", alignment: "center" },
          ] },
        ], columnGap: 20,
      },
      { columns: [contact("NGƯỜI GỬI", shipment.sender), contact("NGƯỜI NHẬN", shipment.recipient)], columnGap: 24 },
      { text: "THÔNG TIN KIỆN HÀNG", style: "section" },
      { text: `Khối lượng: ${shipment.parcel.weightKg} kg · Kích thước: ${shipment.parcel.lengthCm} × ${shipment.parcel.widthCm} × ${shipment.parcel.heightCm} cm` },
      { text: `Hình thức gửi: ${info.pickup}`, margin: [0, 4, 0, 0] },
      ...(shipment.pickupMethod === "DROP_OFF" && shipment.dropOffWarehouseId
        ? [{ text: `Bưu cục gửi: ${shipment.dropOffWarehouseId}`, margin: [0, 4, 0, 0] } as Content] : []),
      { text: `Hình thức thanh toán: ${info.payment}`, margin: [0, 4, 0, 12] },
      {
        table: {
          headerRows: 1, widths: ["*", 32, 90],
          body: [
            ["Tên hàng", "SL", "Giá trị khai báo"].map((text) => ({ text, style: "tableHeader" })),
            ...shipment.items.map<TableCell[]>((item) => [
              { stack: [
                { text: item.name, bold: true },
                { text: item.category, style: "muted", margin: [0, 3, 0, 0] },
                ...(item.note ? [{ text: item.note, style: "muted", margin: [0, 3, 0, 0] } as Content] : []),
              ], margin: [0, 4, 0, 4] },
              { text: String(item.quantity), alignment: "center", margin: [0, 4, 0, 4] },
              { text: currency(item.declaredValue), alignment: "right", margin: [0, 4, 0, 4] },
            ]),
          ],
        }, layout: "lightHorizontalLines",
      },
      {
        table: { widths: ["*", "auto"], body: [
          [{ text: "Tổng giá trị khai báo", style: "muted" }, { text: info.declaredValue, alignment: "right" }],
          [{ text: "Tổng phí vận chuyển", bold: true }, { text: info.shippingFee, bold: true, alignment: "right" }],
          [{ text: "Người trả cước" }, { text: info.shippingPayer, alignment: "right" }],
          [{ text: "Tiền thu hộ (COD)" }, { text: info.codAmount, alignment: "right" }],
          [{ text: "Tổng tiền thu người nhận", bold: true }, { text: info.recipientCollectAmount, bold: true, alignment: "right" }],
        ] }, layout: "noBorders", margin: [0, 12, 0, 8],
      },
      { text: "Giá trị khai báo không cộng vào phí vận chuyển.", style: "muted" },
      ...(shipment.note ? [
        { text: "GHI CHÚ", style: "section" } as Content,
        { text: shipment.note } as Content,
      ] : []),
      { text: "Phiếu gửi hàng không thay thế hóa đơn thuế hoặc xác nhận thanh toán.", style: "muted", margin: [0, 16, 0, 0] },
    ],
    footer: (page, pages) => ({
      text: `${shipment.trackingCode} · Trang ${page}/${pages}`, alignment: "center", fontSize: 8, color: "#526079", margin: [36, 12, 36, 0],
    }),
  };
}

export async function receiptPdf(shipment: ReceiptShipment, qr: string): Promise<Blob> {
  const [{ default: pdfMake }, { default: vfs }] = await Promise.all([
    import("pdfmake/build/pdfmake.js"), import("pdfmake/build/vfs_fonts.js"),
  ]);
  // The synchronous stream uses only bundled fonts/images and exposes generation errors.
  return new Promise((resolve, reject) => {
    const doc = pdfMake.createPdf(receiptDocument(shipment, qr), {}, {
      Roboto: { normal: "Roboto-Regular.ttf", bold: "Roboto-Medium.ttf", italics: "Roboto-Italic.ttf", bolditalics: "Roboto-MediumItalic.ttf" },
    // pdfmake 0.2.20 exports the font dictionary directly; its DefinitelyTyped declaration is older.
    }, vfs as unknown as Record<string, string>).getStream();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    doc.on("data", (chunk: Uint8Array) => chunks.push(new Uint8Array(chunk)));
    doc.on("error", reject);
    doc.on("end", () => resolve(new Blob(chunks, { type: "application/pdf" })));
    doc.end();
  });
}
