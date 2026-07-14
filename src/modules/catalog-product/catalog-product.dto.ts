import { z } from "zod";

import { PaginationQuerySchema } from "@/common/dto/pagination-query.dto";

export const CatalogProductListQuerySchema = PaginationQuerySchema;
export type CatalogProductListQuerySchemaType = z.infer<typeof CatalogProductListQuerySchema>;
