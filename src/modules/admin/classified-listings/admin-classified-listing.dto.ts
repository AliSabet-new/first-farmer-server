import { z } from "zod";

import { APPROVAL_STATUSES, LISTING_TYPES, STATUSES } from "@/config/schema/enums";
import { iranPhoneSchema } from "@/common/utils/phone";
import {
  CreateClassifiedListingBaseSchema,
  classifiedListingPatchFieldOverrides,
  refineNegotiablePrice,
  refinePartialNegotiablePrice,
} from "@modules/classified-listing/classified-listing.dto";
import {
  adminListingRejectReasonField,
  refineAdminListingApproval,
} from "@modules/admin/listings/admin-listing-approval.dto";
import {
  adminListingOwnerCreateFields,
  refineAdminListingOwner,
} from "@modules/admin/listings/admin-listing-owner.dto";

const SORTABLE = ["createdAt", "id", "publishedAt", "approvalStatus"] as const;

export const AdminClassifiedListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("publishedAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
  status: z.enum(STATUSES).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  cityId: z.coerce.number().int().positive().optional(),
  provinceId: z.coerce.number().int().positive().optional(),
  userId: z.coerce.number().int().positive().optional(),
  listingType: z.enum(LISTING_TYPES).optional(),
  expiry: z.enum(["all", "active", "expired"]).optional().default("all"),
});

export const AdminClassifiedUpdateBody = z
  .object({
    ...CreateClassifiedListingBaseSchema.partial().shape,
    ...classifiedListingPatchFieldOverrides,
    description: z
      .string()
      .trim()
      .min(10, "توضیحات باید حداقل ۱۰ کاراکتر باشد")
      .max(5000)
      .nullish(),
    contactPhone: z.preprocess(
      (value) => (value === "" ? undefined : value),
      iranPhoneSchema.nullish(),
    ),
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
  .superRefine(refinePartialNegotiablePrice);

export const AdminClassifiedCreateBody = CreateClassifiedListingBaseSchema.extend({
  ...adminListingOwnerCreateFields,
  expiresAt: z.preprocess(
    (value) => (value === "" || value == null ? null : value),
    z.coerce.date().nullable().optional(),
  ),
})
  .superRefine(refineNegotiablePrice)
  .superRefine(refineAdminListingOwner);

export type AdminClassifiedListQueryType = z.infer<typeof AdminClassifiedListQuery>;
export type AdminClassifiedUpdateBodyType = z.infer<typeof AdminClassifiedUpdateBody>;
export type AdminClassifiedCreateBodyType = z.infer<typeof AdminClassifiedCreateBody>;
