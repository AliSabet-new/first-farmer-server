import { z } from "zod";

import {
  APPROVAL_STATUSES,
  CAPACITY_PERIODS,
  EQUIPMENT_ACTIVITY_CATEGORIES,
  EQUIPMENT_ITEM_CONDITIONS,
  INPUTS_ACTIVITY_CATEGORIES,
  INPUTS_ITEM_CONDITIONS,
  INPUTS_ORIGIN_TYPES,
  PRICE_UNITS,
  STATUSES,
  SUPPLIER_LISTING_AVAILABILITY_STATUSES,
} from "@/config/schema/enums";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import {
  adminListingRejectReasonField,
  refineAdminListingApproval,
} from "@modules/admin/listings/admin-listing-approval.dto";
import { keptMediaIdsField } from "@modules/listing/listing-update-media.dto";

/** FormData clears send "" / "null"; turn those into null before coerce. */
const emptyToNull = (value: unknown) =>
  value === "" || value === undefined || value === "null" || value === null ? null : value;

const optionalText = (max: number) =>
  z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());

const optionalPositive = z.preprocess(
  emptyToNull,
  z.coerce.number().nonnegative().nullable().optional(),
);

/** Percent discount 0–100; "" / "null" clears. */
const optionalDiscount = z.preprocess(
  emptyToNull,
  z.coerce.number().min(0).max(100).nullable().optional(),
);

const optionalUnit = z.preprocess(emptyToNull, z.enum(PRICE_UNITS).nullable().optional());

const jsonRecord = z.preprocess((value) => {
  if (value == null || value === "") return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}, z.record(z.string(), z.union([z.string(), z.number(), z.null()])).default({}));

const listingCommerceFields = {
  title: z.string().trim().min(3).max(255),
  description: optionalText(5000),
  categoryId: z.preprocess(
    (value) =>
      value === "" || value === "0" || value === 0 || value === "null" || value === null
        ? null
        : value,
    z.coerce.number().int().positive().nullable().optional(),
  ),
  unit: z.enum(PRICE_UNITS).optional(),
  basePrice: optionalPositive,
  discount: optionalDiscount,
  priceUnit: optionalUnit,
  minOrderQty: optionalPositive,
  minOrderUnit: optionalUnit,
  capacityNotes: optionalText(2000),
  capacityAmount: optionalPositive,
  capacityUnit: optionalUnit,
  capacityPeriod: z.preprocess(emptyToNull, z.enum(CAPACITY_PERIODS).nullable().optional()),
  availabilityStatus: z.enum(SUPPLIER_LISTING_AVAILABILITY_STATUSES).default("READY"),
  buyUrl: optionalText(512),
};

const requireMinOrderUnlessBuyLink = (
  data: { buyUrl?: string | null; minOrderQty?: number | null },
  ctx: z.RefinementCtx,
) => {
  const buyUrl = data.buyUrl?.trim() ?? "";
  if (buyUrl) return;
  if (data.minOrderQty == null || !Number.isFinite(data.minOrderQty) || data.minOrderQty <= 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["minOrderQty"],
      message: "حداقل سفارش الزامی است",
    });
  }
};

const ProductListingObjectSchema = z.object({
  ...listingCommerceFields,
  unit: z.enum(PRICE_UNITS).default("TON"),
  variety: optionalText(120),
  grade: optionalText(80),
  originRegion: optionalText(160),
  moistureNotes: optionalText(2000),
  seasonalityNotes: optionalText(2000),
  packagingNotes: optionalText(2000),
  videoPublicId: z.string().trim().uuid().optional(),
});

export const CreateProductListingSchema = ProductListingObjectSchema.superRefine(
  requireMinOrderUnlessBuyLink,
);
export type CreateProductListingSchemaType = z.infer<typeof CreateProductListingSchema>;

const InputsListingObjectSchema = z.object({
  ...listingCommerceFields,
  unit: z.enum(PRICE_UNITS).default("KG"),
  activityCategory: z.enum(INPUTS_ACTIVITY_CATEGORIES),
  brand: optionalText(120),
  originType: z.preprocess(emptyToNull, z.enum(INPUTS_ORIGIN_TYPES).nullable().optional()),
  originCountry: optionalText(120),
  itemCondition: z.preprocess(emptyToNull, z.enum(INPUTS_ITEM_CONDITIONS).nullable().optional()),
  packSize: optionalText(80),
  specs: jsonRecord,
  videoPublicId: z.string().trim().uuid().optional(),
});

export const CreateInputsListingSchema = InputsListingObjectSchema.superRefine(
  requireMinOrderUnlessBuyLink,
);
export type CreateInputsListingSchemaType = z.infer<typeof CreateInputsListingSchema>;

export const CreateEquipmentListingSchema = z.object({
  ...listingCommerceFields,
  unit: z.enum(PRICE_UNITS).default("UNIT"),
  activityCategory: z.enum(EQUIPMENT_ACTIVITY_CATEGORIES),
  brand: optionalText(120),
  originType: z.preprocess(emptyToNull, z.enum(INPUTS_ORIGIN_TYPES).nullable().optional()),
  originCountry: optionalText(120),
  itemCondition: z.enum(EQUIPMENT_ITEM_CONDITIONS).default("NEW"),
  packSize: optionalText(80),
  specs: jsonRecord,
  videoPublicId: z.string().trim().uuid().optional(),
});
export type CreateEquipmentListingSchemaType = z.infer<typeof CreateEquipmentListingSchema>;

export const CreateSupplierListingSchema = CreateProductListingSchema;
export type CreateSupplierListingSchemaType =
  | CreateProductListingSchemaType
  | CreateInputsListingSchemaType
  | CreateEquipmentListingSchemaType;

const adminBusinessIdField = {
  businessId: z.coerce.number().int().positive(),
};

/** Admin create: same listing fields as the supplier manager, plus target business. */
export const AdminCreateProductListingSchema = ProductListingObjectSchema.extend(
  adminBusinessIdField,
).superRefine(requireMinOrderUnlessBuyLink);
export type AdminCreateProductListingSchemaType = z.infer<typeof AdminCreateProductListingSchema>;

export const AdminCreateInputsListingSchema = InputsListingObjectSchema.extend(
  adminBusinessIdField,
).superRefine(requireMinOrderUnlessBuyLink);
export type AdminCreateInputsListingSchemaType = z.infer<typeof AdminCreateInputsListingSchema>;

export const AdminCreateEquipmentListingSchema = CreateEquipmentListingSchema.extend(adminBusinessIdField);
export type AdminCreateEquipmentListingSchemaType = z.infer<typeof AdminCreateEquipmentListingSchema>;

export type AdminCreateSupplierListingSchemaType =
  | AdminCreateProductListingSchemaType
  | AdminCreateInputsListingSchemaType
  | AdminCreateEquipmentListingSchemaType;

export const UpdateProductListingSchema = ProductListingObjectSchema.partial().extend({
  keptMediaIds: keptMediaIdsField,
  status: z.enum(STATUSES).optional(),
  clearVideo: z.preprocess(
    (value) => value === true || value === "true" || value === "1",
    z.boolean().optional(),
  ),
});
export type UpdateProductListingSchemaType = z.infer<typeof UpdateProductListingSchema>;

export const UpdateInputsListingSchema = InputsListingObjectSchema.partial().extend({
  keptMediaIds: keptMediaIdsField,
  status: z.enum(STATUSES).optional(),
  clearVideo: z.preprocess(
    (value) => value === true || value === "true" || value === "1",
    z.boolean().optional(),
  ),
});
export type UpdateInputsListingSchemaType = z.infer<typeof UpdateInputsListingSchema>;

export const UpdateEquipmentListingSchema = CreateEquipmentListingSchema.partial().extend({
  keptMediaIds: keptMediaIdsField,
  status: z.enum(STATUSES).optional(),
  clearVideo: z.preprocess(
    (value) => value === true || value === "true" || value === "1",
    z.boolean().optional(),
  ),
});
export type UpdateEquipmentListingSchemaType = z.infer<typeof UpdateEquipmentListingSchema>;

export const UpdateSupplierListingSchema = UpdateProductListingSchema;
export type UpdateSupplierListingSchemaType =
  | UpdateProductListingSchemaType
  | UpdateInputsListingSchemaType
  | UpdateEquipmentListingSchemaType;

export const SupplierListingIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const PublicSupplierListingQuerySchema = z.object({
  slug: z.string().trim().min(1).max(220).optional(),
});
export type PublicSupplierListingQuerySchemaType = z.infer<typeof PublicSupplierListingQuerySchema>;

export const SupplierListingMineQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(STATUSES).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
});
export type SupplierListingMineQuerySchemaType = z.infer<typeof SupplierListingMineQuerySchema>;

export const AdminSupplierListingListQuerySchema = PaginationQuerySchema.extend({
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  search: z.string().trim().min(1).max(100).optional(),
});
export type AdminSupplierListingListQuerySchemaType = z.infer<typeof AdminSupplierListingListQuerySchema>;

export const AdminSupplierListingReviewSchema = z
  .object({
    approvalStatus: z.enum(APPROVAL_STATUSES),
    approvalRejectReason: adminListingRejectReasonField,
    status: z.enum(STATUSES).optional(),
    publishedAt: z.coerce.date().optional().nullable(),
  })
  .superRefine(refineAdminListingApproval);
export type AdminSupplierListingReviewSchemaType = z.infer<typeof AdminSupplierListingReviewSchema>;
