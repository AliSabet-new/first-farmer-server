import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { TICKET_CATEGORIES, TICKET_PRIORITIES } from "@/config/schema/enums";

export const CreateTicketSchema = z.object({
  subject: z.string().trim().min(3).max(255),
  category: z.enum(TICKET_CATEGORIES).default("GENERAL"),
  priority: z.enum(TICKET_PRIORITIES).default("MEDIUM"),
  body: z.string().trim().min(1).max(5000),
  relatedOrderId: z.coerce.number().int().positive().optional(),
  relatedClassifiedListingId: z.coerce.number().int().positive().optional(),
  relatedOwnerProductId: z.coerce.number().int().positive().optional(),
});

export const AddTicketMessageSchema = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const TicketIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const TicketMineQuerySchema = PaginationQuerySchema;

export type CreateTicketSchemaType = z.infer<typeof CreateTicketSchema>;
export type AddTicketMessageSchemaType = z.infer<typeof AddTicketMessageSchema>;
export type TicketMineQuerySchemaType = z.infer<typeof TicketMineQuerySchema>;
