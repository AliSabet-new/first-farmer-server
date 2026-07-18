import { categories } from "@/config";

export const CATEGORY_LIST_SELECT = {
  id: categories.id,
  parentId: categories.parentId,
  domain: categories.domain,
  name: categories.name,
  slug: categories.slug,
  icon: categories.icon,
  sortOrder: categories.sortOrder,
  status: categories.status,
  attributeFields: categories.attributeFields,
};

export const CATEGORY_DETAIL_SELECT = {
  ...CATEGORY_LIST_SELECT,
  createdAt: categories.createdAt,
  updatedAt: categories.updatedAt,
};

export const DEFAULT_CATEGORY_ICON = "public/categories/default-icon.webp";

export type CategoryTreeNode = {
  id: number;
  parentId: number | null;
  domain: string;
  name: string;
  slug: string;
  icon: string | null;
  sortOrder: number;
  attributeFields: unknown;
  children: CategoryTreeNode[];
};
