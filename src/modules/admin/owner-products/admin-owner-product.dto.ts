import { z } from "zod";

import { APPROVAL_STATUSES, STATUSES } from "@/config/schema/enums";
import { iranPhoneSchema } from "@/common/utils/phone";
import {
  CreateOwnerProductBaseSchema,
  OwnerProductProcessStatusSchema,
  ownerProductPatchFieldOverrides,
  refineNegotiablePrice,
  refineProcessStatusHarvestDate,
  refineProcessStatusMapLocation,
} from "@modules/owner-product/owner-product.dto";
import { refinePartialNegotiablePrice } from "@modules/classified-listing/classified-listing.dto";
import {
  adminListingRejectReasonField,
  refineAdminListingApproval,
} from "@modules/admin/listings/admin-listing-approval.dto";
import {
  adminListingOwnerCreateFields,
  refineAdminListingOwner,
} from "@modules/admin/listings/admin-listing-owner.dto";

const SORTABLE = ["createdAt", "id", "publishedAt", "approvalStatus"] as const;

export const AdminOwnerProductListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("publishedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  expiry: z.enum(["all", "active", "expired"]).optional().default("all"),
});

export const AdminOwnerProductUpdateBody = z
  .object({
    ...CreateOwnerProductBaseSchema.partial().shape,
    ...ownerProductPatchFieldOverrides,
    description: z
      .string()
      .trim()
      .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
      .max(5000)
      .nullish(),
    weight: z.coerce.number().positive("مقدار باید بیشتر از صفر باشد").nullish(),
    processStatus: OwnerProductProcessStatusSchema.nullish(),
    phone: iranPhoneSchema.nullish(),
    userId: z.coerce.number().int().positive().optional(),
    approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
    approvalRejectReason: adminListingRejectReasonField,
    status: z.enum(STATUSES).optional(),
    publishedAt: z.coerce.date().optional().nullable(),
    expiresAt: z.preprocess(
      (value) => (value === "" || value == null ? null : value),
      z.coerce.date().nullable().optional(),
    ),
  })
  .superRefine(refineAdminListingApproval)
  .superRefine(refinePartialNegotiablePrice)
  .superRefine((data, ctx) => {
    if (data.processStatus !== undefined || data.harvestedAt !== undefined) {
      refineProcessStatusHarvestDate(data, ctx);
    }
  })
  .superRefine((data, ctx) => {
    if (data.processStatus === "BEFORE_HARVEST") {
      if (data.latitude !== undefined || data.longitude !== undefined) {
        refineProcessStatusMapLocation(data, ctx);
      }
    }
  });

export const AdminOwnerProductCreateBody = CreateOwnerProductBaseSchema.extend({
  ...adminListingOwnerCreateFields,
  expiresAt: z.preprocess(
    (value) => (value === "" || value == null ? null : value),
    z.coerce.date().nullable().optional(),
  ),
})
  .superRefine(refineNegotiablePrice)
  .superRefine(refineProcessStatusHarvestDate)
  .superRefine(refineProcessStatusMapLocation)
  .superRefine(refineAdminListingOwner);

export type AdminOwnerProductListQueryType = z.infer<typeof AdminOwnerProductListQuery>;
export type AdminOwnerProductUpdateBodyType = z.infer<typeof AdminOwnerProductUpdateBody>;
export type AdminOwnerProductCreateBodyType = z.infer<typeof AdminOwnerProductCreateBody>;
