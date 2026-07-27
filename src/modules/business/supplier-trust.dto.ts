import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import {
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

const jsonRecord = z.preprocess((value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.record(z.string(), z.unknown()).default({}));

const jsonStringArray = z.preprocess((value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.array(z.string().trim().min(1).max(80)).max(20).optional());

const jsonSocial = z.preprocess((value) => {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z
  .object({
    instagram: z.string().trim().max(120).optional(),
    telegram: z.string().trim().max(120).optional(),
    whatsapp: z.string().trim().max(30).optional(),
    website: z.string().trim().max(200).optional(),
  })
  .optional());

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

export const CreateSpecialtyTrustVerificationSchema = z.object({
  /** Structured { shared, byRole } — validated against business supplierRoles in service. */
  specialtyProfile: jsonRecord,
  offeredServices: jsonStringArray,
  social: jsonSocial,
  documentKinds: jsonKindArray,
  /** Stage-2 identity — used for admin review toward verified badge. */
  nationalId: z
    .string()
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
  /** Optional intro / facility video (Arvan publicId, channel=general for now). */
  videoPublicId: z.string().trim().uuid().optional(),
  keptGalleryPaths: z.preprocess((value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }
    return undefined;
  }, z.array(z.string().trim().min(1).max(512)).max(20).optional()),
});
export type CreateSpecialtyTrustVerificationSchemaType = z.infer<
  typeof CreateSpecialtyTrustVerificationSchema
>;

export const CreateFeaturedTrustRequestSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});
export type CreateFeaturedTrustRequestSchemaType = z.infer<typeof CreateFeaturedTrustRequestSchema>;

export const CreateIdentityTrustVerificationSchema = z.object({
  nationalId: z
    .string({ error: "کد ملی الزامی است." })
    .trim()
    .regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد.")
    .refine(isValidIranianNationalId, "کد ملی نامعتبر است."),
  documentKinds: jsonKindArray,
});
export type CreateIdentityTrustVerificationSchemaType = z.infer<
  typeof CreateIdentityTrustVerificationSchema
>;

/** @deprecated alias — prefer CreateIdentityTrustVerificationSchema */
export const CreateSupplierTrustVerificationSchema = CreateIdentityTrustVerificationSchema;
export type CreateSupplierTrustVerificationSchemaType = CreateIdentityTrustVerificationSchemaType;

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
    if (
      (data.status === "REJECTED" || data.status === "CHANGES_REQUESTED") &&
      !data.rejectReason?.trim()
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          data.status === "CHANGES_REQUESTED"
            ? "توضیح اصلاحات الزامی است."
            : "دلیل رد درخواست الزامی است.",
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
  note: z.string().trim().max(1000).optional(),
});
export type AdminSetBusinessTrustLevelBodyType = z.infer<typeof AdminSetBusinessTrustLevelBody>;

export const BusinessTrustParamSchema = z.object({
  id: positiveInt("شناسه کسب‌وکار نامعتبر است"),
});
export type BusinessTrustParamSchemaType = z.infer<typeof BusinessTrustParamSchema>;
