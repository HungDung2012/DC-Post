import { z } from "zod";
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Vui lòng nhập thông tin.")
    .max(max, `Tối đa ${max} ký tự.`);
const decimal = (integer: number, fraction: number, positive: boolean) =>
  z
    .string()
    .trim()
    .regex(
      new RegExp(`^\\d{1,${integer}}(?:\\.\\d{1,${fraction}})?$`),
      `Nhập số có tối đa ${integer} chữ số nguyên và ${fraction} số thập phân.`,
    )
    .refine(
      (v) =>
        Number.isFinite(Number(v)) &&
        (positive ? Number(v) > 0 : Number(v) >= 0),
      positive ? "Giá trị phải lớn hơn 0." : "Giá trị không được âm.",
    );
export const contactSchema = z.object({
  name: text(255),
  phone: text(30)
    .transform((v) => {
      let p = v.replace(/[\s()-]/g, "");
      if (p.startsWith("+84")) p = "0" + p.slice(3);
      return p;
    })
    .refine(
      (v) => /^0[0-9]{9,10}$/.test(v),
      "Số điện thoại gồm 10–11 chữ số, bắt đầu bằng 0.",
    ),
  address: text(500),
});
export const shipmentSchema = z.object({
  sender: contactSchema,
  recipient: contactSchema,
  parcel: z.object({
    weightKg: decimal(7, 3, true),
    lengthCm: decimal(8, 2, true),
    widthCm: decimal(8, 2, true),
    heightCm: decimal(8, 2, true),
  }),
  items: z
    .array(
      z.object({
        name: text(255),
        category: text(100),
        quantity: z
          .number()
          .int()
          .positive("Số lượng phải lớn hơn 0.")
          .max(2147483647),
        declaredValue: decimal(13, 2, false),
        note: z.string().max(500),
      }),
    )
    .min(1),
  pickupMethod: z.enum(["HOME_PICKUP", "DROP_OFF"]),
  dropOffWarehouseId: z.number().int().positive().max(2147483647).nullable().optional(),
  paymentMethod: z.enum(["CASH", "VNPAY"]),
  note: z.string().max(16383),
}).superRefine((shipment, context) => {
  if (shipment.pickupMethod === "DROP_OFF" && shipment.dropOffWarehouseId == null) {
    context.addIssue({
      code: "custom",
      path: ["dropOffWarehouseId"],
      message: "Vui lòng chọn bưu cục nhận hàng.",
    });
  }
});
export type ShipmentForm = z.input<typeof shipmentSchema>;
export const emptyShipment: ShipmentForm = {
  sender: { name: "", phone: "", address: "" },
  recipient: { name: "", phone: "", address: "" },
  parcel: { weightKg: "", lengthCm: "", widthCm: "", heightCm: "" },
  items: [
    { name: "", category: "", quantity: 1, declaredValue: "0", note: "" },
  ],
  pickupMethod: "HOME_PICKUP",
  dropOffWarehouseId: null,
  paymentMethod: "CASH",
  note: "",
};
// Values are amounts per line, so quantity must never multiply declaredValue.
export function declaredTotal(items: { declaredValue: string | number }[]) {
  const cents = items.reduce((sum, item) => {
    const [whole, fraction = ""] = String(item.declaredValue).split(".");
    return /^\d+$/.test(whole ?? "") && /^\d{0,2}$/.test(fraction)
      ? sum + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"))
      : sum;
  }, 0n);
  return `${cents / 100n}.${String(cents % 100n).padStart(2, "0")}`;
}
