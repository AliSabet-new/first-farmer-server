import { z } from "zod";

import { TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES } from "@/config/schema";

const SORTABLE = ["createdAt", "id", "priority", "status"] as const;

export const AdminTicketListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  search: z.string().trim().min(1).max(100).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  userId: z.coerce.number().int().positive().optional(),
  assignedToId: z.coerce.number().int().positive().optional(),
});

export const AdminTicketUpdateBody = z.object({
  subject: z.string().trim().min(1).max(255).optional(),
  category: z.enum(TICKET_CATEGORIES).optional(),
  priority: z.enum(TICKET_PRIORITIES).optional(),
  status: z.enum(TICKET_STATUSES).optional(),
  assignedToId: z.coerce.number().int().positive().optional().nullable(),
});

export const AdminAddTicketMessageBody = z.object({
  body: z.string().trim().min(1).max(5000),
  isInternal: z.coerce.boolean().default(false),
});

export type AdminTicketListQueryType = z.infer<typeof AdminTicketListQuery>;
export type AdminTicketUpdateBodyType = z.infer<typeof AdminTicketUpdateBody>;
export type AdminAddTicketMessageBodyType = z.infer<typeof AdminAddTicketMessageBody>;
