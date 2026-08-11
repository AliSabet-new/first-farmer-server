import { z } from "zod";

import { PRICE_UNITS, SUPPLIER_CAPACITY_PERIODS, SUPPLIER_PRODUCT_STATUSES } from "@/config/schema/enums";
import { keptMediaIdsField } from "@modules/listing/listing-update-media.dto";

const positiveInt = (message: string) => z.coerce.number({ error: message }).int(message).positive(message);
const emptyToUndefined = (value: unknown) =>
  value === "" || value === null || value === undefined ? undefined : value;
const optionalPositiveDecimal = z.preprocess(
  emptyToUndefined,
  z.coerce.number().positive().optional(),
);
const optionalNonNegDecimal = z.preprocess(
  emptyToUndefined,
  z.coerce.number().nonnegative().optional(),
);
const nullablePositiveDecimal = z.preprocess((value) => {
  if (value === "" || value === undefined) return undefined;
  if (value === null || value === "null") return null;
  return value;
}, z.union([z.coerce.number().positive(), z.null()]).optional());

export const CreateSupplierProductSchema = z.object({
  businessId: z.coerce.number().int().positive().optional(),
  categoryId: positiveInt("انتخاب دسته‌بندی الزامی است"),
  catalogProductId: z.preprocess(emptyToUndefined, positiveInt("شناسه کاتالوگ نامعتبر است").optional()),
  title: z.string().trim().min(2, "عنوان باید حداقل ۲ کاراکتر باشد").max(255),
  description: z.string().trim().max(5000).nullish(),
  unit: z.enum(PRICE_UNITS).optional(),
  priceUnit: z.preprocess(emptyToUndefined, z.enum(PRICE_UNITS).default("TON")),
  basePrice: optionalPositiveDecimal,
  minOrderQty: optionalNonNegDecimal,
  minOrderUnit: z.preprocess(emptyToUndefined, z.enum(PRICE_UNITS).default("TON")),
  capacityAmount: optionalPositiveDecimal,
  capacityUnit: z.preprocess(emptyToUndefined, z.enum(PRICE_UNITS).optional()),
  capacityPeriod: z.preprocess(emptyToUndefined, z.enum(SUPPLIER_CAPACITY_PERIODS).optional()),
  capacityNotes: z.string().trim().max(2000).nullish(),
  seasonalityNotes: z.string().trim().max(2000).nullish(),
  packagingNotes: z.string().trim().max(2000).nullish(),
  status: z.enum(SUPPLIER_PRODUCT_STATUSES).optional(),
});
export type CreateSupplierProductSchemaType = z.infer<typeof CreateSupplierProductSchema>;

export const UpdateSupplierProductSchema = CreateSupplierProductSchema.partial().extend({
  status: z.enum(SUPPLIER_PRODUCT_STATUSES).optional(),
  basePrice: nullablePositiveDecimal,
  capacityAmount: nullablePositiveDecimal,
  catalogProductId: z.preprocess((value) => {
    if (value === "" || value === undefined) return undefined;
    if (value === null || value === "null") return null;
    return value;
  }, z.union([positiveInt("شناسه کاتالوگ نامعتبر است"), z.null()]).optional()),
  keptMediaIds: keptMediaIdsField,
});
export type UpdateSupplierProductSchemaType = z.infer<typeof UpdateSupplierProductSchema>;

export const SupplierProductIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const SupplierProductMediaIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  mediaId: z.coerce.number().int().positive(),
});

export const ListSupplierProductsQuerySchema = z.object({
  businessId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  status: z.enum(SUPPLIER_PRODUCT_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ListSupplierProductsQuerySchemaType = z.infer<typeof ListSupplierProductsQuerySchema>;

export const ListMineSupplierProductsQuerySchema = z.object({
  businessId: z.coerce.number().int().positive().optional(),
  status: z.enum(SUPPLIER_PRODUCT_STATUSES).optional(),
});
export type ListMineSupplierProductsQuerySchemaType = z.infer<typeof ListMineSupplierProductsQuerySchema>;

export const MatchOwnerProductsQuerySchema = z.object({
  businessId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type MatchOwnerProductsQuerySchemaType = z.infer<typeof MatchOwnerProductsQuerySchema>;
