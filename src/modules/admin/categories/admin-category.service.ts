import type { AnyColumn } from "drizzle-orm";
import { and, asc, count, desc, eq, isNull, like, or } from "drizzle-orm";

import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { categories } from "@/config";
import { createError, createErrorWithMessage, Errors, patchPayload } from "@/common";
import type { DbOrTx } from "@/common/types/db.types";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import {
  adminListingContactsService,
  type ListingContactKind,
} from "@modules/admin/listings/admin-listing-contacts.service";
import { CATEGORY_DETAIL_SELECT, CATEGORY_LIST_SELECT } from "@modules/category/category.constants";
import { invalidateCategorySubtreeCache } from "@modules/category/category-subtree.utils";
import { resolveUniqueCategorySlug, type CategoryDomain } from "@modules/category/category.utils";

import type {
  AdminCategoryCreateBodyType,
  AdminCategoryListQueryType,
  AdminCategoryUpdateBodyType,
} from "@modules/admin/categories/admin-category.dto";

const SORT_MAP: Record<string, AnyColumn> = {
  createdAt: categories.createdAt,
  id: categories.id,
  name: categories.name,
  sortOrder: categories.sortOrder,
  domain: categories.domain,
};

type ImagePayload = { icon?: string | null };

export class AdminCategoryService {
  constructor(private readonly db: DBService) {}

  async find(query: AdminCategoryListQueryType) {
    const { page, limit, sort, order } = query;
    const where = this.buildFilters(query);
    const orderBy = order === "asc" ? asc(SORT_MAP[sort]) : desc(SORT_MAP[sort]);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select(CATEGORY_LIST_SELECT)
        .from(categories)
        .where(where)
        .orderBy(orderBy)
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(categories).where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async findOne(id: number) {
    return this.findOneFrom(this.db.instance, id);
  }

  async create(data: AdminCategoryCreateBodyType, images: ImagePayload = {}) {
    if (data.parentId != null) await this.assertParent(data.parentId, data.domain);

    return this.db.instance.transaction(async (tx) => {
      const slug = await resolveUniqueCategorySlug(tx, data.domain, data.name);

      try {
        const [inserted] = await tx
          .insert(categories)
          .values({
            domain: data.domain,
            parentId: data.parentId ?? null,
            name: data.name,
            slug,
            icon: images.icon ?? null,
            status: data.status ?? "ACTIVE",
            sortOrder: data.sortOrder ?? 0,
          })
          .$returningId();

        return this.findOneFrom(tx, inserted.id);
      } catch (error) {
        this.throwWriteError(error);
      }
    }).finally(() => invalidateCategorySubtreeCache(data.domain));
  }

  async update(id: number, data: AdminCategoryUpdateBodyType, images: ImagePayload = {}) {
    await this.assertExists(id);

    const [current] = await this.db.instance
      .select({ domain: categories.domain })
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const domain = data.domain ?? current.domain;

    if (data.parentId != null) {
      if (data.parentId === id) {
        throw createErrorWithMessage(Errors.BadRequest, "دسته‌بندی نمی‌تواند والد خودش باشد.");
      }
      await this.assertParent(data.parentId, domain);
    }

    return this.db.instance.transaction(async (tx) => {
      let slug: string | undefined;
      if (data.name != null || data.domain != null) {
        const [row] = await tx
          .select({ name: categories.name, slug: categories.slug })
          .from(categories)
          .where(eq(categories.id, id))
          .limit(1);

        if (!row) throw createError(Errors.NotFound);

        slug = await resolveUniqueCategorySlug(
          tx,
          domain,
          data.name ?? row.name,
          undefined,
          id,
        );
      }

      const payload = patchPayload({
        domain: data.domain,
        parentId: data.parentId,
        name: data.name,
        slug,
        icon: images.icon,
        status: data.status,
        sortOrder: data.sortOrder,
      });

      if (Object.keys(payload).length === 0) return this.findOneFrom(tx, id);

      try {
        await tx.update(categories).set(payload).where(eq(categories.id, id));
        return this.findOneFrom(tx, id);
      } catch (error) {
        this.throwWriteError(error);
      }
    }).finally(() => invalidateCategorySubtreeCache(domain));
  }

  /** Title and phone of every ad or product in this category, expired and active. */
  async listTitles(id: number, type: ListingContactKind) {
    const [category] = await this.db.instance
      .select({ domain: categories.domain })
      .from(categories)
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);

    if (!category) throw createError(Errors.NotFound);
    if (category.domain !== type) {
      throw createErrorWithMessage(Errors.BadRequest, "نوع با دامنه این دسته‌بندی یکی نیست.");
    }

    return adminListingContactsService.listByCategory(type, id);
  }

  async remove(id: number) {
    const [current] = await this.db.instance
      .select({ domain: categories.domain })
      .from(categories)
      .where(eq(categories.id, id))
      .limit(1);

    await this.assertExists(id);
    await this.db.instance.update(categories).set({ deletedAt: new Date() }).where(eq(categories.id, id));
    if (current) invalidateCategorySubtreeCache(current.domain as CategoryDomain);
    return { id, deleted: true };
  }

  private buildFilters(query: AdminCategoryListQueryType) {
    const { search, status, domain, parentId, root } = query;

    return and(
      isNull(categories.deletedAt),
      domain ? eq(categories.domain, domain) : undefined,
      status ? eq(categories.status, status) : undefined,
      parentId ? eq(categories.parentId, parentId) : undefined,
      root === true ? isNull(categories.parentId) : undefined,
      root === false ? categories.parentId : undefined,
      persianContainsWhere([categories.name, categories.slug], search),
    );
  }

  private async assertExists(id: number) {
    const [row] = await this.db.instance
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
  }

  private async findOneFrom(tx: DbOrTx, id: number) {
    const [row] = await tx
      .select(CATEGORY_DETAIL_SELECT)
      .from(categories)
      .where(and(eq(categories.id, id), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const children = await tx
      .select(CATEGORY_LIST_SELECT)
      .from(categories)
      .where(and(eq(categories.parentId, id), isNull(categories.deletedAt)))
      .orderBy(asc(categories.sortOrder));

    return { ...row, children };
  }

  private async assertParent(parentId: number, domain: CategoryDomain) {
    const [row] = await this.db.instance
      .select({ id: categories.id, domain: categories.domain })
      .from(categories)
      .where(and(eq(categories.id, parentId), isNull(categories.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
    if (row.domain !== domain) {
      throw createErrorWithMessage(Errors.BadRequest, "والد باید در همان دامنه دسته‌بندی باشد.");
    }
  }

  private throwWriteError(error: unknown): never {
    if (error instanceof Error && "code" in error && (error as NodeJS.ErrnoException).code === "ER_DUP_ENTRY") {
      throw createErrorWithMessage(Errors.Conflict, "نام یا اسلاگ دسته‌بندی در این دامنه تکراری است.");
    }
    throw error;
  }
}

export const adminCategoryService = new AdminCategoryService(dbServiceInstance);
