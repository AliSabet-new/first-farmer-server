import { and, asc, eq, inArray, isNull } from "drizzle-orm";

import { adminDepartments, adminPermissions, adminStaffPermissions } from "@/config";
import { createError, Errors } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import {
  isAdminPermission,
  resolveAdminPermissions,
  type AdminPermission,
} from "@modules/admin/admin-permissions";

export type StaffPermissionGrant = {
  id: number;
  slug: AdminPermission;
  departmentId: number;
};

export class AdminStaffPermissionService {
  constructor(private readonly db: DBService) {}

  async listGrantSlugsForUser(userId: number): Promise<string[]> {
    const rows = await this.db.instance
      .select({ slug: adminPermissions.slug })
      .from(adminStaffPermissions)
      .innerJoin(adminPermissions, eq(adminStaffPermissions.permissionId, adminPermissions.id))
      .where(and(eq(adminStaffPermissions.userId, userId), isNull(adminPermissions.deletedAt)));

    return rows.map((row) => row.slug);
  }

  async resolveForUser(userId: number, role?: string | null): Promise<readonly AdminPermission[]> {
    if (role === "SUPER_ADMIN" || role === "ADMIN") {
      return resolveAdminPermissions(role, []);
    }
    if (role !== "STAFF") return [];
    const slugs = await this.listGrantSlugsForUser(userId);
    return resolveAdminPermissions("STAFF", slugs);
  }

  async listGrantsForUser(userId: number): Promise<StaffPermissionGrant[]> {
    const rows = await this.db.instance
      .select({
        id: adminPermissions.id,
        slug: adminPermissions.slug,
        departmentId: adminPermissions.departmentId,
      })
      .from(adminStaffPermissions)
      .innerJoin(adminPermissions, eq(adminStaffPermissions.permissionId, adminPermissions.id))
      .where(and(eq(adminStaffPermissions.userId, userId), isNull(adminPermissions.deletedAt)))
      .orderBy(asc(adminPermissions.departmentId), asc(adminPermissions.sortOrder));

    return rows
      .filter((row): row is typeof row & { slug: AdminPermission } => isAdminPermission(row.slug))
      .map((row) => ({ id: row.id, slug: row.slug, departmentId: row.departmentId }));
  }

  async getCatalog() {
    const [departments, permissions] = await Promise.all([
      this.db.instance
        .select({
          id: adminDepartments.id,
          slug: adminDepartments.slug,
          labelFa: adminDepartments.labelFa,
          sortOrder: adminDepartments.sortOrder,
        })
        .from(adminDepartments)
        .where(isNull(adminDepartments.deletedAt))
        .orderBy(asc(adminDepartments.sortOrder), asc(adminDepartments.id)),
      this.db.instance
        .select({
          id: adminPermissions.id,
          departmentId: adminPermissions.departmentId,
          slug: adminPermissions.slug,
          labelFa: adminPermissions.labelFa,
          sortOrder: adminPermissions.sortOrder,
        })
        .from(adminPermissions)
        .where(isNull(adminPermissions.deletedAt))
        .orderBy(asc(adminPermissions.sortOrder), asc(adminPermissions.id)),
    ]);

    return departments.map((department) => ({
      ...department,
      permissions: permissions
        .filter((permission) => permission.departmentId === department.id && permission.slug !== "users")
        .map((permission) => ({
          id: permission.id,
          slug: permission.slug,
          labelFa: permission.labelFa,
          sortOrder: permission.sortOrder,
        })),
    }));
  }

  /**
   * Replace STAFF grants in a transaction. Rejects unknown ids and the `users` slug.
   * Clears all grants when permissionIds is empty or role is not STAFF.
   */
  async replaceGrants(params: {
    userId: number;
    permissionIds: number[];
    grantedByUserId: number;
    role: string | null | undefined;
  }) {
    const { userId, grantedByUserId, role } = params;
    const permissionIds = [...new Set(params.permissionIds)];

    if (role !== "STAFF") {
      await this.db.instance
        .delete(adminStaffPermissions)
        .where(eq(adminStaffPermissions.userId, userId));
      return;
    }

    if (permissionIds.length === 0) {
      await this.db.instance
        .delete(adminStaffPermissions)
        .where(eq(adminStaffPermissions.userId, userId));
      return;
    }

    const rows = await this.db.instance
      .select({
        id: adminPermissions.id,
        slug: adminPermissions.slug,
      })
      .from(adminPermissions)
      .where(and(inArray(adminPermissions.id, permissionIds), isNull(adminPermissions.deletedAt)));

    if (rows.length !== permissionIds.length) {
      throw createError(Errors.Validation);
    }
    if (rows.some((row) => row.slug === "users")) {
      throw createError(Errors.Forbidden);
    }

    await this.db.instance.transaction(async (tx) => {
      await tx.delete(adminStaffPermissions).where(eq(adminStaffPermissions.userId, userId));
      await tx.insert(adminStaffPermissions).values(
        rows.map((row) => ({
          userId,
          permissionId: row.id,
          grantedByUserId,
        })),
      );
    });
  }
}

export const adminStaffPermissionService = new AdminStaffPermissionService(dbServiceInstance);
