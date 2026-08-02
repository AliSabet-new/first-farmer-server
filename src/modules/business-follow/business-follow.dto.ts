import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

export const BusinessFollowBodySchema = z.object({
  businessId: z.coerce.number().int().positive(),
});

export const BusinessFollowCheckQuerySchema = z.object({
  businessIds: z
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

export const BusinessFollowFollowingListQuerySchema = PaginationQuerySchema.extend({
  userId: z.coerce.number().int().positive().optional(),
});

export const BusinessFollowFollowersListQuerySchema = PaginationQuerySchema.extend({
  businessId: z.coerce.number().int().positive(),
});

export type BusinessFollowBodySchemaType = z.infer<typeof BusinessFollowBodySchema>;
export type BusinessFollowCheckQuerySchemaType = z.infer<typeof BusinessFollowCheckQuerySchema>;
export type BusinessFollowFollowingListQuerySchemaType = z.infer<typeof BusinessFollowFollowingListQuerySchema>;
export type BusinessFollowFollowersListQuerySchemaType = z.infer<typeof BusinessFollowFollowersListQuerySchema>;
