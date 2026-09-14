import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import {
  BUSINESS_KINDS,
  SUPPLIER_TRUST_LEVELS,
  SUPPLIER_TRUST_VERIFICATION_KINDS,
  SUPPLIER_TRUST_VERIFICATION_STATUSES,
} from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

/** Iranian national ID (کد ملی) — 10 digits with checksum. */
export const isValidIranianNationalId = (code: string): boolean => {
  if (!/^\d{10}$/.test(code)) return false;
  if (/^(\d)\1{9}$/.test(code)) return false;
  const check = Number(code[9]);
  const sum = [...code.slice(0, 9)].reduce((acc, digit, index) => acc + Number(digit) * (10 - index), 0);
  const remainder = sum % 11;
  return remainder < 2 ? check === remainder : check === 11 - remainder;
};

const jsonKindArray = z.preprocess((value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(40)).max(20).optional());

const jsonRecord = z.preprocess((value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.record(z.string(), z.unknown()).optional());

/** Green badge: specialty profile + identity + documents for admin review. */
export const CreateSpecialtyTrustVerificationSchema = z.object({
  specialtyProfile: jsonRecord,
  nationalId: z
    .string({ error: "کد ملی الزامی است." })
    .trim()
    .regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد.")
    .refine(isValidIranianNationalId, "کد ملی نامعتبر است."),
  fatherName: z
    .string({ error: "نام پدر الزامی است." })
    .trim()
    .min(2, "نام پدر را وارد کنید.")
    .max(80, "نام پدر بیش از حد طولانی است."),
  referralCode: z
    .string()
    .trim()
    .max(40)
    .optional()
    .or(z.literal(""))
    .transform((value) => (value ? value : undefined)),
  documentKinds: jsonKindArray,
  note: z.string().trim().max(1000).optional(),
});
export type CreateSpecialtyTrustVerificationSchemaType = z.infer<
  typeof CreateSpecialtyTrustVerificationSchema
>;

export const CreateFeaturedTrustRequestSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});
export type CreateFeaturedTrustRequestSchemaType = z.infer<typeof CreateFeaturedTrustRequestSchema>;

export const AdminSupplierTrustListQuery = PaginationQuerySchema.extend({
  status: z.enum(SUPPLIER_TRUST_VERIFICATION_STATUSES).optional(),
  kind: z.enum(SUPPLIER_TRUST_VERIFICATION_KINDS).optional(),
  search: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["createdAt", "id", "status"]).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
});
export type AdminSupplierTrustListQueryType = z.infer<typeof AdminSupplierTrustListQuery>;

export const AdminSupplierTrustReviewBody = z
  .object({
    status: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
    rejectReason: z.string().trim().max(2000).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "APPROVED") return;

    const reason = data.rejectReason?.trim() ?? "";
    if (!reason) {
      ctx.addIssue({
        code: "custom",
        message:
          data.status === "CHANGES_REQUESTED"
            ? "توضیح اصلاحات برای تأمین‌کننده الزامی است."
            : "دلیل رد درخواست برای تأمین‌کننده الزامی است.",
        path: ["rejectReason"],
      });
      return;
    }
    if (reason.length < 3) {
      ctx.addIssue({
        code: "custom",
        message: "توضیح باید حداقل ۳ کاراکتر باشد.",
        path: ["rejectReason"],
      });
    }
  });
export type AdminSupplierTrustReviewBodyType = z.infer<typeof AdminSupplierTrustReviewBody>;

export const AdminSetBusinessTrustLevelBody = z.object({
  trustLevel: z.coerce
    .number()
    .int()
    .refine((value): value is (typeof SUPPLIER_TRUST_LEVELS)[number] =>
      (SUPPLIER_TRUST_LEVELS as readonly number[]).includes(value),
    ),
  trustScore: z.coerce.number().int().min(0).max(100).optional().nullable(),
  note: z.string().trim().max(1000).optional(),
});
export type AdminSetBusinessTrustLevelBodyType = z.infer<typeof AdminSetBusinessTrustLevelBody>;

export const BusinessTrustParamSchema = z.object({
  id: positiveInt("شناسه کسب‌وکار نامعتبر است"),
});
export type BusinessTrustParamSchemaType = z.infer<typeof BusinessTrustParamSchema>;

export const BusinessTrustQuerySchema = z.object({
  kind: z.enum(BUSINESS_KINDS).optional(),
});
export type BusinessTrustQuerySchemaType = z.infer<typeof BusinessTrustQuerySchema>;
