import { and, asc, count, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";

import { marketHubs, marketHubTrackedItems, marketPriceSnapshots, priceCommodities, priceCommodityVariants } from "@/config";
import { persianContainsWhere } from "@/common/utils/persian-search.utils";
import { slugify } from "@/common/utils/slug";
import { createError, createErrorWithMessage, Errors, patchPayload, toDecimalString } from "@/common";
import { DBService, dbServiceInstance } from "@/core";

import { AdminUtils } from "@modules/admin/admin.utils";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import type {
  AdminLandingMarketPricesConfigType,
  AdminMarketPriceCommodityBodyType,
  AdminMarketPriceCommodityListQueryType,
  AdminMarketPriceCommodityUpdateType,
  AdminMarketPriceHubBodyType,
  AdminMarketPriceHubUpdateType,
  AdminMarketPriceSnapshotBodyType,
  AdminMarketPriceSnapshotListQueryType,
  AdminMarketPriceSnapshotUpdateType,
  AdminMarketPriceLandingOrderType,
  AdminMarketPriceTrackedItemBodyType,
  AdminMarketPriceTrackedItemOrderType,
  AdminMarketPriceTrackedItemUpdateType,
  AdminMarketPriceVariantBodyType,
  AdminMarketPriceVariantUpdateType,
} from "@modules/admin/market-prices/admin-market-price.dto";

type SnapshotPriceFields = {
  minPrice: string | number | null | undefined;
  maxPrice: string | number | null | undefined;
  referencePrice?: string | number | null | undefined;
  isSupplyDemand?: boolean | number | null | undefined;
};

const asSupplyDemand = (value: boolean | number | string | null | undefined) =>
  value === true || value === 1 || value === "1";

const toSnapshotDecimal = (value: number | null | undefined) => {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return toDecimalString(value, 2)!;
};

const pricesEqual = (left: SnapshotPriceFields, right: SnapshotPriceFields) => {
  const norm = (value: string | number | null | undefined) => {
    if (value == null || value === "") return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };

  return (
    asSupplyDemand(left.isSupplyDemand) === asSupplyDemand(right.isSupplyDemand) &&
    norm(left.minPrice) === norm(right.minPrice) &&
    norm(left.maxPrice) === norm(right.maxPrice) &&
    norm(left.referencePrice) === norm(right.referencePrice)
  );
};

const previousCalendarDateValue = (effectiveDateValue: string) => {
  const [y, m, d] = effectiveDateValue.split("-").map(Number);
  const previous = new Date(y!, (m ?? 1) - 1, (d ?? 1) - 1);
  const py = previous.getFullYear();
  const pm = String(previous.getMonth() + 1).padStart(2, "0");
  const pd = String(previous.getDate()).padStart(2, "0");
  return `${py}-${pm}-${pd}`;
};

const toEffectiveDateValue = (value: Date | string) => {
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const matched = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).trim());
  if (matched) return `${matched[1]}-${matched[2]}-${matched[3]}`;

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw createErrorWithMessage(Errors.BadRequest, "تاریخ اعمال نامعتبر است.");
  }
  return toEffectiveDateValue(parsed);
};

function resolveComparablePrice(rule: { maxPrice: string }): number | null {
  const max = Number(rule.maxPrice);
  if (Number.isFinite(max) && max > 0) return max;
  return null;
}

/** Map stored signed change % to admin history badge fields. */
function resolveStoredChange(
  changePercent: string | number | null | undefined,
): { percent: number | null; direction: "up" | "down" | "neutral" } {
  if (changePercent == null || changePercent === "") {
    return { percent: null, direction: "neutral" };
  }
  const signed = Number(changePercent);
  if (!Number.isFinite(signed)) {
    return { percent: null, direction: "neutral" };
  }
  if (signed === 0) return { percent: 0, direction: "neutral" };
  return {
    percent: Math.abs(signed),
    direction: signed > 0 ? "up" : "down",
  };
}

export class AdminMarketPriceService {
  constructor(private readonly db: DBService) {}

  // ── Landing config ─────────────────────────────────────────────────────────

  async getLandingConfig() {
    return platformSettingsServiceInstance.getRecord("landing_market_prices");
  }

  async updateLandingConfig(data: AdminLandingMarketPricesConfigType, updatedBy: number) {
    return platformSettingsServiceInstance.update("landing_market_prices", data, updatedBy);
  }

  // ── Hubs ───────────────────────────────────────────────────────────────────

  async listHubs() {
    return this.db.instance
      .select()
      .from(marketHubs)
      .where(isNull(marketHubs.deletedAt))
      .orderBy(asc(marketHubs.sortOrder), asc(marketHubs.id));
  }

  async getHub(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(marketHubs)
      .where(and(eq(marketHubs.id, id), isNull(marketHubs.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);
    return row;
  }

  async createHub(data: AdminMarketPriceHubBodyType) {
    const slug = await this.resolveUniqueHubSlug(data.slug ?? data.name);

    const [inserted] = await this.db.instance
      .insert(marketHubs)
      .values({
        name: data.name,
        slug,
        provinceId: data.provinceId ?? null,
        cityId: data.cityId ?? null,
        publishDeadline: data.publishDeadline ?? null,
        sortOrder: data.sortOrder ?? 0,
        isActive: data.isActive ?? true,
      })
      .$returningId();

    return this.getHub(inserted.id);
  }

  async updateHub(id: number, data: AdminMarketPriceHubUpdateType) {
    await this.getHub(id);

    const payload: Record<string, unknown> = patchPayload({
      name: data.name,
      provinceId: data.provinceId,
      cityId: data.cityId,
      // Explicit Date/null — keep null so admin can clear “نامحدود”
      publishDeadline:
        data.publishDeadline === undefined ? undefined : data.publishDeadline === null ? null : data.publishDeadline,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    });

    if (data.slug || data.name) {
      payload.slug = await this.resolveUniqueHubSlug(data.slug ?? data.name!, id);
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance
        .update(marketHubs)
        .set({ ...payload, updatedAt: new Date() })
        .where(eq(marketHubs.id, id));
    }

    return this.getHub(id);
  }

  async deleteHub(id: number) {
    await this.getHub(id);
    await this.db.instance.update(marketHubs).set({ deletedAt: new Date(), isActive: false }).where(eq(marketHubs.id, id));
    return { id };
  }

  // ── Commodities ────────────────────────────────────────────────────────────

  async listCommodities(query: AdminMarketPriceCommodityListQueryType) {
    const { page, limit, parentId, q } = query;
    const filters = [isNull(priceCommodities.deletedAt)];

    if (parentId != null) filters.push(eq(priceCommodities.parentId, parentId));
    if (q) {
      const nameSlug = persianContainsWhere([priceCommodities.name, priceCommodities.slug], q);
      if (nameSlug) filters.push(nameSlug);
    }

    const where = and(...filters);

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(priceCommodities)
        .where(where)
        .orderBy(asc(priceCommodities.sortOrder), asc(priceCommodities.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(priceCommodities).where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async getCommodity(id: number) {
    const [row] = await this.db.instance
      .select()
      .from(priceCommodities)
      .where(and(eq(priceCommodities.id, id), isNull(priceCommodities.deletedAt)))
      .limit(1);

    if (!row) throw createError(Errors.NotFound);

    const variants = await this.db.instance
      .select()
      .from(priceCommodityVariants)
      .where(eq(priceCommodityVariants.commodityId, id))
      .orderBy(asc(priceCommodityVariants.sortOrder));

    return { ...row, variants };
  }

  async createCommodity(data: AdminMarketPriceCommodityBodyType, images: ImagePayload = {}) {
    const slug = await this.resolveUniqueCommoditySlug(data.slug ?? data.name);

    const [inserted] = await this.db.instance
      .insert(priceCommodities)
      .values({
        name: data.name,
        slug,
        parentId: data.parentId ?? null,
        categoryId: data.categoryId ?? null,
        icon: images.icon ?? null,
        unit: data.unit ?? "KG",
        sortOrder: data.sortOrder ?? 0,
        isActive: data.isActive ?? true,
      })
      .$returningId();

    return this.getCommodity(inserted.id);
  }

  async updateCommodity(id: number, data: AdminMarketPriceCommodityUpdateType, images: ImagePayload = {}) {
    await this.getCommodity(id);

    const payload: Record<string, unknown> = patchPayload({
      name: data.name,
      parentId: data.parentId,
      categoryId: data.categoryId,
      unit: data.unit,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
      icon: images.icon,
    });

    if (data.slug || data.name) {
      payload.slug = await this.resolveUniqueCommoditySlug(data.slug ?? data.name!, id);
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(priceCommodities).set(payload).where(eq(priceCommodities.id, id));
    }

    return this.getCommodity(id);
  }

  async deleteCommodity(id: number) {
    await this.getCommodity(id);
    await this.db.instance
      .update(priceCommodities)
      .set({ deletedAt: new Date(), isActive: false })
      .where(eq(priceCommodities.id, id));
    return { id };
  }

  // ── Variants ─────────────────────────────────────────────────────────────────

  async createVariant(data: AdminMarketPriceVariantBodyType) {
    await this.getCommodity(data.commodityId);
    const slug = await this.resolveUniqueVariantSlug(data.commodityId, data.slug ?? data.name);

    const [inserted] = await this.db.instance
      .insert(priceCommodityVariants)
      .values({
        commodityId: data.commodityId,
        name: data.name,
        slug,
        qualityGrade: data.qualityGrade ?? null,
        packagingType: data.packagingType ?? null,
        sortOrder: data.sortOrder ?? 0,
        isActive: data.isActive ?? true,
      })
      .$returningId();

    const [row] = await this.db.instance
      .select()
      .from(priceCommodityVariants)
      .where(eq(priceCommodityVariants.id, inserted.id))
      .limit(1);

    return row;
  }

  async updateVariant(id: number, data: AdminMarketPriceVariantUpdateType) {
    const [current] = await this.db.instance
      .select()
      .from(priceCommodityVariants)
      .where(eq(priceCommodityVariants.id, id))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const payload: Record<string, unknown> = patchPayload({
      name: data.name,
      qualityGrade: data.qualityGrade,
      packagingType: data.packagingType,
      sortOrder: data.sortOrder,
      isActive: data.isActive,
    });

    if (data.slug || data.name) {
      payload.slug = await this.resolveUniqueVariantSlug(current.commodityId, data.slug ?? data.name!, id);
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(priceCommodityVariants).set(payload).where(eq(priceCommodityVariants.id, id));
    }

    const [row] = await this.db.instance.select().from(priceCommodityVariants).where(eq(priceCommodityVariants.id, id)).limit(1);

    return row!;
  }

  async deleteVariant(id: number) {
    await this.db.instance.delete(priceCommodityVariants).where(eq(priceCommodityVariants.id, id));
    return { id };
  }

  // ── Tracked items ──────────────────────────────────────────────────────────

  async listTrackedItems(hubId: number) {
    await this.getHub(hubId);

    const rows = await this.db.instance
      .select({
        id: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        displayOrder: marketHubTrackedItems.displayOrder,
        landingOrder: marketHubTrackedItems.landingOrder,
        isFeatured: marketHubTrackedItems.isFeatured,
        isActive: marketHubTrackedItems.isActive,
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(eq(marketHubTrackedItems.hubId, hubId))
      .orderBy(asc(marketHubTrackedItems.displayOrder), asc(marketHubTrackedItems.id));

    if (rows.length === 0) return rows;

    const snapshots = await this.db.instance
      .select({
        commodityId: marketPriceSnapshots.commodityId,
        variantId: marketPriceSnapshots.variantId,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        isSupplyDemand: marketPriceSnapshots.isSupplyDemand,
        effectiveDate: marketPriceSnapshots.effectiveDate,
      })
      .from(marketPriceSnapshots)
      .where(eq(marketPriceSnapshots.hubId, hubId))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const latestByScope = new Map<string, (typeof snapshots)[number]>();
    for (const snap of snapshots) {
      const key = `${snap.commodityId}:${snap.variantId ?? ""}`;
      if (!latestByScope.has(key)) latestByScope.set(key, snap);
    }

    return rows.map((row) => {
      const latest = latestByScope.get(`${row.commodityId}:${row.variantId ?? ""}`);
      return {
        ...row,
        latestMinPrice: latest?.minPrice ?? null,
        latestMaxPrice: latest?.maxPrice ?? null,
        latestReferencePrice: latest?.referencePrice ?? null,
        latestChangePercent: latest?.changePercent ?? null,
        latestIsSupplyDemand: latest ? asSupplyDemand(latest.isSupplyDemand) : false,
        latestEffectiveDate: latest?.effectiveDate ?? null,
      };
    });
  }

  async getTrackedItemHistory(trackedItemId: number) {
    const [item] = await this.db.instance
      .select({
        id: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        commodityId: marketHubTrackedItems.commodityId,
        variantId: marketHubTrackedItems.variantId,
        commodityName: priceCommodities.name,
        hubName: marketHubs.name,
        variantName: priceCommodityVariants.name,
      })
      .from(marketHubTrackedItems)
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .innerJoin(marketHubs, eq(marketHubs.id, marketHubTrackedItems.hubId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(eq(marketHubTrackedItems.id, trackedItemId))
      .limit(1);

    if (!item) throw createError(Errors.NotFound);

    const rows = await this.db.instance
      .select({
        id: marketPriceSnapshots.id,
        minPrice: marketPriceSnapshots.minPrice,
        maxPrice: marketPriceSnapshots.maxPrice,
        referencePrice: marketPriceSnapshots.referencePrice,
        changePercent: marketPriceSnapshots.changePercent,
        isSupplyDemand: marketPriceSnapshots.isSupplyDemand,
        effectiveDate: marketPriceSnapshots.effectiveDate,
        source: marketPriceSnapshots.source,
        note: marketPriceSnapshots.note,
        createdAt: marketPriceSnapshots.createdAt,
      })
      .from(marketPriceSnapshots)
      .where(
        and(
          eq(marketPriceSnapshots.hubId, item.hubId),
          eq(marketPriceSnapshots.commodityId, item.commodityId),
          item.variantId != null ? eq(marketPriceSnapshots.variantId, item.variantId) : isNull(marketPriceSnapshots.variantId),
        ),
      )
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id));

    const entries = rows.map((row, index) => {
      const isSupplyDemand = asSupplyDemand(row.isSupplyDemand);
      const change = isSupplyDemand
        ? { percent: null, direction: "neutral" as const }
        : resolveStoredChange(row.changePercent);
      const price = isSupplyDemand ? null : resolveComparablePrice(row);

      return {
        ...row,
        isSupplyDemand,
        isActive: index === 0,
        comparablePrice: price != null ? String(price) : null,
        changePercent: change.percent,
        changeDirection: change.direction,
      };
    });

    return {
      scope: {
        trackedItemId: item.id,
        hubId: item.hubId,
        hubName: item.hubName,
        commodityId: item.commodityId,
        commodityName: item.commodityName,
        variantId: item.variantId,
        variantName: item.variantName,
      },
      entries,
    };
  }

  async createTrackedItem(hubId: number, data: AdminMarketPriceTrackedItemBodyType) {
    await this.getHub(hubId);
    await this.getCommodity(data.commodityId);

    if (data.variantId != null) {
      const [variant] = await this.db.instance
        .select({ id: priceCommodityVariants.id })
        .from(priceCommodityVariants)
        .where(and(eq(priceCommodityVariants.id, data.variantId), eq(priceCommodityVariants.commodityId, data.commodityId)))
        .limit(1);

      if (!variant) throw createErrorWithMessage(Errors.BadRequest, "واریانت انتخاب‌شده معتبر نیست.");
    }

    const [last] = await this.db.instance
      .select({ displayOrder: marketHubTrackedItems.displayOrder })
      .from(marketHubTrackedItems)
      .where(eq(marketHubTrackedItems.hubId, hubId))
      .orderBy(desc(marketHubTrackedItems.displayOrder))
      .limit(1);

    const [lastLanding] = await this.db.instance
      .select({ landingOrder: marketHubTrackedItems.landingOrder })
      .from(marketHubTrackedItems)
      .orderBy(desc(marketHubTrackedItems.landingOrder))
      .limit(1);

    const displayOrder =
      data.displayOrder != null && data.displayOrder > 0 ? data.displayOrder : (last?.displayOrder ?? -1) + 1;
    const landingOrder =
      data.landingOrder != null && data.landingOrder > 0
        ? data.landingOrder
        : (lastLanding?.landingOrder ?? -1) + 1;

    try {
      const [inserted] = await this.db.instance
        .insert(marketHubTrackedItems)
        .values({
          hubId,
          commodityId: data.commodityId,
          variantId: data.variantId ?? null,
          displayOrder,
          landingOrder,
          isFeatured: data.isFeatured ?? false,
          isActive: data.isActive ?? true,
        })
        .$returningId();

      const rows = await this.listTrackedItems(hubId);
      return rows.find((row) => row.id === inserted.id)!;
    } catch {
      throw createErrorWithMessage(Errors.Conflict, "این محصول قبلاً برای این میدان ثبت شده است.");
    }
  }

  async updateTrackedItem(id: number, data: AdminMarketPriceTrackedItemUpdateType) {
    const [current] = await this.db.instance
      .select()
      .from(marketHubTrackedItems)
      .where(eq(marketHubTrackedItems.id, id))
      .limit(1);

    if (!current) throw createError(Errors.NotFound);

    const payload = patchPayload({
      variantId: data.variantId,
      displayOrder: data.displayOrder,
      landingOrder: data.landingOrder,
      isFeatured: data.isFeatured,
      isActive: data.isActive,
    });

    if (data.isFeatured === true && !current.isFeatured && data.landingOrder == null) {
      const [lastLanding] = await this.db.instance
        .select({ landingOrder: marketHubTrackedItems.landingOrder })
        .from(marketHubTrackedItems)
        .where(eq(marketHubTrackedItems.isFeatured, true))
        .orderBy(desc(marketHubTrackedItems.landingOrder))
        .limit(1);
      payload.landingOrder = (lastLanding?.landingOrder ?? -1) + 1;
    }

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(marketHubTrackedItems).set(payload).where(eq(marketHubTrackedItems.id, id));
    }

    const rows = await this.listTrackedItems(current.hubId);
    return rows.find((row) => row.id === id)!;
  }

  async reorderTrackedItems(hubId: number, data: AdminMarketPriceTrackedItemOrderType) {
    await this.getHub(hubId);
    const rows = await this.db.instance
      .select({ id: marketHubTrackedItems.id })
      .from(marketHubTrackedItems)
      .where(eq(marketHubTrackedItems.hubId, hubId));

    const existingIds = rows.map((row) => row.id);
    const uniqueIds = new Set(data.orderedIds);
    const coversHub =
      uniqueIds.size === data.orderedIds.length &&
      uniqueIds.size === existingIds.length &&
      existingIds.every((id) => uniqueIds.has(id));

    if (!coversHub) {
      throw createErrorWithMessage(Errors.BadRequest, "ترتیب محصولات این میدان کامل نیست.");
    }

    await this.db.instance.transaction(async (tx) => {
      for (const [index, id] of data.orderedIds.entries()) {
        await tx
          .update(marketHubTrackedItems)
          .set({ displayOrder: index })
          .where(and(eq(marketHubTrackedItems.id, id), eq(marketHubTrackedItems.hubId, hubId)));
      }
    });

    return this.listTrackedItems(hubId);
  }

  async listLandingItems() {
    return this.db.instance
      .select({
        id: marketHubTrackedItems.id,
        hubId: marketHubTrackedItems.hubId,
        hubName: marketHubs.name,
        commodityId: marketHubTrackedItems.commodityId,
        commodityName: priceCommodities.name,
        commodityIcon: priceCommodities.icon,
        variantName: priceCommodityVariants.name,
        landingOrder: marketHubTrackedItems.landingOrder,
        displayOrder: marketHubTrackedItems.displayOrder,
        isFeatured: marketHubTrackedItems.isFeatured,
        isActive: marketHubTrackedItems.isActive,
      })
      .from(marketHubTrackedItems)
      .innerJoin(marketHubs, eq(marketHubs.id, marketHubTrackedItems.hubId))
      .innerJoin(priceCommodities, eq(priceCommodities.id, marketHubTrackedItems.commodityId))
      .leftJoin(priceCommodityVariants, eq(priceCommodityVariants.id, marketHubTrackedItems.variantId))
      .where(
        and(
          eq(marketHubTrackedItems.isFeatured, true),
          eq(marketHubTrackedItems.isActive, true),
          isNull(marketHubs.deletedAt),
        ),
      )
      .orderBy(asc(marketHubTrackedItems.landingOrder), asc(marketHubTrackedItems.id));
  }

  async reorderLandingItems(data: AdminMarketPriceLandingOrderType) {
    const rows = await this.listLandingItems();
    const existingIds = rows.map((row) => row.id);
    const uniqueIds = new Set(data.orderedIds);
    const coversLanding =
      uniqueIds.size === data.orderedIds.length &&
      uniqueIds.size === existingIds.length &&
      existingIds.every((id) => uniqueIds.has(id));

    if (!coversLanding) {
      throw createErrorWithMessage(Errors.BadRequest, "ترتیب قیمت‌های صفحه اصلی کامل نیست.");
    }

    await this.db.instance.transaction(async (tx) => {
      for (const [index, id] of data.orderedIds.entries()) {
        await tx
          .update(marketHubTrackedItems)
          .set({ landingOrder: index })
          .where(eq(marketHubTrackedItems.id, id));
      }
    });

    return this.listLandingItems();
  }

  async deleteTrackedItem(id: number) {
    await this.db.instance.delete(marketHubTrackedItems).where(eq(marketHubTrackedItems.id, id));
    return { id };
  }

  // ── Snapshots ───────────────────────────────────────────────────────────────

  async listSnapshots(query: AdminMarketPriceSnapshotListQueryType) {
    const { page, limit, hubId, commodityId, variantId } = query;
    const filters = [];

    if (hubId != null) filters.push(eq(marketPriceSnapshots.hubId, hubId));
    if (commodityId != null) filters.push(eq(marketPriceSnapshots.commodityId, commodityId));
    if (variantId != null) filters.push(eq(marketPriceSnapshots.variantId, variantId));

    const where = filters.length > 0 ? and(...filters) : undefined;

    const [data, [{ total }]] = await Promise.all([
      this.db.instance
        .select()
        .from(marketPriceSnapshots)
        .where(where)
        .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id))
        .limit(limit)
        .offset(page * limit),
      this.db.instance.select({ total: count() }).from(marketPriceSnapshots).where(where),
    ]);

    return { data, pagination: AdminUtils.buildPagination(page, limit, total) };
  }

  async upsertSnapshot(data: AdminMarketPriceSnapshotBodyType, userId?: number) {
    await this.getHub(data.hubId);
    await this.getCommodity(data.commodityId);

    const effectiveDateValue = toEffectiveDateValue(data.effectiveDate);
    const isSupplyDemand = Boolean(data.isSupplyDemand);
    const minPrice = isSupplyDemand ? "0.00" : toSnapshotDecimal(data.minPrice ?? 0)!;
    const maxPrice = isSupplyDemand ? "0.00" : toSnapshotDecimal(data.maxPrice ?? 0)!;
    const referencePrice = isSupplyDemand
      ? null
      : data.referencePrice != null
        ? toSnapshotDecimal(data.referencePrice)!
        : null;
    const changePercent = isSupplyDemand
      ? null
      : data.changePercent === undefined
        ? undefined
        : data.changePercent == null
          ? null
          : toSnapshotDecimal(data.changePercent);
    const variantId = data.variantId ?? null;
    const incoming = { minPrice, maxPrice, referencePrice, isSupplyDemand };

    const scopeWhere = and(
      eq(marketPriceSnapshots.hubId, data.hubId),
      eq(marketPriceSnapshots.commodityId, data.commodityId),
      variantId != null ? eq(marketPriceSnapshots.variantId, variantId) : isNull(marketPriceSnapshots.variantId),
    );

    // Compare DATE values as strings — avoids driver Date/timezone mismatches.
    const sameDayRows = await this.db.instance
      .select()
      .from(marketPriceSnapshots)
      .where(and(scopeWhere, sql`DATE(${marketPriceSnapshots.effectiveDate}) = ${effectiveDateValue}`))
      .orderBy(desc(marketPriceSnapshots.id));

    const existing = sameDayRows[0] ?? null;

    // Keep older same-day rows until we've preserved their prices as baseline.
    const [older] = await this.db.instance
      .select()
      .from(marketPriceSnapshots)
      .where(and(scopeWhere, sql`DATE(${marketPriceSnapshots.effectiveDate}) < ${effectiveDateValue}`))
      .orderBy(desc(marketPriceSnapshots.effectiveDate), desc(marketPriceSnapshots.id))
      .limit(1);

    const ensureBaseline = async (baseline: SnapshotPriceFields) => {
      if (!older) {
        const previousDateValue = previousCalendarDateValue(effectiveDateValue);
        await this.db.instance.insert(marketPriceSnapshots).values({
          hubId: data.hubId,
          commodityId: data.commodityId,
          variantId,
          minPrice: String(baseline.minPrice),
          maxPrice: String(baseline.maxPrice),
          referencePrice: baseline.referencePrice == null ? null : String(baseline.referencePrice),
          isSupplyDemand: asSupplyDemand(baseline.isSupplyDemand),
          effectiveDate: previousDateValue as unknown as Date,
          source: data.source ?? "MANUAL",
          note: "archived-before-update",
          createdByUserId: userId ?? null,
        });
        return;
      }

      // Previous day already has the incoming (new) prices — it was overwritten.
      // Restore true baseline from the pre-change same-day values.
      if (pricesEqual(older, incoming) && !pricesEqual(baseline, incoming)) {
        await this.db.instance
          .update(marketPriceSnapshots)
          .set({
            minPrice: String(baseline.minPrice),
            maxPrice: String(baseline.maxPrice),
            referencePrice: baseline.referencePrice == null ? null : String(baseline.referencePrice),
            isSupplyDemand: asSupplyDemand(baseline.isSupplyDemand),
            note: older.note ?? "restored-baseline-before-update",
          })
          .where(eq(marketPriceSnapshots.id, older.id));
      }
    };

    if (existing) {
      const priceChanged = !pricesEqual(existing, incoming);

      if (priceChanged) {
        // Prefer an older same-day duplicate as baseline when present (pre-collapse).
        const sameDayBaseline = sameDayRows.find((row) => !pricesEqual(row, incoming)) ?? existing;
        await ensureBaseline(sameDayBaseline);
      }

      if (sameDayRows.length > 1) {
        const duplicateIds = sameDayRows.slice(1).map((row) => row.id);
        await this.db.instance.delete(marketPriceSnapshots).where(inArray(marketPriceSnapshots.id, duplicateIds));
      }

      await this.db.instance
        .update(marketPriceSnapshots)
        .set({
          minPrice,
          maxPrice,
          referencePrice,
          isSupplyDemand,
          ...(changePercent !== undefined ? { changePercent } : {}),
          source: data.source ?? "MANUAL",
          note: data.note ?? null,
          createdByUserId: userId ?? null,
        })
        .where(eq(marketPriceSnapshots.id, existing.id));

      const [row] = await this.db.instance
        .select()
        .from(marketPriceSnapshots)
        .where(eq(marketPriceSnapshots.id, existing.id))
        .limit(1);
      return row!;
    }

    // New calendar day: if prices changed vs latest older day, baseline is already older.
    // If there is no older day, first price ever — no change % until a later edit.
    await this.db.instance.insert(marketPriceSnapshots).values({
      hubId: data.hubId,
      commodityId: data.commodityId,
      variantId,
      minPrice,
      maxPrice,
      referencePrice,
      changePercent: changePercent === undefined ? null : changePercent,
      isSupplyDemand,
      effectiveDate: effectiveDateValue as unknown as Date,
      source: data.source ?? "MANUAL",
      note: data.note ?? null,
      createdByUserId: userId ?? null,
    });

    const [row] = await this.db.instance
      .select()
      .from(marketPriceSnapshots)
      .where(and(scopeWhere, sql`DATE(${marketPriceSnapshots.effectiveDate}) = ${effectiveDateValue}`))
      .orderBy(desc(marketPriceSnapshots.id))
      .limit(1);

    return row!;
  }

  async updateSnapshot(id: number, data: AdminMarketPriceSnapshotUpdateType) {
    const [current] = await this.db.instance.select().from(marketPriceSnapshots).where(eq(marketPriceSnapshots.id, id)).limit(1);

    if (!current) throw createError(Errors.NotFound);

    const nextSupplyDemand =
      data.isSupplyDemand === undefined ? asSupplyDemand(current.isSupplyDemand) : Boolean(data.isSupplyDemand);

    const payload: Record<string, unknown> = patchPayload({
      minPrice: nextSupplyDemand ? "0.00" : data.minPrice != null ? toDecimalString(data.minPrice) : undefined,
      maxPrice: nextSupplyDemand ? "0.00" : data.maxPrice != null ? toDecimalString(data.maxPrice) : undefined,
      referencePrice: nextSupplyDemand
        ? null
        : data.referencePrice !== undefined
          ? toDecimalString(data.referencePrice ?? undefined)
          : undefined,
      changePercent: nextSupplyDemand
        ? null
        : data.changePercent === undefined
          ? undefined
          : data.changePercent == null
            ? null
            : toDecimalString(data.changePercent),
      isSupplyDemand: data.isSupplyDemand === undefined ? undefined : nextSupplyDemand,
      effectiveDate:
        data.effectiveDate != null
          ? data.effectiveDate instanceof Date
            ? data.effectiveDate
            : new Date(data.effectiveDate)
          : undefined,
      source: data.source,
      note: data.note,
    });

    if (Object.keys(payload).length > 0) {
      await this.db.instance.update(marketPriceSnapshots).set(payload).where(eq(marketPriceSnapshots.id, id));
    }

    const [row] = await this.db.instance.select().from(marketPriceSnapshots).where(eq(marketPriceSnapshots.id, id)).limit(1);

    return row!;
  }

  async deleteSnapshot(id: number) {
    await this.db.instance.delete(marketPriceSnapshots).where(eq(marketPriceSnapshots.id, id));
    return { id };
  }

  // ── Slug helpers ───────────────────────────────────────────────────────────

  private async resolveUniqueHubSlug(nameOrSlug: string, excludeId?: number) {
    const base = slugify(nameOrSlug, "mh");
    return this.ensureUniqueSlug(base, excludeId, async (candidate) => {
      const [row] = await this.db.instance
        .select({ id: marketHubs.id })
        .from(marketHubs)
        .where(and(eq(marketHubs.slug, candidate), isNull(marketHubs.deletedAt)))
        .limit(1);
      return row?.id ?? null;
    });
  }

  private async resolveUniqueCommoditySlug(nameOrSlug: string, excludeId?: number) {
    const base = slugify(nameOrSlug, "pc");
    return this.ensureUniqueSlug(base, excludeId, async (candidate) => {
      const [row] = await this.db.instance
        .select({ id: priceCommodities.id })
        .from(priceCommodities)
        .where(and(eq(priceCommodities.slug, candidate), isNull(priceCommodities.deletedAt)))
        .limit(1);
      return row?.id ?? null;
    });
  }

  private async resolveUniqueVariantSlug(commodityId: number, nameOrSlug: string, excludeId?: number) {
    const base = slugify(nameOrSlug, "pv");
    return this.ensureUniqueSlug(base, excludeId, async (candidate) => {
      const [row] = await this.db.instance
        .select({ id: priceCommodityVariants.id })
        .from(priceCommodityVariants)
        .where(and(eq(priceCommodityVariants.commodityId, commodityId), eq(priceCommodityVariants.slug, candidate)))
        .limit(1);
      return row?.id ?? null;
    });
  }

  private async ensureUniqueSlug(
    base: string,
    excludeId: number | undefined,
    lookup: (candidate: string) => Promise<number | null>,
  ) {
    let candidate = base;
    let suffix = 1;

    while (true) {
      const existingId = await lookup(candidate);
      if (existingId == null || existingId === excludeId) return candidate;
      candidate = `${base}-${suffix++}`;
    }
  }
}

export const adminMarketPriceServiceInstance = new AdminMarketPriceService(dbServiceInstance);
