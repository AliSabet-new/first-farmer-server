import { z } from "zod";

import { CATEGORY_DOMAINS } from "@/config/schema/enums";

export const CategoryListQuerySchema = z.object({
  domain: z.enum(CATEGORY_DOMAINS),
  parentId: z.coerce.number().int().positive().optional(),
  root: z.coerce.boolean().optional(),
});

export const CategoryTreeQuerySchema = z.object({
  domain: z.enum(CATEGORY_DOMAINS),
});

export const CategoryIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type CategoryListQuerySchemaType = z.infer<typeof CategoryListQuerySchema>;
export type CategoryTreeQuerySchemaType = z.infer<typeof CategoryTreeQuerySchema>;
