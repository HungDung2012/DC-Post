import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import { shipment } from "./fixtures/shipment-receipt.mjs";
import { receiptQr, receiptPdf, receiptFilename } from "../../client/src/features/shipments/receipt.ts";

const require = createRequire(new URL("../../client/package.json", import.meta.url));
const { PNG } = require("pngjs");
const jsQR = require("jsqr");
const { getDocument } = await import(new URL("../../client/node_modules/pdfjs-dist/legacy/build/pdf.mjs", import.meta.url));

async function pdfText(value) {
  const qr = await receiptQr(value.trackingCode);
  const blob = await receiptPdf(value, qr);
  assert.equal(blob.type, "application/pdf");
  const buffer = new Uint8Array(await blob.arrayBuffer());
  assert.equal(new TextDecoder().decode(buffer.slice(0, 5)), "%PDF-");
  const pdf = await getDocument({ data: buffer, useSystemFonts: false }).promise;
  try {
    const pages = [];
    for (let page = 1; page <= pdf.numPages; page++) {
      const content = await (await pdf.getPage(page)).getTextContent();
      pages.push(content.items.map((item) => item.str).join(" ").replace(/\s+/g, " ").trim());
    }
    return pages;
  } finally {
    await pdf.destroy();
  }
}

test("QR giải mã thành chính xác mã vận đơn, không phải URL", async () => {
  for (const code of [shipment.trackingCode, "DC-001/ABC+xyz", "DCPOST-00000000000000000001"]) {
    const url = await receiptQr(code);
    const png = PNG.sync.read(Buffer.from(url.split(",")[1], "base64"));
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    assert.equal(decoded?.data, code);
  }
});

test("PDF giữ dấu tiếng Việt, liên hệ, thời gian Việt Nam và tổng phí đã lưu", async () => {
  const text = (await pdfText(shipment)).join(" ");
  for (const value of ["PHIẾU GỬI HÀNG", shipment.trackingCode, shipment.sender.name, shipment.sender.phone,
    shipment.sender.address, shipment.recipient.name, shipment.recipient.phone, shipment.recipient.address,
    "Sách tiếng Việt", "Áo dài", "Tránh ẩm", shipment.note]) {
    assert.ok(text.includes(value), `PDF thiếu: ${value}`);
  }
  assert.match(text, /08:30/);
  assert.match(text, /Tổng phí vận chuyển\s+25\.000\s*₫/);
  assert.match(text, /Tổng giá trị khai báo\s+500\.000\s*₫/);
  assert.doesNotMatch(text, /1\.300\.000|Đã thanh toán/);
});

test("phiếu đơn đã hủy và gửi bưu cục hiển thị đúng trạng thái", async () => {
  const text = (await pdfText({ ...shipment, cancellationStatus: "CONFIRMED", pickupMethod: "DROP_OFF",
    dropOffWarehouseId: 15, paymentMethod: "VNPAY" })).join(" ");
  assert.match(text, /ĐÃ HỦY/);
  assert.match(text, /Bưu cục gửi: 15/);
  assert.match(text, /VNPay/);
  assert.doesNotMatch(text, /Đã thanh toán/);
});

test("PDF ghi người trả cước và phân biệt phí vận chuyển, COD và tổng thu", async () => {
  const text = (await pdfText({
    ...shipment, shippingPayer: "RECIPIENT", codAmount: "150000", recipientCollectAmount: "175000",
  })).join(" ");
  assert.match(text, /Người trả cước\s+Người nhận/);
  assert.match(text, /Tiền thu hộ \(COD\)\s+150\.000\s*₫/);
  assert.match(text, /Tổng tiền thu người nhận\s+175\.000\s*₫/);
});

test("PDF phân trang, lặp tiêu đề và giữ đủ hàng, ghi chú dài", async () => {
  const items = Array.from({ length: 55 }, (_, i) => ({ ...shipment.items[0], itemId: i + 1,
    name: `Hàng số ${i + 1}`, note: "Gói cẩn thận. ".repeat(14) }));
  const pages = await pdfText({ ...shipment, items,
    sender: { ...shipment.sender, address: "Địa chỉ Nguyễn Văn Cừ, ".repeat(20) },
    note: "Ghi chú đóng gói. ".repeat(400) + "KẾT THÚC GHI CHÚ" });
  assert.ok(pages.length > 2);
  const text = pages.join(" ");
  for (let i = 1; i <= items.length; i++) assert.ok(text.includes(`Hàng số ${i}`));
  assert.ok(text.includes("KẾT THÚC GHI CHÚ"));
  assert.ok(pages.filter((page) => page.includes("Tên hàng")).length > 1);
});

test("tên PDF an toàn, giữ mã thông thường và không cho đường dẫn/ký tự điều khiển", () => {
  assert.equal(receiptFilename(shipment.trackingCode), `phieu-gui-hang-${shipment.trackingCode}.pdf`);
  assert.match(receiptFilename("../../DC/42\n"), /^phieu-gui-hang-[A-Za-z0-9_-]+\.pdf$/);
});

test("ghi chú mặt hàng nhiều dòng được chia trang mà không mất nội dung cuối", async () => {
  const pages = await pdfText({ ...shipment, items: [{ ...shipment.items[0], note: "x\n".repeat(240) + "ENDNOTE" }] });
  assert.ok(pages.length > 1);
  assert.ok(pages.join(" ").includes("ENDNOTE"));
});
