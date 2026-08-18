import { z } from "zod";

import { iranPhoneSchema } from "@/common/utils/phone";
import {
  EQUIPMENT_OFFERING_KINDS,
  INPUTS_SUPPLIER_CATEGORIES,
  INPUTS_SUPPLIER_ROLES,
  SUPPLIER_ACTIVITY_SCOPES,
  SUPPLIER_APPLICATION_CATEGORIES,
  SUPPLIER_COOPERATION_TYPES,
  SUPPLIER_PAYMENT_TERMS,
  SUPPLIER_ROLES,
  SUPPLIER_TRANSACTION_TYPES,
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

const jsonEnumArray = <T extends readonly [string, ...string[]]>(values: T, max = 20) =>
  z.preprocess((value) => {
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
    return value ?? [];
  }, z.array(z.enum(values)).max(max).default([]));

const jsonNumberArray = z.preprocess((value) => {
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
  return value ?? [];
}, z.array(z.coerce.number().int().positive()).max(40).default([]));

const boolish = z.preprocess((value) => {
  if (value === true || value === false) return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0 || value === "" || value == null) return false;
  return value;
}, z.boolean().default(false));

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

const optionalPhone = z
  .string()
  .trim()
  .max(20)
  .nullish()
  .or(z.literal(""))
  .transform((value) => (value ? value : null));

const applicationFields = {
  applicationCategory: z.enum(SUPPLIER_APPLICATION_CATEGORIES).default("SUPPLIER"),
  displayName: z.string().trim().min(2, "نام کسب‌وکار الزامی است").max(200).optional(),
  description: z.string().trim().max(5000).nullish(),
  contactPhone: iranPhoneSchema,
  contactEmail: z.string().trim().email("ایمیل نامعتبر است").max(255).nullish(),
  websiteUrl: optionalUrl,
  instagramUrl: optionalUrl,
  telegramUrl: optionalUrl,
  whatsappPhone: optionalPhone,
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
  coverageNotes: z.string().trim().max(2000).nullish(),
  coverageProvinceIds: jsonNumberArray,
  coverageNationwide: boolish,
  coverageExport: boolish,
  interestTags: jsonStringArray,
  supplierRoles: jsonEnumArray(SUPPLIER_ROLES, 2),
  kindPayload: z.preprocess((value) => {
    if (value == null || value === "") return {};
    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === "object" ? parsed : {};
      } catch {
        return {};
      }
    }
    return typeof value === "object" ? value : {};
  }, z.record(z.string(), z.unknown()).default({})),
  transactionTypes: jsonEnumArray(SUPPLIER_TRANSACTION_TYPES),
  cooperationTypes: jsonEnumArray(SUPPLIER_COOPERATION_TYPES),
  paymentTerms: jsonEnumArray(SUPPLIER_PAYMENT_TERMS),
  activityScopes: jsonEnumArray(SUPPLIER_ACTIVITY_SCOPES),
  termsAccepted: boolish,
  /** Arvan video public UUID (upload via POST /videos/init with channel=general). */
  videoPublicId: z.string().trim().uuid().optional(),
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

    if (data.applicationCategory === "SUPPLIER") {
      if (!data.displayName?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "نام کسب‌وکار الزامی است",
          path: ["displayName"],
        });
      }
      if (!data.supplierRoles?.length) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک زمینه فعالیت را انتخاب کنید",
          path: ["supplierRoles"],
        });
      } else if (data.supplierRoles.length > 2) {
        ctx.addIssue({
          code: "custom",
          message: "حداکثر دو زمینه فعالیت قابل انتخاب است",
          path: ["supplierRoles"],
        });
      }

      const hasTransactionTypes = (data.transactionTypes?.length ?? 0) > 0;
      const hasCooperationTypes = (data.cooperationTypes?.length ?? 0) > 0;
      const hasPaymentTerms = (data.paymentTerms?.length ?? 0) > 0;
      const hasLegacyScopes = (data.activityScopes?.length ?? 0) > 0;

      if (!hasTransactionTypes && !hasCooperationTypes && !hasPaymentTerms && !hasLegacyScopes) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک مورد از نوع معامله، نوع همکاری یا شرایط پرداخت را انتخاب کنید",
          path: ["transactionTypes"],
        });
      }
      if (!data.interestTags?.length) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک محصول تخصصی قابل تامین را انتخاب کنید",
          path: ["interestTags"],
        });
      }
      if (
        !data.coverageNationwide &&
        !data.coverageExport &&
        !(data.coverageProvinceIds?.length > 0)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک منطقه تحت پوشش را انتخاب کنید",
          path: ["coverageProvinceIds"],
        });
      }
      if (!data.termsAccepted) {
        ctx.addIssue({
          code: "custom",
          message: "پذیرش قوانین الزامی است",
          path: ["termsAccepted"],
        });
      }
    }

    if (data.applicationCategory === "INPUTS") {
      const inputsCategoriesRaw = (data.kindPayload as Record<string, unknown>)?.inputsCategories;
      const inputsRolesRaw = (data.kindPayload as Record<string, unknown>)?.inputsRoles;
      const inputsCategories = Array.isArray(inputsCategoriesRaw)
        ? inputsCategoriesRaw.filter((item): item is (typeof INPUTS_SUPPLIER_CATEGORIES)[number] =>
            typeof item === "string" &&
            (INPUTS_SUPPLIER_CATEGORIES as readonly string[]).includes(item),
          )
        : [];
      const inputsRoles = Array.isArray(inputsRolesRaw)
        ? inputsRolesRaw.filter((item): item is (typeof INPUTS_SUPPLIER_ROLES)[number] =>
            typeof item === "string" &&
            (INPUTS_SUPPLIER_ROLES as readonly string[]).includes(item),
          )
        : [];

      if (!data.displayName?.trim()) {
        ctx.addIssue({
          code: "custom",
          message: "نام کسب‌وکار الزامی است",
          path: ["displayName"],
        });
      }
      if (!inputsCategories.length) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک دسته‌بندی نهاده را انتخاب کنید",
          path: ["kindPayload", "inputsCategories"],
        });
      } else if (inputsCategories.length > 2) {
        ctx.addIssue({
          code: "custom",
          message: "حداکثر دو دسته‌بندی نهاده قابل انتخاب است",
          path: ["kindPayload", "inputsCategories"],
        });
      }
      if (!inputsRoles.length) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک نقش فعالیت را انتخاب کنید",
          path: ["kindPayload", "inputsRoles"],
        });
      }

      const hasTransactionTypes = (data.transactionTypes?.length ?? 0) > 0;
      const hasCooperationTypes = (data.cooperationTypes?.length ?? 0) > 0;
      const hasPaymentTerms = (data.paymentTerms?.length ?? 0) > 0;
      const hasLegacyScopes = (data.activityScopes?.length ?? 0) > 0;

      if (!hasTransactionTypes && !hasCooperationTypes && !hasPaymentTerms && !hasLegacyScopes) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک مورد از نوع معامله، نوع همکاری یا شرایط پرداخت را انتخاب کنید",
          path: ["transactionTypes"],
        });
      }
      if (
        !data.coverageNationwide &&
        !data.coverageExport &&
        !(data.coverageProvinceIds?.length > 0)
      ) {
        ctx.addIssue({
          code: "custom",
          message: "حداقل یک منطقه تحت پوشش را انتخاب کنید",
          path: ["coverageProvinceIds"],
        });
      }
      if (!data.termsAccepted) {
        ctx.addIssue({
          code: "custom",
          message: "پذیرش قوانین الزامی است",
          path: ["termsAccepted"],
        });
      }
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
  applicationId: z.coerce.number().int().positive().optional(),
});
export type SupplierApplicationMineQuerySchemaType = z.infer<typeof SupplierApplicationMineQuerySchema>;

export const capabilitiesForCategory = (
  category: (typeof SUPPLIER_APPLICATION_CATEGORIES)[number],
): Array<(typeof EQUIPMENT_OFFERING_KINDS)[number]> => {
  if (category === "DRONE") return ["DRONE"];
  if (category === "COMBINE") return ["COMBINE"];
  return [];
};
