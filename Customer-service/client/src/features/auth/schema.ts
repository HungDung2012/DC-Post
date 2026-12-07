import { z } from "zod";
export const fullNameSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập họ tên.")
  .max(255, "Tối đa 255 ký tự.");
export const phoneSchema = z
  .string()
  .transform((value) => value.replace(/[\s()-]/g, "").replace(/^\+84/, "0"))
  .pipe(
    z
      .string()
      .regex(
        /^0[0-9]{9,10}$/,
        "Số điện thoại cần 10–11 chữ số, bắt đầu bằng 0.",
      ),
  );
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Email chưa hợp lệ.")
  .max(255);
export const passwordSchema = z
  .string()
  .min(8, "Mật khẩu cần ít nhất 8 ký tự.")
  .max(72, "Tối đa 72 ký tự.")
  .refine(
    (v) => new TextEncoder().encode(v).length <= 72,
    "Mật khẩu tối đa 72 byte UTF-8.",
  );
