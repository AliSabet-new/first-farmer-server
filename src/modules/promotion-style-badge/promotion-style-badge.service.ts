import { and, asc, count, eq, sql } from "drizzle-orm";

import { classifiedListings, ownerProductRegistrations, promotionStyleBadges } from "@/config";
import { createError, Errors, patchPayload } from "@/common";
import { AppError, DBService, dbServiceInstance } from "@/core";

import type {
  AdminPromotionStyleBadgeCreateBodyType,
  AdminPromotionStyleBadgeUpdateBodyType,
  PromotionStyleBadgeListQueryType,
} from "@modules/promotion-style-badge/promotion-style-badge.dto";
import { slugifyPromotionStyleBadge } from "@modules/promotion-style-badge/promotion-style-badge.utils";

export class PromotionStyleBadgeService {
  constructor(private readonly db: DBService) {}

  async list(query: PromotionStyleBadgeListQueryType = {}) {
    const where = query.activeOnly ? eq(promotionStyleBadges.isActive, true) : undefined;

    const rows = await this.db.instance
      .select({
        id: promotionStyleBadges.id,
        slug: promotionStyleBadges.slug,
        label: promotionStyleBadges.label,
        iconKey: promotionStyleBadges.iconKey,
        className: promotionStyleBadges.className,
        sortOrder: promotionStyleBadges.sortOrder,
        isActive: promotionStyleBadges.isActive,
      })
      .from(promotionStyleBadges)
      .where(where)
      .orderBy(asc(promotionStyleBadges.sortOrder), asc(promotionStyleBadges.id));

    return rows;
  }

  async findOne(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(promotionStyleBadges)
      .where(eq(promotionStyleBadges.id, id))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
    return row;
  }

  async create(data: AdminPromotionStyleBadgeCreateBodyType) {
    const slug = data.slug?.trim() || slugifyPromotionStyleBadge(data.label);
    await this.assertSlugAvailable(slug);

    const [inserted] = await this.db.instance
      .insert(promotionStyleBadges)
      .values({
        slug,
        label: data.label.trim(),
        iconKey: data.iconKey,
        className: data.className.trim(),
        sortOrder: data.sortOrder ?? (await this.nextSortOrder()),
        isActive: data.isActive ?? true,
      })
      .$returningId();

    return this.findOne(inserted.id);
  }

  async update(id: number, data: AdminPromotionStyleBadgeUpdateBodyType) {
    const current = await this.findOne(id);
    const nextSlug =
      data.slug != null
        ? data.slug.trim() || slugifyPromotionStyleBadge(data.label ?? current.label, current.slug)
        : current.slug;

    if (nextSlug !== current.slug) {
      await this.assertSlugAvailable(nextSlug, id);
    }

    const payload = patchPayload({
      slug: data.slug != null ? nextSlug : undefined,
      label: data.label?.trim(),
      iconKey: data.iconKey,
      className: data.className?.trim(),
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(promotionStyleBadges).set(payload).where(eq(promotionStyleBadges.id, id));
    }

    return this.findOne(id);
  }

  async remove(id: number) {
    const row = await this.findOne(id);
    const usageCount = await this.countUsage(row.slug);

    if (usageCount > 0) {
      throw new AppError(
        "این برچسب در فروش‌های ویژه فعال استفاده شده و قابل حذف نیست. می‌توانید آن را غیرفعال کنید.",
        409,
      );
    }

    await this.db.instance.delete(promotionStyleBadges).where(eq(promotionStyleBadges.id, id));
    return { id, deleted: true };
  }

  async assertActiveSlug(slug?: string | null) {
    const normalized = slug?.trim();
    if (!normalized) {
      throw new AppError("برچسب نمایش فروش ویژه الزامی است.", 400);
    }

    const [row] = await this.db.instance
      .select({ slug: promotionStyleBadges.slug })
      .from(promotionStyleBadges)
      .where(and(eq(promotionStyleBadges.slug, normalized), eq(promotionStyleBadges.isActive, true)))
      .limit(1);

    if (!row) {
      throw new AppError("برچسب فروش ویژه انتخاب‌شده معتبر نیست.", 400);
    }

    return normalized;
  }

  private async countUsage(slug: string) {
    const [classifiedCount] = await this.db.instance
      .select({ total: count() })
      .from(classifiedListings)
      .where(eq(classifiedListings.promotionStyleBadge, slug));

    const [productCount] = await this.db.instance
      .select({ total: count() })
      .from(ownerProductRegistrations)
      .where(eq(ownerProductRegistrations.promotionStyleBadge, slug));

    return Number(classifiedCount?.total ?? 0) + Number(productCount?.total ?? 0);
  }

  private async assertSlugAvailable(slug: string, excludeId?: number) {
    const [row] = await this.db.instance
      .select({ id: promotionStyleBadges.id })
      .from(promotionStyleBadges)
      .where(eq(promotionStyleBadges.slug, slug))
      .limit(1);

    if (row && row.id !== excludeId) {
      throw new AppError("برچسبی با این اسلاگ از قبل وجود دارد.", 409);
    }
  }

  private async nextSortOrder() {
    const [maxRow] = await this.db.instance
      .select({ maxSort: sql<number>`COALESCE(MAX(${promotionStyleBadges.sortOrder}), -1)` })
      .from(promotionStyleBadges)
      .limit(1);

    return Number(maxRow?.maxSort ?? -1) + 1;
  }
}

export const promotionStyleBadgeServiceInstance = new PromotionStyleBadgeService(dbServiceInstance);
