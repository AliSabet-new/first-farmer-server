import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

export const FollowUserBodySchema = z.object({
  followingId: z.coerce.number().int().positive(),
});

export const FollowCheckQuerySchema = z.object({
  userIds: z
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

export const FollowListQuerySchema = PaginationQuerySchema.extend({
  userId: z.coerce.number().int().positive().optional(),
});

export const PublicUserParamsSchema = z.object({
  userId: z.coerce.number().int().positive(),
});

export type FollowUserBodySchemaType = z.infer<typeof FollowUserBodySchema>;
export type FollowCheckQuerySchemaType = z.infer<typeof FollowCheckQuerySchema>;
export type FollowListQuerySchemaType = z.infer<typeof FollowListQuerySchema>;
export type PublicUserParamsSchemaType = z.infer<typeof PublicUserParamsSchema>;
