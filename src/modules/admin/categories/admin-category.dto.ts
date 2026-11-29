import { z } from "zod";

import { CATEGORY_DOMAINS, STATUSES } from "@/config/schema/enums";

const SORTABLE = ["createdAt", "id", "name", "sortOrder", "domain"] as const;

/** FormData sends "" / "null" for cleared parent; coerce those to null. */
const nullableParentId = z.preprocess((value) => {
  if (value === undefined) return undefined;
  if (value === null || value === "" || value === "null") return null;
  return value;
}, z.coerce.number().int().positive().nullable().optional());

export const AdminCategoryItemsQuery = z.object({
  type: z.enum(["CLASSIFIED", "OWNER_PRODUCT"]),
});

export const AdminCategoryListQuery = z.object({
  page: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORTABLE).default("sortOrder"),
  order: z.enum(["asc", "desc"]).default("asc"),
  search: z.string().trim().min(1).max(100).optional(),
  domain: z.enum(CATEGORY_DOMAINS).optional(),
  status: z.enum(STATUSES).optional(),
  parentId: z.coerce.number().int().positive().optional(),
  root: z.coerce.boolean().optional(),
});

const categoryFields = {
  domain: z.enum(CATEGORY_DOMAINS),
  parentId: nullableParentId,
  name: z.string().trim().min(1).max(150),
  slug: z.string().trim().min(1).max(150).optional(),
  status: z.enum(STATUSES).optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  clearIcon: z.coerce.boolean().optional(),
};

export const AdminCategoryCreateBody = z.object(categoryFields);
export const AdminCategoryUpdateBody = z
  .object({
    domain: z.enum(CATEGORY_DOMAINS).optional(),
    parentId: nullableParentId,
    name: z.string().trim().min(1).max(150).optional(),
    slug: z.string().trim().min(1).max(150).optional(),
    status: z.enum(STATUSES).optional(),
    sortOrder: z.coerce.number().int().min(0).optional(),
    clearIcon: z.coerce.boolean().optional(),
  });

export type AdminCategoryItemsQueryType = z.infer<typeof AdminCategoryItemsQuery>;
export type AdminCategoryListQueryType = z.infer<typeof AdminCategoryListQuery>;
export type AdminCategoryCreateBodyType = z.infer<typeof AdminCategoryCreateBody>;
export type AdminCategoryUpdateBodyType = z.infer<typeof AdminCategoryUpdateBody>;
