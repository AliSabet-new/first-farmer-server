import { createError, Errors } from "@/common";
import { hasAdminPermission, type AdminPermission } from "@modules/admin/admin-permissions";

import type { CategoryExportType } from "@modules/admin/category-export/category-export.dto";

const REQUIRED_PERMISSION: Record<Exclude<CategoryExportType, "ALL">, AdminPermission> = {
  AD: "classified-listings",
  PRODUCT: "owner-products",
};

/** Opening the picker requires access to ads, products, or both. */
export function assertCategoryExportCatalogAccess(permissions: readonly string[] | undefined): void {
  const canExport =
    hasAdminPermission(permissions, REQUIRED_PERMISSION.AD) ||
    hasAdminPermission(permissions, REQUIRED_PERMISSION.PRODUCT);
  if (!canExport) throw createError(Errors.Forbidden);
}

/** Phone export follows the module that owns the record, not the category catalog permission. */
export function assertCategoryExportAccess(
  permissions: readonly string[] | undefined,
  type: CategoryExportType,
): void {
  const required: AdminPermission[] =
    type === "ALL" ? [REQUIRED_PERMISSION.AD, REQUIRED_PERMISSION.PRODUCT] : [REQUIRED_PERMISSION[type]];

  for (const permission of required) {
    if (!hasAdminPermission(permissions, permission)) throw createError(Errors.Forbidden);
  }
}
