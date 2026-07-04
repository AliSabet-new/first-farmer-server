import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";
import { SAVE_ENTITY_TYPES } from "@/config/schema/enums";

export const SaveEntityBodySchema = z.object({
  entityType: z.enum(SAVE_ENTITY_TYPES),
  entityId: z.coerce.number().int().positive(),
});

export const SavedItemCheckQuerySchema = z.object({
  entityType: z.enum(SAVE_ENTITY_TYPES),
  entityIds: z
    .string()
    .trim()
    .min(1)
    .transform((value) =>
      value
        .split(",")
        .map((part) => Number.parseInt(part.trim(), 10))
        .filter((id) => Number.isInteger(id) && id > 0),
    )
    .pipe(z.array(z.number().int().positive()).min(1).max(100)),
});

export const SavedItemMineQuerySchema = PaginationQuerySchema.extend({
  entityType: z.enum(SAVE_ENTITY_TYPES).optional(),
});

export type SaveEntityBodySchemaType = z.infer<typeof SaveEntityBodySchema>;
export type SavedItemCheckQuerySchemaType = z.infer<typeof SavedItemCheckQuerySchema>;
export type SavedItemMineQuerySchemaType = z.infer<typeof SavedItemMineQuerySchema>;
