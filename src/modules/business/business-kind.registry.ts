import { z } from "zod";

import {
  CAPACITY_PERIODS,
  EQUIPMENT_ACTIVITY_CATEGORIES,
  EQUIPMENT_SUPPLIER_ROLES,
  INPUTS_ACTIVITY_CATEGORIES,
  INPUTS_SUPPLIER_ROLES,
  PRICE_UNITS,
  PRODUCT_SUPPLIER_COOPERATION_TYPES,
  PRODUCT_SUPPLIER_PAYMENT_TERMS,
  PRODUCT_SUPPLIER_ROLES,
  PRODUCT_SUPPLIER_TRANSACTION_TYPES,
  SERVICE_CATEGORIES,
} from "@/config/schema/enums";
import type { BusinessKind } from "@/config/schema/enums";
import { parseSupplierRoles } from "@modules/business/supplier-specialty-form";
import { formBoolean } from "@/common/utils/form-boolean";
import { isValidIranianNationalId } from "@modules/business/supplier-trust.dto";
import { getServiceCategoryConfig } from "@/config/schema/service-category.registry";
import { greenhouseSpecialtyIssues } from "@modules/service-providers/greenhouse.rules";

const registrationIdentitySchema = z
  .object({
    nationalId: z
      .string()
      .trim()
      .regex(/^\d{10}$/, "کد ملی باید ۱۰ رقم باشد")
      .refine(isValidIranianNationalId, "کد ملی نامعتبر است"),
    /** @deprecated Ignored — kept optional for older clients/payloads. */
    fatherName: z.string().trim().max(80).optional().nullable(),
    referralCode: z.string().trim().max(40).nullable().optional(),
  })
  .optional();

const coverageFields = {
  coverageProvinceIds: z.array(z.coerce.number().int().positive()).max(50).default([]),
  coverageNationwide: z.boolean().default(false),
  coverageExport: z.boolean().default(false),
  coverageNotes: z.string().trim().max(2000).optional().nullable(),
  /** Set when an admin creates the account. Unlocks requests without the old verify form. */
  adminUnlocked: z.boolean().optional(),
  capacityAmount: z.coerce.number().positive().optional().nullable(),
  capacityUnit: z.enum(PRICE_UNITS).optional().nullable(),
  capacityPeriod: z.enum(CAPACITY_PERIODS).optional().nullable(),
  yearsOfExperience: z.coerce.number().int().min(0).max(80).optional().nullable(),
  interestTags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
};

const dealFields = {
  /** Legacy BUY|SELL|BOTH — optional; UI replaced by cooperationTypes. */
  transactionTypes: z.array(z.enum(PRODUCT_SUPPLIER_TRANSACTION_TYPES)).default([]),
  cooperationTypes: z
    .array(z.enum(PRODUCT_SUPPLIER_COOPERATION_TYPES))
    .default([])
    .refine((values) => values.length > 0, "حداقل یک نوع همکاری انتخاب کنید"),
  paymentTerms: z
    .array(z.enum(PRODUCT_SUPPLIER_PAYMENT_TERMS))
    .default([])
    .refine((values) => values.length > 0, "حداقل یک شرط پرداخت انتخاب کنید"),
};

export const ProductKindPayloadSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  roles: z
    .preprocess((value) => parseSupplierRoles(value), z.array(z.enum(PRODUCT_SUPPLIER_ROLES)))
    .pipe(z.array(z.enum(PRODUCT_SUPPLIER_ROLES)).min(1, "حداقل یک نقش انتخاب کنید").max(8)),
  activityCategories: z.array(z.string().trim().min(1)).min(1, "حداقل یک دسته انتخاب کنید"),
  ...dealFields,
  ...coverageFields,
  identity: registrationIdentitySchema,
});

export const InputsKindPayloadSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  roles: z
    .preprocess((value) => parseSupplierRoles(value), z.array(z.enum(INPUTS_SUPPLIER_ROLES)))
    .pipe(z.array(z.enum(INPUTS_SUPPLIER_ROLES)).min(1, "حداقل یک نقش انتخاب کنید").max(8)),
  activityCategories: z.array(z.enum(INPUTS_ACTIVITY_CATEGORIES)).min(1, "حداقل یک دسته انتخاب کنید"),
  ...dealFields,
  ...coverageFields,
  identity: registrationIdentitySchema,
});

export const EquipmentKindPayloadSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  roles: z
    .preprocess((value) => parseSupplierRoles(value), z.array(z.enum(EQUIPMENT_SUPPLIER_ROLES)))
    .pipe(z.array(z.enum(EQUIPMENT_SUPPLIER_ROLES)).min(1, "حداقل یک نقش انتخاب کنید").max(8)),
  activityCategories: z.array(z.enum(EQUIPMENT_ACTIVITY_CATEGORIES)).min(1, "حداقل یک دسته انتخاب کنید"),
  ...dealFields,
  ...coverageFields,
  identity: registrationIdentitySchema,
});

/** Farming SERVICE PROVIDERS — categories, not goods-supplier roles. No listings / inquiries. */
export const ServiceKindPayloadSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    categories: z
      .array(z.enum(SERVICE_CATEGORIES))
      .min(1, "حداقل یک دسته خدمات انتخاب کنید")
      .max(10),
    coverageProvinceIds: z.array(z.coerce.number().int().positive()).max(50).default([]),
    coverageNationwide: z.boolean().default(false),
    coverageNotes: z.string().trim().max(2000).optional().nullable(),
    defaultServiceRadiusKm: z.coerce.number().int().min(1).max(500).optional().nullable(),
    presenceSharingEnabled: formBoolean.default(false),
    yearsOfExperience: z.coerce.number().int().min(0).max(80).optional().nullable(),
    interestTags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
    specialtyPayload: z.record(z.string(), z.unknown()).default({}),
    identity: registrationIdentitySchema,
    /** Set when an admin creates the account. Unlocks requests without the old verify form. */
    adminUnlocked: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.coverageNationwide && data.coverageProvinceIds.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["coverageProvinceIds"],
        message: "محدوده پوشش را انتخاب کنید (سراسر کشور یا حداقل یک استان)",
      });
    }
    if (data.categories.includes("GREENHOUSE")) {
      for (const message of greenhouseSpecialtyIssues(data.specialtyPayload)) {
        ctx.addIssue({ code: "custom", path: ["specialtyPayload"], message });
      }
    }
  })
  .transform((data) => {
    const live = data.categories.some((id) => getServiceCategoryConfig(id).supportsLivePresence);
    if (!live) return { ...data, presenceSharingEnabled: false };
    return data;
  });

export type ProductKindPayload = z.infer<typeof ProductKindPayloadSchema>;
export type InputsKindPayload = z.infer<typeof InputsKindPayloadSchema>;
export type EquipmentKindPayload = z.infer<typeof EquipmentKindPayloadSchema>;
export type ServiceKindPayload = z.infer<typeof ServiceKindPayloadSchema>;
export type GoodsKindPayload = ProductKindPayload | InputsKindPayload | EquipmentKindPayload;
/** @deprecated Prefer GoodsKindPayload for business; ServiceKindPayload for service module. */
export type KindPayload = GoodsKindPayload | ServiceKindPayload;

/** Multer FormData and some MySQL JSON reads leave kindPayload as a JSON string. */
export function coerceKindPayloadRaw(raw: unknown): unknown {
  let value = raw;
  for (let i = 0; i < 2; i++) {
    if (typeof value !== "string") break;
    const trimmed = value.trim();
    if (!trimmed) break;
    try {
      value = JSON.parse(trimmed);
    } catch {
      break;
    }
  }
  return value;
}

/** Goods business kinds only — SERVICE uses ServiceKindPayloadSchema.parse in the service module. */
export function parseKindPayload(kind: BusinessKind, raw: unknown): GoodsKindPayload {
  const value = coerceKindPayloadRaw(raw);
  if (kind === "PRODUCT") return ProductKindPayloadSchema.parse(value);
  if (kind === "INPUTS") return InputsKindPayloadSchema.parse(value);
  return EquipmentKindPayloadSchema.parse(value);
}

export function isServiceKindPayload(payload: KindPayload): payload is ServiceKindPayload {
  return "categories" in payload && !("roles" in payload);
}
