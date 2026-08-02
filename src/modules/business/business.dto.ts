import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { EQUIPMENT_OFFERING_KINDS, SUPPLIER_ROLES } from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

const jsonStringArray = z.preprocess(
  (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return trimmed
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    }
    return value;
  },
  z.array(z.string().trim().min(1).max(100)).max(20).default([]),
);

const equipmentCapabilitiesSchema = z.preprocess(
  (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return [];
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return trimmed
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
      }
    }
    return value;
  },
  z.array(z.enum(EQUIPMENT_OFFERING_KINDS)).max(10).optional(),
);

const optionalUrl = z
  .string()
  .trim()
  .max(512)
  .nullish()
  .refine((value) => !value || /^https?:\/\//i.test(value) || value.startsWith("@") || value.startsWith("t.me/"), {
    message: "آدرس وارد شده معتبر نیست",
  });

export const UpdateMyBusinessSchema = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    description: z.string().trim().max(5000).nullish(),
    contactPhone: iranPhoneSchema.optional(),
    contactEmail: z.string().trim().email("ایمیل نامعتبر است").max(255).nullish(),
    websiteUrl: optionalUrl,
    instagramUrl: optionalUrl,
    telegramUrl: optionalUrl,
    whatsappPhone: z.string().trim().max(20).nullish(),
    addressLine: z.string().trim().max(500).nullish(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    serviceRadiusKm: z.coerce.number().positive().max(500).nullish(),
    operatingHours: z.string().trim().max(500).nullish(),
    offeredServices: jsonStringArray.optional(),
    yearsOfExperience: z.coerce.number().int().nonnegative().max(80).optional(),
    licensesNotes: z.string().trim().max(2000).nullish(),
    insuranceNotes: z.string().trim().max(2000).nullish(),
    equipmentCapabilities: equipmentCapabilitiesSchema,
    provinceId: positiveInt("شناسه استان نامعتبر است").optional(),
    cityId: positiveInt("شناسه شهر نامعتبر است").optional(),
    coverageNotes: z.string().trim().max(2000).nullish(),
    specialtyProfile: z.record(z.string(), z.unknown()).nullish(),
    markSpecialtyComplete: z.boolean().optional(),
    /** Arvan video public UUID — upload via POST /videos/init channel=general */
    videoPublicId: z.string().trim().uuid().optional(),
    /** Keep these gallery paths when replacing images (omit = keep all existing). */
    keptGalleryPaths: z.preprocess(
      (value) => {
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
      },
      z.array(z.string().trim().min(1).max(512)).max(20).optional(),
    ),
    clearVideo: z.preprocess((value) => {
      if (value === true || value === "true" || value === "1" || value === 1) return true;
      if (value === false || value === "false" || value === "0" || value === 0 || value == null || value === "") return false;
      return value;
    }, z.boolean().optional()),
  })
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLng = data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: "custom",
        message: "عرض و طول جغرافیایی باید با هم ارسال شوند.",
        path: ["latitude"],
      });
    }
  });
export type UpdateMyBusinessSchemaType = z.infer<typeof UpdateMyBusinessSchema>;

export const BusinessPublicListQuerySchema = PaginationQuerySchema.extend({
  search: z.string().trim().min(1).max(100).optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  equipmentKind: z.enum(EQUIPMENT_OFFERING_KINDS).optional(),
  supplierRole: z.enum(SUPPLIER_ROLES).optional(),
  verified: z
    .preprocess((value) => {
      if (value === true || value === "true" || value === "1" || value === 1) return true;
      if (value === false || value === "false" || value === "0" || value === 0 || value == null || value === "") return false;
      return value;
    }, z.boolean().optional())
    .optional(),
  hasProducts: z
    .preprocess((value) => {
      if (value === true || value === "true" || value === "1" || value === 1) return true;
      if (value === false || value === "false" || value === "0" || value === 0 || value == null || value === "") return false;
      return value;
    }, z.boolean().optional())
    .optional(),
  sort: z.enum(["default", "newest", "rating", "products", "experience"]).optional().default("default"),
});
export type BusinessPublicListQuerySchemaType = z.infer<typeof BusinessPublicListQuerySchema>;

export const BusinessIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
export type BusinessIdParamSchemaType = z.infer<typeof BusinessIdParamSchema>;

export const BusinessSlugParamSchema = z.object({
  slug: z.string().trim().min(1).max(220),
});
export type BusinessSlugParamSchemaType = z.infer<typeof BusinessSlugParamSchema>;

export const CreateBusinessReviewSchema = z
  .object({
    body: z.string().trim().max(2000).optional(),
    score: z.coerce.number().int().min(1).max(5).optional(),
  })
  .superRefine((data, ctx) => {
    const bodyLength = (data.body ?? "").trim().length;
    const hasScore = (data.score ?? 0) >= 1;
    if (!hasScore && bodyLength < 10) {
      ctx.addIssue({ code: "custom", message: "لطفاً امتیاز دهید یا حداقل ۱۰ کاراکتر بنویسید" });
    }
    if (bodyLength > 0 && bodyLength < 10) {
      ctx.addIssue({ code: "custom", message: "نظر باید حداقل ۱۰ کاراکتر باشد" });
    }
  });
export type CreateBusinessReviewSchemaType = z.infer<typeof CreateBusinessReviewSchema>;
