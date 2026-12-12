export type Decimal = number | string;
export type PaymentMethod = "CASH" | "VNPAY";
export type ShippingPayer = "SENDER" | "RECIPIENT";
export type GpsAvailability =
  | "AVAILABLE" | "STALE" | "NOT_SYNCED" | "NOT_ASSIGNED"
  | "NOT_IN_TRANSIT" | "NO_LOCATION" | "COMPLETED" | "UNAVAILABLE";
export interface GpsLocation {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  recordedAt: string;
  receivedAt: string;
}
export interface ShipmentGps {
  availability: GpsAvailability;
  sourceStatus: string | null;
  location: GpsLocation | null;
}
export type PickupMethod = "HOME_PICKUP" | "DROP_OFF";
export type CancellationStatus =
  | "NONE"
  | "REQUESTED"
  | "UNKNOWN"
  | "CONFIRMED"
  | "REJECTED";
export type SyncStatus =
  | "WAITING_PAYMENT"
  | "PENDING"
  | "PROCESSING"
  | "SYNCED"
  | "UNKNOWN"
  | "BLOCKED"
  | "CANCELLED";
export interface Contact {
  name: string;
  phone: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
  addressNote?: string | null;
}
export interface Parcel {
  weightKg: Decimal;
  lengthCm: Decimal;
  widthCm: Decimal;
  heightCm: Decimal;
}
export interface ShipmentItem {
  name: string;
  category: string;
  quantity: number;
  declaredValue: Decimal;
  note?: string | null;
}
export interface CreateShipmentRequest {
  sender: Contact;
  recipient: Contact;
  parcel: Parcel;
  items: ShipmentItem[];
  pickupMethod: PickupMethod;
  dropOffWarehouseId?: number | null;
  paymentMethod: PaymentMethod;
  shippingPayer: ShippingPayer;
  codAmount: Decimal;
  confirmedFee: Decimal;
  note?: string;
}
interface ShipmentAmounts {
  shippingPayer?: ShippingPayer;
  codAmount?: Decimal;
  recipientCollectAmount?: Decimal;
}
export interface ShipmentCreated extends ShipmentAmounts {
  shipmentId: number;
  trackingCode: string;
  shippingFee: Decimal;
  paymentMethod: PaymentMethod;
  syncStatus: SyncStatus;
}
export interface ShipmentSummary extends ShipmentAmounts {
  shipmentId: number;
  trackingCode: string;
  recipientName: string;
  recipientPhone: string;
  shippingFee: Decimal;
  paymentMethod: PaymentMethod;
  pickupMethod: PickupMethod;
  syncStatus: SyncStatus;
  cancellationStatus: CancellationStatus;
  createdAt: string;
}
export interface ShipmentList {
  items: ShipmentSummary[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  capabilities: {
    paymentMethodFilter: boolean;
    paymentStatusFilter: boolean;
    shippingStatusFilter: boolean;
  };
}
export interface ShipmentFilters {
  page: number;
  size: number;
  q?: string;
  paymentMethod?: PaymentMethod;
  syncStatus?: SyncStatus;
  createdFrom?: string;
  createdBefore?: string;
}
export interface ShipmentSnapshot extends ShipmentAmounts {
  shipmentId: number;
  trackingCode: string;
  sender: Contact;
  recipient: Contact;
  parcel: Parcel;
  items: (ShipmentItem & { itemId: number })[];
  shippingFee: Decimal;
  paymentMethod: PaymentMethod;
  pickupMethod: PickupMethod;
  dropOffWarehouseId: number | null;
  creationChannel: "ONLINE" | "COUNTER";
  note: string | null;
  createdAt: string;
  syncStatus: SyncStatus;
  cancellationStatus: CancellationStatus;
  cancelReason: string | null;
  cancelledAt: string | null;
}
export interface ShipmentDetail {
  shipment: ShipmentSnapshot;
  tracking: {
    availability: "NOT_READY" | "AVAILABLE" | "UNAVAILABLE";
    sourceStatus: string | null;
    updatedAt: string | null;
    events: { sourceStatus: string; occurredAt: string; area: string | null }[];
    errorCode: string | null;
  };
}
export interface CancellationResponse {
  shipmentId: number;
  cancellationStatus: CancellationStatus;
  cancellationSource: "LOCAL" | "EXTERNAL";
  syncStatus: SyncStatus;
  reason: string | null;
  cancelledAt: string | null;
}
export interface FeeQuote {
  amount: Decimal;
  currency: string;
  receivedAt: string;
}
