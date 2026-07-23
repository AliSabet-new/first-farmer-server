import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import {
  EQUIPMENT_OFFERING_KINDS,
  SUPPLIER_APPLICATION_CATEGORIES,
} from "@/config/schema/enums";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);

const jsonStringArray = z.preprocess((value) => {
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
}, z.array(z.string().trim().min(1).max(100)).max(20).default([]));

const equipmentCapabilitiesSchema = z.preprocess((value) => {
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
}, z.array(z.enum(EQUIPMENT_OFFERING_KINDS)).max(10).default([]));

const optionalUrl = z
  .string()
  .trim()
  .max(512)
  .nullish()
  .refine((value) => !value || /^https?:\/\//i.test(value) || value.startsWith("@") || value.startsWith("t.me/"), {
    message: "آدرس وارد شده معتبر نیست",
  });

const applicationFields = {
  applicationCategory: z.enum(SUPPLIER_APPLICATION_CATEGORIES).default("SUPPLIER"),
  description: z.string().trim().max(5000).nullish(),
  contactPhone: iranPhoneSchema,
  contactEmail: z.string().trim().email("ایمیل نامعتبر است").max(255).nullish(),
  websiteUrl: optionalUrl,
  instagramUrl: optionalUrl,
  telegramUrl: optionalUrl,
  addressLine: z.string().trim().max(500).nullish(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  serviceRadiusKm: z.coerce.number().positive().max(500).optional(),
  operatingHours: z.string().trim().max(500).nullish(),
  offeredServices: jsonStringArray,
  yearsOfExperience: z.coerce.number().int().nonnegative().max(80).optional(),
  licensesNotes: z.string().trim().max(2000).nullish(),
  insuranceNotes: z.string().trim().max(2000).nullish(),
  equipmentCapabilities: equipmentCapabilitiesSchema,
  provinceId: positiveInt("انتخاب استان الزامی است"),
  cityId: positiveInt("انتخاب شهر الزامی است"),
  capacityNotes: z.string().trim().max(2000).nullish(),
  coverageNotes: z.string().trim().max(2000).nullish(),
  interestTags: jsonStringArray,
};

export const CreateSupplierApplicationSchema = z
  .object(applicationFields)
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
export type CreateSupplierApplicationSchemaType = z.infer<typeof CreateSupplierApplicationSchema>;

export const UpdateSupplierApplicationSchema = z
  .object({
    ...applicationFields,
    keptDocumentPaths: z.preprocess((value) => {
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
      return [];
    }, z.array(z.string().trim().min(1).max(512)).max(20).optional()),
  })
  .partial()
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
export type UpdateSupplierApplicationSchemaType = z.infer<typeof UpdateSupplierApplicationSchema>;

export const SupplierApplicationIdParamSchema = z.object({
  id: positiveInt("شناسه درخواست نامعتبر است"),
});
export type SupplierApplicationIdParamSchemaType = z.infer<typeof SupplierApplicationIdParamSchema>;

export const SupplierApplicationMineQuerySchema = z.object({
  category: z.enum(SUPPLIER_APPLICATION_CATEGORIES).optional(),
});
export type SupplierApplicationMineQuerySchemaType = z.infer<typeof SupplierApplicationMineQuerySchema>;

export const capabilitiesForCategory = (
  category: (typeof SUPPLIER_APPLICATION_CATEGORIES)[number],
): Array<(typeof EQUIPMENT_OFFERING_KINDS)[number]> => {
  if (category === "DRONE") return ["DRONE"];
  if (category === "COMBINE") return ["COMBINE"];
  return [];
};
