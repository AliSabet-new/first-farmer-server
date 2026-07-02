import { z } from "zod";

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type PaginationQuerySchemaType = z.infer<typeof PaginationQuerySchema>;

export function buildPagePagination(page: number, limit: number, total: number) {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page + 1 < totalPages,
    hasPreviousPage: page > 0,
  };
}
