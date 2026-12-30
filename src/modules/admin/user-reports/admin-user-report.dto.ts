import { z } from "zod";

import { APPROVAL_STATUSES, STATUSES } from "@/config/schema/enums";

const sortBy = z
  .enum(["phone", "title", "status", "approvalStatus", "expiresAt", "productCount"])
  .default("phone");

export const AdminUserProductReportQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy,
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  minProducts: z.coerce.number().int().min(1).max(100_000).default(5),
  productStatus: z.enum(["all", "active", "expired"]).default("all"),
  userStatus: z.enum(["all", ...STATUSES]).default("all"),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
});

const adSortBy = z
  .enum(["userId", "phone", "title", "status", "approvalStatus", "createdAt", "expiresAt", "adCount"])
  .default("createdAt");

export const AdminUserAdReportQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: adSortBy,
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  minAds: z.coerce.number().int().min(1).max(100_000).default(5),
  adStatus: z.enum(["all", "active", "expired"]).default("all"),
  userStatus: z.enum(["all", ...STATUSES]).default("all"),
  approvalStatus: z.enum(APPROVAL_STATUSES).optional(),
});

export type AdminUserProductReportQueryType = z.infer<typeof AdminUserProductReportQuery>;
export type AdminUserAdReportQueryType = z.infer<typeof AdminUserAdReportQuery>;
