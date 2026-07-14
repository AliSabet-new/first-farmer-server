import { z } from "zod";

import { BUSINESS_PROFILE_STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "name", "status"] as const;

export const AdminBusinessListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(BUSINESS_PROFILE_STATUSES).optional(),
});

export const AdminBusinessStatusBody = z.object({
  status: z.enum(BUSINESS_PROFILE_STATUSES),
});

export type AdminBusinessListQueryType = z.infer<typeof AdminBusinessListQuery>;
export type AdminBusinessStatusBodyType = z.infer<typeof AdminBusinessStatusBody>;
