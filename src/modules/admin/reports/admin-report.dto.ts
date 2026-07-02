import { z } from "zod";

import { REPORT_ENTITY_TYPES, REPORT_STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "status"] as const;

export const AdminReportListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(REPORT_STATUSES).optional(),
  entityType: z.enum(REPORT_ENTITY_TYPES).optional(),
  reporterUserId: z.coerce.number().int().positive().optional(),
});

export const AdminReportUpdateBody = z.object({
  status: z.enum(REPORT_STATUSES),
});

export type AdminReportListQueryType = z.infer<typeof AdminReportListQuery>;
export type AdminReportUpdateBodyType = z.infer<typeof AdminReportUpdateBody>;
