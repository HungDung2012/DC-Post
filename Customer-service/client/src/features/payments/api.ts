import { http } from "@/lib/http";
import { safeId } from "@/lib/format";
export type PaymentStatus =
  | "PENDING"
  | "UNKNOWN"
  | "PAID"
  | "FAILED"
  | "EXPIRED";
export interface Payment {
  paymentId: number;
  shipmentId: number;
  trackingCode: string;
  amount: number;
  paymentMethod: "CASH" | "VNPAY";
  paymentStatus: PaymentStatus;
  transactionRef: string | null;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  expiresAt: string | null;
}
export interface PaymentPage {
  items: Payment[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
export interface PaymentContext {
  accountId: number;
  paymentId: number;
  shipmentId: number;
}
const contextKey = "shipflow.payment-context";
export function paymentContext(): PaymentContext | null {
  try {
    const value = JSON.parse(
      sessionStorage.getItem(contextKey) || "null",
    ) as PaymentContext | null;
    return value &&
      safeId(value.accountId) &&
      safeId(value.paymentId) &&
      safeId(value.shipmentId)
      ? value
      : null;
  } catch {
    return null;
  }
}
export async function startVnpay(shipmentId: number, accountId: number) {
  if (!safeId(shipmentId) || !safeId(accountId))
    throw new Error("Invalid payment identifiers");
  const { data } = await http.post<{
    paymentId: number;
    paymentUrl: string;
    expiresAt: string;
  }>(`/api/v1/customer/shipments/${shipmentId}/payments/vnpay`);
  if (!safeId(data.paymentId)) throw new Error("Invalid payment identifier");
  const url = new URL(data.paymentUrl);
  if (url.protocol !== "https:") throw new Error("Invalid payment URL");
  try {
    sessionStorage.setItem(
      contextKey,
      JSON.stringify({ accountId, paymentId: data.paymentId, shipmentId }),
    );
  } catch {
    throw new Error(
      "Không lưu được thông tin giao dịch trên trình duyệt. Vui lòng mở giao dịch trong lịch sử thanh toán.",
    );
  }
  window.location.assign(url.href);
}
