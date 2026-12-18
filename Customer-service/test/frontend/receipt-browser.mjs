import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { detail, shipment } from "./fixtures/shipment-receipt.mjs";

const require = createRequire(new URL("../../client/package.json", import.meta.url));
const { chromium } = require("playwright");
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
const browser = await chromium.launch({ executablePath, headless: true });
const baseURL = process.env.RECEIPT_TEST_URL || "http://127.0.0.1:5174";
const errors = [];
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  let failDetail = false;
  await context.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/csrf") return route.fulfill({ json: { token: "test-csrf" } });
    if (path === "/api/v1/auth/refresh") return route.fulfill({ json: {
      accessToken: "test-token", expiresAt: "2099-12-07T12:00:00Z",
      account: { id: 1, fullName: "Khách thử nghiệm", email: "test@example.test", phone: "0901234567", roles: ["CUSTOMER"] },
    } });
    if (path === "/api/v1/customer/shipments/42") return failDetail
      ? route.fulfill({ status: 503, json: { detail: "Tạm thời không tải được phiếu" } })
      : route.fulfill({ json: detail });
    if (path === "/api/v1/customer/quotes") return route.fulfill({ json: { amount: Number(shipment.shippingFee), currency: "VND" } });
    if (path === "/api/v1/customer/shipments" && route.request().method() === "POST") return route.fulfill({ status: 201, json: shipment });
    if (path.endsWith("/profile")) return route.fulfill({ json: { ...shipment.sender, fullName: shipment.sender.name,
      phone: shipment.sender.phone, address: shipment.sender.address } });
    return route.fulfill({ status: 404, json: { detail: "Unexpected mock request: " + path } });
  });

  await page.goto(`${baseURL}/dashboard/shipments/42`);
  await page.getByRole("button", { name: "Xem phiếu gửi hàng" }).click({ timeout: 7000 });
  const receipt = page.getByRole("region", { name: "Phiếu gửi hàng" });
  await receipt.getByRole("img", { name: `QR mã vận đơn ${shipment.trackingCode}` }).waitFor();
  assert.ok((await receipt.innerText()).includes(shipment.sender.address));
  assert.ok((await receipt.innerText()).includes(shipment.recipient.name));
  const downloadEvent = page.waitForEvent("download");
  await receipt.getByRole("button", { name: "Tải PDF" }).click();
  const download = await downloadEvent;
  assert.equal(download.suggestedFilename(), `phieu-gui-hang-${shipment.trackingCode}.pdf`);
  assert.equal(await download.failure(), null);
  console.log("PASS: saved receipt, QR and PDF download");

  // Capture the target instead of depending on headless Chromium's native PDF viewer.
  await page.evaluate(() => {
    window.open = () => ({
      opener: null, closed: false,
      document: { title: "", body: { textContent: "" } },
      location: { replace: (value) => { window.__receiptPrintURL = value; } },
      close() { this.closed = true; },
    });
  });
  await receipt.getByRole("button", { name: "Mở PDF / In" }).click();
  await page.waitForFunction(() => window.__receiptPrintURL?.startsWith("blob:"));
  assert.equal(await page.evaluate(async () => (await fetch(window.__receiptPrintURL)).headers.get("content-type")), "application/pdf");
  await page.evaluate(() => { window.open = () => null; });
  await receipt.getByRole("button", { name: "Mở PDF / In" }).click();
  await receipt.getByRole("alert").filter({ hasText: "Cho phép mở tab mới" }).waitFor();
  console.log("PASS: print PDF target and popup-blocked feedback");

  await page.setViewportSize({ width: 390, height: 844 });
  const longDetail = { ...detail, shipment: { ...shipment,
    sender: { ...shipment.sender, address: "Địa chỉ rất dài Nguyễn Văn Cừ, ".repeat(16) },
    note: "<script>alert('test')</script> " + "Ghi chú dài. ".repeat(100),
  } };
  await context.route("**/api/v1/customer/shipments/42", (route) => route.fulfill({ json: longDetail }));
  await page.reload();
  await page.getByRole("button", { name: "Xem phiếu gửi hàng" }).click();
  await receipt.getByRole("img", { name: `QR mã vận đơn ${shipment.trackingCode}` }).waitFor();
  assert.ok((await receipt.innerText()).includes("<script>alert('test')</script>"));
  assert.equal(await receipt.locator("script").count(), 0);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  await context.unroute("**/api/v1/customer/shipments/42");
  console.log("PASS: mobile layout, long text and escaped user content");

  if (process.env.RECEIPT_SCREENSHOTS) {
    const output = join(tmpdir(), "dcpost-receipt-mobile.png");
    await receipt.screenshot({ path: output });
    console.log("Mobile screenshot: " + output);
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(`${baseURL}/dashboard/shipments/create`);
  await page.locator('[name="sender.name"]').fill(shipment.sender.name);
  await page.locator('[name="sender.phone"]').fill(shipment.sender.phone);
  await page.locator('[name="sender.address"]').fill(shipment.sender.address);
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await page.locator('[name="recipient.name"]').fill("Người nhận từ biểu mẫu");
  await page.locator('[name="recipient.phone"]').fill(shipment.recipient.phone);
  await page.locator('[name="recipient.address"]').fill(shipment.recipient.address);
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  for (const [field, value] of Object.entries(shipment.parcel)) {
    await page.locator(`[name="parcel.${field}"]`).fill(String(value));
  }
  for (const field of ["name", "category", "quantity", "declaredValue"]) {
    await page.locator(`[name="items.0.${field}"]`).fill(String(shipment.items[0][field]));
  }
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await page.getByRole("checkbox", { name: /Tôi xác nhận thông tin vận đơn/ }).check();
  failDetail = true;
  await page.getByRole("button", { name: "Xác nhận tạo vận đơn", exact: true }).click();
  await page.getByRole("button", { name: "Xem chi tiết vận đơn", exact: true }).waitFor();
  await page.getByText("Tạm thời không tải được phiếu", { exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Xem chi tiết vận đơn", exact: true }).count(), 1);
  failDetail = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await receipt.getByRole("img", { name: `QR mã vận đơn ${shipment.trackingCode}` }).waitFor();
  assert.ok((await receipt.innerText()).includes(shipment.recipient.name));
  assert.ok(!(await receipt.innerText()).includes("Người nhận từ biểu mẫu"));
  const afterCreateDownload = page.waitForEvent("download");
  await receipt.getByRole("button", { name: "Tải PDF" }).click();
  assert.equal((await afterCreateDownload).suggestedFilename(), `phieu-gui-hang-${shipment.trackingCode}.pdf`);
  if (process.env.RECEIPT_SCREENSHOTS) {
    const output = join(tmpdir(), "dcpost-receipt-desktop.png");
    await receipt.screenshot({ path: output });
    console.log("Desktop screenshot: " + output);
  }
  console.log("PASS: creation success survives receipt fetch failure; retry uses saved data and downloads PDF");
  assert.deepEqual(errors, []);
  console.log("Receipt browser checks passed");
} finally {
  await browser.close();
}
