import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

export const EventListQuerySchema = PaginationQuerySchema.extend({
  category: z.string().trim().min(1).max(100).optional(),
});

export const EventIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type EventListQuerySchemaType = z.infer<typeof EventListQuerySchema>;
export type EventIdParamSchemaType = z.infer<typeof EventIdParamSchema>;
