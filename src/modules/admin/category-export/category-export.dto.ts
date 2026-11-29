import { z } from "zod";

export const CATEGORY_EXPORT_TYPES = ["AD", "PRODUCT", "ALL"] as const;

export const AdminCategoryExportQuery = z.object({
  categoryId: z.coerce.number().int().positive(),
  type: z.enum(CATEGORY_EXPORT_TYPES),
});

export type AdminCategoryExportQueryType = z.infer<typeof AdminCategoryExportQuery>;
export type CategoryExportType = (typeof CATEGORY_EXPORT_TYPES)[number];
