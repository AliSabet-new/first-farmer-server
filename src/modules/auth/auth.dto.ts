import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";

export const OtpLoginSchema = z.object({
  ip: z.string().optional(),
  userAgent: z.string().optional(),
  phone: iranPhoneSchema,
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
