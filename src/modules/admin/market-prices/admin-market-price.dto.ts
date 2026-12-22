import { z } from "zod";

import { formBoolean } from "@/common/utils/form-boolean";
import { MARKET_PRICE_SOURCES, PRICE_UNITS } from "@/config/schema/enums";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { LandingMarketPricesSettingsSchema } from "@modules/platform-settings/platform-settings.registry";

/** Parse YYYY-MM-DD (or Date) as a local calendar date without UTC shift. */
const coerceLocalDate = z.preprocess((value) => {
  if (value instanceof Date) {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  if (typeof value === "string") {
    const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (matched) {
      return new Date(Number(matched[1]), Number(matched[2]) - 1, Number(matched[3]));
    }
  }
  return value;
}, z.date());

/** Empty string from forms → treat as "omit" so coerce.date does not become Invalid Date. */
const optionalPublishDeadline = z.preprocess((value) => {
  if (value === "" || value === undefined) return undefined;
  if (value === null) return null;
  return value;
}, z.coerce.date().nullable().optional());

export const AdminMarketPriceHubBodySchema = z.object({
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(150).optional(),
  provinceId: z.coerce.number().int().positive().optional().nullable(),
  cityId: z.coerce.number().int().positive().optional().nullable(),
  publishDeadline: optionalPublishDeadline,
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
});

/**
 * Explicit update schema — do NOT use `.partial()` on the create body.
 * Zod applies `.default()` for missing keys on partial objects, which forced
 * `isActive: true` and `sortOrder: 0` on every PATCH (e.g. deadline-only updates).
 */
export const AdminMarketPriceHubUpdateSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  slug: z.string().trim().min(1).max(150).optional(),
  provinceId: z.coerce.number().int().positive().optional().nullable(),
  cityId: z.coerce.number().int().positive().optional().nullable(),
  publishDeadline: optionalPublishDeadline,
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.coerce.boolean().optional(),
});

export const AdminMarketPriceCommodityBodySchema = z.object({
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(150).optional(),
  parentId: z.coerce.number().int().positive().optional().nullable(),
  categoryId: z.coerce.number().int().positive().optional().nullable(),
  unit: z.enum(PRICE_UNITS).default("KG"),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
});

export const AdminMarketPriceCommodityUpdateSchema = AdminMarketPriceCommodityBodySchema.partial();

export const AdminMarketPriceVariantBodySchema = z.object({
  commodityId: z.coerce.number().int().positive(),
  name: z.string().trim().min(1).max(100),
  slug: z.string().trim().min(1).max(100).optional(),
  qualityGrade: z.string().trim().max(50).optional().nullable(),
  packagingType: z.string().trim().max(50).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.coerce.boolean().default(true),
});

export const AdminMarketPriceVariantUpdateSchema = AdminMarketPriceVariantBodySchema.partial().omit({
  commodityId: true,
});

export const AdminMarketPriceHubIdParamSchema = z.object({
  hubId: z.coerce.number().int().positive(),
});

export const AdminMarketPriceTrackedItemBodySchema = z.object({
  commodityId: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive().optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).default(0),
  landingOrder: z.coerce.number().int().min(0).optional(),
  isFeatured: z.coerce.boolean().default(false),
  isActive: z.coerce.boolean().default(true),
});

/** No `.default()` — Zod partial still injects defaults for missing keys and would wipe sibling fields on PATCH. */
export const AdminMarketPriceTrackedItemUpdateSchema = z.object({
  variantId: z.coerce.number().int().positive().optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).optional(),
  landingOrder: z.coerce.number().int().min(0).optional(),
  isFeatured: z.coerce.boolean().optional(),
  isActive: z.coerce.boolean().optional(),
});

export const AdminMarketPriceTrackedItemOrderSchema = z.object({
  orderedIds: z.array(z.coerce.number().int().positive()).min(1),
});

export const AdminMarketPriceLandingOrderSchema = z.object({
  orderedIds: z.array(z.coerce.number().int().positive()).min(1),
});

const optionalSnapshotPrice = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value === null ? null : value),
  z.coerce.number().min(0).nullable().optional(),
);

const optionalChangePercent = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value === null ? null : value),
  z.coerce.number().min(-1000).max(1000).nullable().optional(),
);

export const AdminMarketPriceSnapshotBodySchema = z
  .object({
    hubId: z.coerce.number().int().positive(),
    commodityId: z.coerce.number().int().positive(),
    variantId: z.coerce.number().int().positive().optional().nullable(),
    minPrice: optionalSnapshotPrice,
    maxPrice: optionalSnapshotPrice,
    referencePrice: optionalSnapshotPrice,
    /** Signed manual change % (e.g. 5 up, -3 down). Null/omit = no badge. */
    changePercent: optionalChangePercent,
    /** When true, public UI shows عرضه و تقاضا and hides the three prices and change %. */
    isSupplyDemand: formBoolean.optional().default(false),
    effectiveDate: coerceLocalDate,
    source: z.enum(MARKET_PRICE_SOURCES).default("MANUAL"),
    note: z.string().trim().max(1000).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.isSupplyDemand) return;
    if (data.minPrice == null) {
      ctx.addIssue({ code: "custom", path: ["minPrice"], message: "حداقل قیمت الزامی است." });
    }
    if (data.maxPrice == null) {
      ctx.addIssue({ code: "custom", path: ["maxPrice"], message: "حداکثر قیمت الزامی است." });
    }
    if (data.minPrice != null && data.maxPrice != null && data.minPrice > data.maxPrice) {
      ctx.addIssue({
        code: "custom",
        path: ["minPrice"],
        message: "حداقل قیمت نباید بیشتر از حداکثر قیمت باشد.",
      });
    }
  });

/** No `.default()` — partial defaults would reset omitted flags on PATCH. */
export const AdminMarketPriceSnapshotUpdateSchema = z.object({
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  referencePrice: z.coerce.number().min(0).optional().nullable(),
  changePercent: optionalChangePercent,
  isSupplyDemand: formBoolean.optional(),
  effectiveDate: coerceLocalDate.optional(),
  source: z.enum(MARKET_PRICE_SOURCES).optional(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const AdminMarketPriceSnapshotListQuerySchema = z.object({
  hubId: z.coerce.number().int().positive().optional(),
  commodityId: z.coerce.number().int().positive().optional(),
  variantId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const AdminMarketPriceCommodityListQuerySchema = z.object({
  parentId: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const AdminLandingMarketPricesConfigSchema = LandingMarketPricesSettingsSchema.partial();

export const AdminMarketPriceImportTemplateQuerySchema = z.object({
  hubId: z.coerce.number().int().positive().optional(),
});

export const AdminMarketPriceImportQuerySchema = z.object({
  hubId: z.coerce.number().int().positive().optional(),
});

export type AdminMarketPriceHubBodyType = z.infer<typeof AdminMarketPriceHubBodySchema>;
export type AdminMarketPriceHubUpdateType = z.infer<typeof AdminMarketPriceHubUpdateSchema>;
export type AdminMarketPriceCommodityBodyType = z.infer<typeof AdminMarketPriceCommodityBodySchema>;
export type AdminMarketPriceCommodityUpdateType = z.infer<typeof AdminMarketPriceCommodityUpdateSchema>;
export type AdminMarketPriceVariantBodyType = z.infer<typeof AdminMarketPriceVariantBodySchema>;
export type AdminMarketPriceVariantUpdateType = z.infer<typeof AdminMarketPriceVariantUpdateSchema>;
export type AdminMarketPriceTrackedItemBodyType = z.infer<typeof AdminMarketPriceTrackedItemBodySchema>;
export type AdminMarketPriceTrackedItemUpdateType = z.infer<typeof AdminMarketPriceTrackedItemUpdateSchema>;
export type AdminMarketPriceTrackedItemOrderType = z.infer<typeof AdminMarketPriceTrackedItemOrderSchema>;
export type AdminMarketPriceLandingOrderType = z.infer<typeof AdminMarketPriceLandingOrderSchema>;
export type AdminMarketPriceSnapshotBodyType = z.infer<typeof AdminMarketPriceSnapshotBodySchema>;
export type AdminMarketPriceSnapshotUpdateType = z.infer<typeof AdminMarketPriceSnapshotUpdateSchema>;
export type AdminMarketPriceSnapshotListQueryType = z.infer<typeof AdminMarketPriceSnapshotListQuerySchema>;
export type AdminMarketPriceCommodityListQueryType = z.infer<typeof AdminMarketPriceCommodityListQuerySchema>;
export type AdminLandingMarketPricesConfigType = z.infer<typeof AdminLandingMarketPricesConfigSchema>;
export type AdminMarketPriceImportTemplateQueryType = z.infer<typeof AdminMarketPriceImportTemplateQuerySchema>;
export type AdminMarketPriceImportQueryType = z.infer<typeof AdminMarketPriceImportQuerySchema>;

export { AdminIntIdParamSchema };
