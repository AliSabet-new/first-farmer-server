import { z } from "zod";

export const CATEGORY_EXPORT_TYPES = ["AD", "PRODUCT", "ALL"] as const;

export const AdminCategoryExportQuery = z.object({
  categoryId: z.coerce.number().int().positive(),
  type: z.enum(CATEGORY_EXPORT_TYPES),
  /** Optional substring of the ad or product title. Empty means every title in the category. */
  title: z.string().trim().min(1).max(100).optional(),
});

export type AdminCategoryExportQueryType = z.infer<typeof AdminCategoryExportQuery>;
export type CategoryExportType = (typeof CATEGORY_EXPORT_TYPES)[number];
