import { z } from "zod";

import {
  PRICE_UNITS,
  SUPPLY_DELIVERY_KINDS,
  SUPPLY_DELIVERY_MODES,
  SUPPLY_PRICE_PREFERENCES,
  SUPPLY_REQUEST_STATUSES,
  SUPPLY_VISIBILITIES,
} from "@/config/schema/enums";
import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

const requiredCityId = z.coerce
  .number({ error: "انتخاب محل تحویل الزامی است" })
  .int("انتخاب محل تحویل الزامی است")
  .positive("انتخاب محل تحویل الزامی است");

export const CreateSupplyRequestSchema = z.object({
  visibility: z.enum(SUPPLY_VISIBILITIES).default("OPEN"),
  targetBusinessId: z.coerce.number().int().positive().optional(),
  listingId: z.coerce.number().int().positive().optional(),
  title: z.string().trim().min(3).max(255),
  productType: z.string().trim().max(255).optional().nullable(),
  description: z.string().trim().max(5000).optional().nullable(),
  quantity: z.coerce.number().positive().optional(),
  unit: z.enum(PRICE_UNITS).optional(),
  cityId: requiredCityId,
  deliveryMode: z.enum(SUPPLY_DELIVERY_MODES).default("FLEXIBLE"),
  pricePreference: z.enum(SUPPLY_PRICE_PREFERENCES).default("AWAITING_SUPPLIER"),
  budgetPrice: z.coerce.number().nonnegative().optional().nullable(),
  deadlineAt: z.coerce.date().optional(),
  activityCategories: z
    .preprocess((value) => {
      if (typeof value === "string") {
        const trimmed = value.trim();
        if (!trimmed) return [];
        try {
          return JSON.parse(trimmed) as unknown;
        } catch {
          return [trimmed];
        }
      }
      return value;
    }, z.array(z.string().trim().min(1).max(64)).max(20))
    .optional()
    .default([]),
}).superRefine((data, ctx) => {
  if (data.visibility === "DIRECT" && data.targetBusinessId == null && data.listingId == null) {
    ctx.addIssue({
      code: "custom",
      path: ["targetBusinessId"],
      message: "برای درخواست مستقیم، کسب‌وکار یا محصول را مشخص کنید.",
    });
  }
});
export type CreateSupplyRequestSchemaType = z.infer<typeof CreateSupplyRequestSchema>;

export const CreatePriceInquirySchema = z.object({
  listingId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().positive(),
  message: z.string().trim().max(2000).optional(),
  cityId: requiredCityId,
});
export type CreatePriceInquirySchemaType = z.infer<typeof CreatePriceInquirySchema>;

export const CreateSupplyBidSchema = z.object({
  price: z.coerce.number().positive("قیمت الزامی است"),
  unit: z.enum(PRICE_UNITS).optional().nullable(),
  message: z.string().trim().max(2000).optional().nullable(),
  availableQty: z.coerce.number().positive().optional().nullable(),
  deliveryDays: z.coerce.number().int().min(0).max(365).optional().nullable(),
  deliveryKind: z.enum(SUPPLY_DELIVERY_KINDS, { error: "نوع تحویل را انتخاب کنید" }),
  listingId: z.coerce.number().int().positive().optional().nullable(),
  depositAmount: z.coerce.number().nonnegative().optional().nullable(),
});
export type CreateSupplyBidSchemaType = z.infer<typeof CreateSupplyBidSchema>;

export const UpdateSupplyBidSchema = CreateSupplyBidSchema.partial();
export type UpdateSupplyBidSchemaType = z.infer<typeof UpdateSupplyBidSchema>;

export const SupplyIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const SupplyMineQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SUPPLY_REQUEST_STATUSES).optional(),
  requestKind: z.enum(["RFP", "PRICE_INQUIRY"]).optional(),
});
export type SupplyMineQuerySchemaType = z.infer<typeof SupplyMineQuerySchema>;

export const SupplyOrdersMineQuerySchema = PaginationQuerySchema.extend({
  role: z.enum(["buyer", "supplier"]).default("buyer"),
});
export type SupplyOrdersMineQuerySchemaType = z.infer<typeof SupplyOrdersMineQuerySchema>;

export const AdminSupplyRequestReviewSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(2000).optional(),
});
export type AdminSupplyRequestReviewSchemaType = z.infer<typeof AdminSupplyRequestReviewSchema>;

export const AdminSupplyRequestListQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(SUPPLY_REQUEST_STATUSES).optional(),
  approvalStatus: z.enum(["APPROVED", "PENDING", "REJECTED"]).optional(),
  search: z.string().trim().max(150).optional(),
});
export type AdminSupplyRequestListQuerySchemaType = z.infer<typeof AdminSupplyRequestListQuerySchema>;

export const PatchSupplyOrderSchema = z.object({
  status: z.enum(["COMPLETED", "CANCELLED"]),
  /** Optional note when cancelling (contact-only or unpaid escrow). */
  cancelReason: z.string().trim().max(500).optional(),
});
export type PatchSupplyOrderSchemaType = z.infer<typeof PatchSupplyOrderSchema>;

export const AcceptSupplyBidSchema = z.object({
  bidId: z.coerce.number().int().positive(),
});
export type AcceptSupplyBidSchemaType = z.infer<typeof AcceptSupplyBidSchema>;
