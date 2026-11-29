import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { categories, classifiedListings, ownerProductRegistrations, users } from "@/config";
import { createError, Errors } from "@/common";
import { DBService, dbServiceInstance } from "@/core";
import { collectCategorySubtreeIds } from "@modules/category/category-subtree.utils";
import type { CategoryDomain } from "@modules/category/category.utils";

export type ListingContactKind = "CLASSIFIED" | "OWNER_PRODUCT";

export type ListingContactItem = {
  id: number;
  title: string | null;
  phone: string | null;
};

const KIND_DOMAIN: Record<ListingContactKind, CategoryDomain> = {
  CLASSIFIED: "CLASSIFIED",
  OWNER_PRODUCT: "OWNER_PRODUCT",
};

export class AdminListingContactsService {
  constructor(private readonly db: DBService) {}

  /**
   * Every non-deleted ad or product in the category and its descendants,
   * whether the public window is still open or already expired.
   * Phone is the listing contact number, falling back to the owner's account phone.
   */
  async listByCategory(kind: ListingContactKind, categoryId: number) {
    const categoryIds = await this.resolveCategoryIds(KIND_DOMAIN[kind], categoryId);
    const items =
      kind === "CLASSIFIED" ? await this.listClassified(categoryIds) : await this.listOwnerProducts(categoryIds);
    return { items };
  }

  private async resolveCategoryIds(domain: CategoryDomain, categoryId: number) {
    const rows = await this.db.instance
      .select({
        id: categories.id,
        parentId: categories.parentId,
      })
      .from(categories)
      .where(and(eq(categories.domain, domain), isNull(categories.deletedAt)));

    const ids = collectCategorySubtreeIds(rows, categoryId);
    if (ids.length === 0) throw createError(Errors.NotFound);
    return ids;
  }

  private async listClassified(categoryIds: number[]): Promise<ListingContactItem[]> {
    return this.db.instance
      .select({
        id: classifiedListings.id,
        title: classifiedListings.title,
        phone: sql<string | null>`coalesce(${classifiedListings.contactPhone}, ${users.phone})`,
      })
      .from(classifiedListings)
      .innerJoin(users, eq(classifiedListings.userId, users.id))
      .where(and(inArray(classifiedListings.categoryId, categoryIds), isNull(classifiedListings.deletedAt)))
      .orderBy(asc(classifiedListings.id));
  }

  private async listOwnerProducts(categoryIds: number[]): Promise<ListingContactItem[]> {
    return this.db.instance
      .select({
        id: ownerProductRegistrations.id,
        title: ownerProductRegistrations.title,
        phone: sql<string | null>`coalesce(${ownerProductRegistrations.phone}, ${users.phone})`,
      })
      .from(ownerProductRegistrations)
      .innerJoin(users, eq(ownerProductRegistrations.userId, users.id))
      .where(
        and(inArray(ownerProductRegistrations.categoryId, categoryIds), isNull(ownerProductRegistrations.deletedAt)),
      )
      .orderBy(asc(ownerProductRegistrations.id));
  }
}

export const adminListingContactsService = new AdminListingContactsService(dbServiceInstance);
