import { z } from "zod";

export const OtpLoginSchema = z.object({
  ip: z.string().optional(),
  userAgent: z.string().optional(),
  phone: z
    .string({
      error: "شماره تلفن اجباری است",
    })
    .trim()
    .min(1, "شماره تلفن اجباری است")
    .transform((val) => {
      let cleaned = val.replace(/\s+/g, "");
      if (cleaned.startsWith("+98")) {
        cleaned = cleaned.slice(3);
      }
      if (!cleaned.startsWith("0")) {
        cleaned = `0${cleaned}`;
      }
      return cleaned;
    })
    .pipe(
      z
        .string()
        .regex(/^0\d{10,12}$/, "فرمت شماره تلفن معتبر نیست")
        .min(11, "شماره تلفن باید حداقل 11 رقم باشد")
        .max(13, "شماره تلفن نباید بیشتر از 13 رقم باشد"),
    ),
  intent: z.string().optional(),
  meta: z.record(z.string(), z.string()).optional(),
});
export type OtpLoginSchemaType = z.infer<typeof OtpLoginSchema>;

export const VerifyOtpSchema = z.object({
  otpCode: z.string().min(1, "کد ارسال شده اجباری است"),
  otpSession: z.string({
    error: "شناسه امنیتی اجباری است",
  }),
  ip: z.string().optional(),
  userAgent: z.string().optional(),
});
export type VerifyOtpSchemaType = z.infer<typeof VerifyOtpSchema>;

export const LogoutSchema = z.object({
  ip: z.string().optional(),
  userAgent: z.string().optional(),
});
export type LogoutSchemaType = z.infer<typeof LogoutSchema>;
