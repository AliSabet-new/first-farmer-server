import { z } from "zod";

import { isValidIranianNationalId } from "@modules/business/supplier-trust.dto";

export const ShahkarCheckBodySchema = z.object({
  nationalId: z
    .string({ error: "کد ملی الزامی است." })
    .trim()
    .regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد.")
    .refine(isValidIranianNationalId, "کد ملی نامعتبر است."),
  /** Optional override; defaults to the authenticated account phone. */
  mobile: z.string().trim().min(8).max(20).optional(),
});
export type ShahkarCheckBodySchemaType = z.infer<typeof ShahkarCheckBodySchema>;
