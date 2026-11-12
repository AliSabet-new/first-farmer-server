import { and, desc, eq, gte, inArray, isNull, or, sql } from "drizzle-orm";

import { businessProfiles, categories, cities, listingBuyLinks, listingReviews } from "@/config";
import { dbServiceInstance } from "@/core";
import { TRUST_LEVEL } from "@modules/business/supplier-trust.constants";
import {
  filterActiveLandingBanners,
  filterActiveLandingPopups,
  filterActiveLandingPromoBanners,
  LANDING_STORY_IMAGE_SECONDS,
  filterActiveLandingShortcuts,
  resolveActiveLandingAbout,
  resolveActiveLandingMapPromo,
  type LandingShortcutItem,
} from "@modules/platform-settings/platform-settings.registry";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { videoServiceInstance } from "@modules/video/video.service";
import { classifiedListingServiceInstance } from "@modules/classified-listing/classified-listing.service";
import { ownerProductServiceInstance } from "@modules/owner-product/owner-product.service";
import { articleServiceInstance } from "@modules/article/article.service";
import { eventServiceInstance } from "@modules/event/event.service";
import { marketPriceServiceInstance } from "@modules/market-price/market-price.service";
import { userServiceInstance } from "@modules/user/user.service";
import { searchAnalyticsServiceInstance } from "@modules/search/search-analytics.service";
import type { SearchAnalyticsResource } from "@modules/search/search-analytics.service";
import { normalizeSearchTermKey } from "@modules/search/search-suggestions.utils";
import { resolveStoryAttachments, storyLinkKey, type StoryLinkCard } from "@modules/landing/landing-story-link";
import { toPublicUrl } from "@modules/business/business-child-media.utils";
import {
  childBusinessProfileTable,
  supplierListingsTableName,
  supplierListingStack,
  supplyStack,
} from "@modules/supply/supply-kind.utils";
import { supplierDiscoveryScore } from "@modules/supply/supplier-discovery-rank";
import type { GoodsBusinessKind } from "@/config/schema/enums";

import type { LandingMapMarkersQueryType, LandingQuerySchemaType } from "@modules/landing/landing.dto";
import {
  slimLandingAd,
  slimLandingBanner,
  slimLandingCounts,
  slimLandingEvent,
  slimLandingHotSearch,
  slimLandingMarketPrice,
  slimLandingNews,
  slimLandingOwnerProduct,
  slimLandingShortcut,
  slimLandingSpecialSale,
} from "@modules/landing/landing.mappers";

type HotEntityType = "CLASSIFIED" | "OWNER_PRODUCT";

type PackedHotCandidate = {
  id: number;
  title?: string | null;
  coverImage?: string | null;
  cityName?: string | null;
  locationLabel?: string | null;
  categoryName?: string | null;
  publishedAt?: Date | string | null;
  viewCount?: number | null;
};

type HotMatchSource = "title" | "category";

type ScoredHotCandidate = {
  item: PackedHotCandidate;
  entityType: HotEntityType;
  score: number;
};

type HotSearchItem = ReturnType<typeof slimLandingHotSearch>;

const HOT_FEED_QUERY = { page: 0, limit: 8, sort: "newest" as const };
const HOT_CACHE_TTL_MS = 10 * 60 * 1000;
const MS_DAY = 24 * 60 * 60 * 1000;

const TITLE_MATCH_BASE = 50;
const TITLE_EXACT_BONUS = 25;
const TITLE_PREFIX_BONUS = 10;
const CATEGORY_MATCH_BASE = 30;
const COVER_BONUS = 20;
const MAX_RECENCY_SCORE = 20;
const MAX_VIEW_SCORE = 20;

const likeSafe = (term: string) => term.replace(/[%_\\]/g, "").trim();

function toPackedHotCandidate(row: unknown): PackedHotCandidate {
  const r =
    row && typeof row === "object" ? (row as Record<string, unknown>) : {};
  const id = Number(r.id);
  return {
    id: Number.isFinite(id) ? id : 0,
    title: r.title == null ? null : String(r.title),
    coverImage: r.coverImage == null ? null : String(r.coverImage),
    cityName: r.cityName == null ? null : String(r.cityName),
    locationLabel: r.locationLabel == null ? null : String(r.locationLabel),
    categoryName: r.categoryName == null ? null : String(r.categoryName),
    publishedAt: (r.publishedAt as Date | string | null | undefined) ?? null,
    viewCount:
      r.viewCount == null || r.viewCount === ""
        ? null
        : Number(r.viewCount),
  };
}

function toEpoch(value: Date | string | null | undefined): number | null {
  if (value == null) return null;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function scoreHotCandidate(item: PackedHotCandidate, term: string, source: HotMatchSource): number {
  const termKey = normalizeSearchTermKey(term);
  const titleKey = normalizeSearchTermKey(item.title ?? "");
  let score = 0;

  if (source === "title") {
    score += TITLE_MATCH_BASE;
    if (titleKey === termKey) score += TITLE_EXACT_BONUS;
    else if (titleKey.startsWith(termKey)) score += TITLE_PREFIX_BONUS;
  } else {
    score += CATEGORY_MATCH_BASE;
    const categoryKey = normalizeSearchTermKey(item.categoryName ?? "");
    if (categoryKey === termKey) score += 10;
  }

  const publishedMs = toEpoch(item.publishedAt);
  if (publishedMs != null) {
    const ageDays = Math.max(0, (Date.now() - publishedMs) / MS_DAY);
    score += Math.max(0, MAX_RECENCY_SCORE - Math.min(ageDays, MAX_RECENCY_SCORE));
  }

  score += Math.min(Math.max(Number(item.viewCount ?? 0), 0), MAX_VIEW_SCORE);

  if (item.coverImage) score += COVER_BONUS;

  return score;
}

const NEWEST_SUPPLIER_KINDS = ["INPUTS", "EQUIPMENT", "PRODUCT"] as const satisfies readonly GoodsBusinessKind[];
const NEWEST_SUPPLIERS_PER_KIND = 4;
const NEWEST_SUPPLIERS_LIMIT = 9;

const NEWEST_SUPPLIER_META: Record<GoodsBusinessKind, { label: string; href: string }> = {
  PRODUCT: { label: "محصول", href: "/product-suppliers" },
  INPUTS: { label: "نهاده", href: "/inputs-suppliers" },
  EQUIPMENT: { label: "تجهیزات", href: "/equipment-suppliers" },
};

const SUPPLIER_UNIT_LABEL: Record<string, string> = {
  KG: "کیلو",
  TON: "تن",
  LITER: "لیتر",
  UNIT: "عدد",
  BOX: "جعبه",
  BUNCH: "دسته",
  BASKET: "سبد",
  CARTON: "کارتن",
  METER: "متر",
};

type NewestSupplierCard = {
  id: number;
  kind: GoodsBusinessKind;
  kindLabel: string;
  name: string;
  href: string;
  logoUrl: string | null;
  cityName: string | null;
  createdAt: number;
  listingMode: "INQUIRY" | "BUY_LINK";
  /** Shop homepage / domain for BUY_LINK stalls (not a product deep-link). */
  storeUrl: string | null;
  listingCount: number;
  reviewCount: number;
  averageScore: number | null;
  listings: Array<{
    id: number;
    title: string;
    imageUrl: string | null;
    priceLabel: string;
    qtyLabel: string | null;
    capacityLabel: string | null;
  }>;
};

function shopDomainUrl(websiteUrl: string | null | undefined, buyUrl: string | null | undefined) {
  for (const raw of [websiteUrl, buyUrl]) {
    const value = raw?.trim();
    if (!value) continue;
    try {
      return new URL(value).origin;
    } catch {
      /* ignore invalid */
    }
  }
  return null;
}

function supplierPriceLabel(raw: string | null, listingMode?: string | null) {
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) {
    // Buy-link stalls: omit a fake price label on cards (CTA covers it).
    return "";
  }
  return `${new Intl.NumberFormat("fa-IR").format(Math.round(amount))} تومان`;
}

function supplierQtyLabel(raw: string | null, unit: string | null) {
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const label = unit ? SUPPLIER_UNIT_LABEL[unit] : "";
  const amountLabel = `${new Intl.NumberFormat("fa-IR").format(amount)} ${label ?? ""}`.trim();
  return `حداقل سفارش: ${amountLabel}`;
}

function supplierCapacityLabel(
  amount: string | null,
  unit: string | null,
  period: string | null,
) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0 || !unit) return null;
  const unitLabel = SUPPLIER_UNIT_LABEL[unit] ?? SUPPLIER_UNIT_LABEL[String(unit).toUpperCase()];
  if (!unitLabel) return null;
  const normalizedPeriod = period ? String(period).toUpperCase() : null;
  const periodFa =
    normalizedPeriod === "DAY"
      ? "روز"
      : normalizedPeriod === "WEEK"
        ? "هفته"
        : normalizedPeriod === "MONTH"
          ? "ماه"
          : normalizedPeriod === "YEAR"
            ? "سال"
            : null;
  const amountLabel = new Intl.NumberFormat("fa-IR").format(value);
  const valueLabel = periodFa
    ? `${amountLabel} ${unitLabel} در ${periodFa}`
    : `${amountLabel} ${unitLabel}`;
  return `ظرفیت تامین: ${valueLabel}`;
}

/** Shuffle candidates so the landing row feels mixed — not a fixed kind order. */
function shuffleNewestSuppliers(queues: NewestSupplierCard[][]) {
  const pool = queues.flat();
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const left = pool[i]!;
    pool[i] = pool[j]!;
    pool[j] = left;
  }
  const seen = new Set<number>();
  const picked: NewestSupplierCard[] = [];
  for (const card of pool) {
    if (seen.has(card.id)) continue;
    seen.add(card.id);
    picked.push(card);
    if (picked.length >= NEWEST_SUPPLIERS_LIMIT) break;
  }
  return picked;
}

export class LandingService {
  private hotCache = new Map<number, { expiresAt: number; items: HotSearchItem[] }>();

  async getHome(query: LandingQuerySchemaType) {
    const [bannersSetting, counts, classifiedListings, ownerProducts, articles, events, marketPrices] =
      await Promise.all([
        platformSettingsServiceInstance.get("landing_banners"),
        this.getCounts(),
        classifiedListingServiceInstance.listRecentForLanding(query.classifiedLimit),
        ownerProductServiceInstance.listRecentForLanding(query.ownerProductLimit),
        articleServiceInstance.listRecentForLanding(query.articleLimit),
        eventServiceInstance.listRecentForLanding(query.eventLimit),
        marketPriceServiceInstance.listLanding({
          hubLimit: query.hubLimit,
          itemsPerHub: query.itemsPerHub,
        }),
      ]);

    return {
      banners: filterActiveLandingBanners(bannersSetting.items).map(slimLandingBanner),
      counts,
      marketPrices: {
        items: (marketPrices.items ?? []).map(slimLandingMarketPrice),
      },
      ownerProducts: ownerProducts.map(slimLandingOwnerProduct),
      classifiedListings: classifiedListings.map(slimLandingAd),
      articles: articles.map(slimLandingNews),
      events: events.map(slimLandingEvent),
    };
  }

  /**
   * Above-fold home payload: banners, story rings, newest suppliers.
   * Popups and full story clips stay on their own routes (client fetch).
   */
  async getBootstrap() {
    const [banners, stories, newestSuppliers] = await Promise.all([
      this.getBanners(),
      this.getStoriesList(),
      this.getNewestSuppliers(),
    ]);

    return {
      banners: { items: banners },
      stories,
      newestSuppliers,
    };
  }

  /** Below-fold carousels in one round-trip when the user scrolls near them. */
  async getBelowFold(query: Partial<LandingQuerySchemaType> = {}) {
    const [
      ownerProducts,
      marketPrices,
      ads,
      news,
      events,
      hotSearches,
    ] = await Promise.all([
      this.getOwnerProducts(query.ownerProductLimit ?? 8),
      this.getMarketPrices(),
      this.getAds(query.classifiedLimit ?? 8),
      this.getNews(query.articleLimit ?? 8),
      this.getEvents(query.eventLimit ?? 4),
      this.getHotSearches(query.hotSearchLimit ?? 6),
    ]);

    return {
      ownerProducts,
      marketPrices,
      ads,
      news,
      events,
      hotSearches,
    };
  }

  async getCounts() {
    const [classifiedListings, ownerProducts, activeUsers] = await Promise.all([
      classifiedListingServiceInstance.countApprovedPublic(),
      ownerProductServiceInstance.countApprovedPublic(),
      userServiceInstance.countActivePublic(),
    ]);

    return slimLandingCounts({ classifiedListings, ownerProducts, activeUsers });
  }

  async getBanners() {
    const setting = await platformSettingsServiceInstance.get("landing_banners");
    return filterActiveLandingBanners(setting.items).map(slimLandingBanner);
  }

  async getPopups() {
    const setting = await platformSettingsServiceInstance.get("landing_popups");
    return filterActiveLandingPopups(setting.items).map((item) => ({
      id: item.id,
      title: item.title ?? null,
      imagePath: item.imagePath ?? null,
      html: item.html ?? null,
      htmlCss: item.htmlCss ?? null,
      linkUrl: item.linkUrl ?? null,
      sortOrder: item.sortOrder,
      delaySeconds: item.delaySeconds,
      visibleSeconds: item.visibleSeconds,
      maxShows: item.maxShows,
      audience: item.audience,
    }));
  }

  async getPromoBanners() {
    const setting = await platformSettingsServiceInstance.get("landing_promo_banners");
    return filterActiveLandingPromoBanners(setting.items);
  }

  async getAbout() {
    const setting = await platformSettingsServiceInstance.get("landing_about");
    return resolveActiveLandingAbout(setting);
  }

  async getMarketPrices() {
    const data = await marketPriceServiceInstance.listLanding();
    return {
      items: (data.items ?? []).map(slimLandingMarketPrice),
    };
  }

  async getOwnerProducts(limit = 8) {
    const items = await ownerProductServiceInstance.listRecentForLanding(limit);
    return {
      items: items.map(slimLandingOwnerProduct),
    };
  }

  async getAds(limit = 8) {
    const items = await classifiedListingServiceInstance.listRecentForLanding(limit);
    return {
      items: items.map(slimLandingAd),
    };
  }

  async getMapPromo() {
    const setting = await platformSettingsServiceInstance.get("landing_map_promo");
    return resolveActiveLandingMapPromo(setting);
  }

  async getMapMarkers(query: LandingMapMarkersQueryType) {
    const layers = query.layers ?? { products: true, ads: true };
    const limit = query.limit;

    const [products, ads] = await Promise.all([
      layers.products ? ownerProductServiceInstance.listMapMarkers(limit) : Promise.resolve([]),
      layers.ads ? classifiedListingServiceInstance.listMapMarkers(limit) : Promise.resolve([]),
    ]);

    return {
      items: [...products, ...ads],
      counts: {
        products: products.length,
        ads: ads.length,
        total: products.length + ads.length,
      },
    };
  }

  async getServices() {
    const [setting, counts] = await Promise.all([
      platformSettingsServiceInstance.get("landing_services"),
      this.getCounts(),
    ]);

    const items = filterActiveLandingShortcuts(setting.items)
      .map((item) => this.attachShortcutCount(item, counts))
      .map(slimLandingShortcut);

    return {
      title: setting.title,
      items,
    };
  }

  async getNewestSuppliers() {
    const queues = await Promise.all(NEWEST_SUPPLIER_KINDS.map((kind) => this.loadNewestSupplierKind(kind)));
    const stalls = shuffleNewestSuppliers(queues);
    return {
      items: stalls.map(({ createdAt: _createdAt, ...card }) => card),
    };
  }

  private async loadNewestSupplierKind(kind: GoodsBusinessKind) {
    const child = childBusinessProfileTable(kind);
    const { listings, media } = supplierListingStack(kind);
    const listingsTable = supplierListingsTableName(kind);
    const hasListing = sql`EXISTS (
      SELECT 1 FROM ${sql.raw(listingsTable)} AS listing
      WHERE listing.business_id = ${businessProfiles.id}
        AND listing.status = 'ACTIVE'
        AND listing.approval_status = 'APPROVED'
        AND listing.deleted_at IS NULL
        AND (listing.published_at IS NULL OR listing.published_at <= CURRENT_TIMESTAMP(3))
    )`;

    const stalls = await dbServiceInstance.instance
      .select({
        businessId: businessProfiles.id,
        name: child.name,
        slug: businessProfiles.slug,
        logoPath: child.logoPath,
        cityName: cities.name,
        listingMode: businessProfiles.listingMode,
        websiteUrl: businessProfiles.websiteUrl,
        createdAt: child.createdAt,
      })
      .from(businessProfiles)
      .innerJoin(child, eq(child.businessId, businessProfiles.id))
      .leftJoin(cities, eq(child.cityId, cities.id))
      .where(
        and(
          eq(businessProfiles.status, "ACTIVE"),
          isNull(businessProfiles.deletedAt),
          // Landing promotes only verified+ suppliers (admin provision starts at BASE).
          gte(businessProfiles.trustLevel, TRUST_LEVEL.VERIFIED),
          eq(child.status, "ACTIVE"),
          hasListing,
        ),
      )
      .orderBy(
        desc(businessProfiles.trustLevel),
        desc(supplierDiscoveryScore(kind)),
        desc(businessProfiles.id),
      )
      .limit(NEWEST_SUPPLIERS_PER_KIND);

    if (stalls.length === 0) return [];
    const businessIds = stalls.map((stall) => stall.businessId);
    const listingRows = await dbServiceInstance.instance
      .select({
        id: listings.id,
        businessId: listings.businessId,
        title: listings.title,
        basePrice: listings.basePrice,
        minOrderQty: listings.minOrderQty,
        minOrderUnit: listings.minOrderUnit,
        capacityAmount: listings.capacityAmount,
        capacityUnit: listings.capacityUnit,
        capacityPeriod: listings.capacityPeriod,
        createdAt: listings.createdAt,
      })
      .from(listings)
      .where(
        and(
          inArray(listings.businessId, businessIds),
          eq(listings.status, "ACTIVE"),
          eq(listings.approvalStatus, "APPROVED"),
          isNull(listings.deletedAt),
          or(isNull(listings.publishedAt), sql`${listings.publishedAt} <= CURRENT_TIMESTAMP(3)`),
        ),
      )
      .orderBy(desc(listings.createdAt));

    const topListings = new Map<number, typeof listingRows>();
    const listingCounts = new Map<number, number>();
    for (const row of listingRows) {
      listingCounts.set(row.businessId, (listingCounts.get(row.businessId) ?? 0) + 1);
      const bucket = topListings.get(row.businessId) ?? [];
      if (bucket.length >= 3) continue;
      bucket.push(row);
      topListings.set(row.businessId, bucket);
    }

    const coverListingIds = [...topListings.values()].flatMap((rows) => rows.map((row) => row.id));
    const allListingIds = listingRows.map((row) => row.id);
    const covers = new Map<number, string>();
    const storeBuyUrlByBusiness = new Map<number, string>();
    if (coverListingIds.length > 0) {
      const mediaRows = await dbServiceInstance.instance
        .select({ listingId: media.listingId, filePath: media.filePath, sortOrder: media.sortOrder })
        .from(media)
        .where(and(inArray(media.listingId, coverListingIds), eq(media.mediaKind, "IMAGE"), isNull(media.deletedAt)))
        .orderBy(media.sortOrder);
      for (const row of mediaRows) {
        if (!covers.has(row.listingId)) covers.set(row.listingId, row.filePath);
      }
    }

    if (allListingIds.length > 0) {
      const buyRows = await dbServiceInstance.instance
        .select({
          listingId: listingBuyLinks.listingId,
          url: listingBuyLinks.url,
        })
        .from(listingBuyLinks)
        .where(
          and(
            eq(listingBuyLinks.kind, kind),
            inArray(listingBuyLinks.listingId, allListingIds),
            isNull(listingBuyLinks.deletedAt),
          ),
        );
      const listingBusiness = new Map(listingRows.map((row) => [row.id, row.businessId]));
      for (const row of buyRows) {
        const businessId = listingBusiness.get(row.listingId);
        if (businessId == null || storeBuyUrlByBusiness.has(businessId)) continue;
        storeBuyUrlByBusiness.set(businessId, row.url);
      }
    }

    const meta = NEWEST_SUPPLIER_META[kind];
    const reviewStats = await this.loadNewestSupplierReviews(kind, listingRows);
    const cards: NewestSupplierCard[] = [];
    for (const stall of stalls) {
      const items = topListings.get(stall.businessId) ?? [];
      if (items.length === 0) continue;
      const reviews = reviewStats.get(stall.businessId);
      const isBuyLink = stall.listingMode === "BUY_LINK";
      cards.push({
        id: stall.businessId,
        kind,
        kindLabel: meta.label,
        name: stall.name,
        href: `${meta.href}/${stall.slug}`,
        logoUrl: toPublicUrl(stall.logoPath),
        cityName: stall.cityName,
        createdAt: stall.createdAt?.getTime() ?? 0,
        listingMode: isBuyLink ? "BUY_LINK" : "INQUIRY",
        storeUrl: isBuyLink
          ? shopDomainUrl(stall.websiteUrl, storeBuyUrlByBusiness.get(stall.businessId))
          : null,
        listingCount: listingCounts.get(stall.businessId) ?? items.length,
        reviewCount: reviews?.count ?? 0,
        averageScore: reviews?.averageScore ?? null,
        listings: items.map((item) => ({
          id: item.id,
          title: item.title,
          imageUrl: toPublicUrl(covers.get(item.id)),
          priceLabel: supplierPriceLabel(item.basePrice, stall.listingMode),
          qtyLabel: supplierQtyLabel(item.minOrderQty, item.minOrderUnit),
          capacityLabel: supplierCapacityLabel(
            item.capacityAmount,
            item.capacityUnit,
            item.capacityPeriod,
          ),
        })),
      });
    }
    return cards;
  }

  private async loadNewestSupplierReviews(
    kind: GoodsBusinessKind,
    listingRows: Array<{ id: number; businessId: number }>,
  ) {
    const stats = new Map<number, { count: number; averageScore: number | null }>();
    if (listingRows.length === 0) return stats;

    const listingBusiness = new Map(listingRows.map((row) => [row.id, row.businessId]));
    const rows = await dbServiceInstance.instance
      .select({
        entityId: listingReviews.entityId,
        score: listingReviews.score,
      })
      .from(listingReviews)
      .where(
        and(
          eq(listingReviews.entityType, supplyStack(kind).reviewEntityType),
          inArray(listingReviews.entityId, [...listingBusiness.keys()]),
          eq(listingReviews.approvalStatus, "APPROVED"),
          isNull(listingReviews.deletedAt),
          isNull(listingReviews.replyToId),
        ),
      );

    const buckets = new Map<number, { count: number; scoreSum: number; scoreCount: number }>();
    for (const row of rows) {
      const businessId = listingBusiness.get(row.entityId);
      if (businessId == null) continue;
      const bucket = buckets.get(businessId) ?? { count: 0, scoreSum: 0, scoreCount: 0 };
      bucket.count += 1;
      if (row.score != null && row.score > 0) {
        bucket.scoreSum += row.score;
        bucket.scoreCount += 1;
      }
      buckets.set(businessId, bucket);
    }

    for (const [businessId, bucket] of buckets) {
      stats.set(businessId, {
        count: bucket.count,
        averageScore:
          bucket.scoreCount > 0 ? Math.round((bucket.scoreSum / bucket.scoreCount) * 10) / 10 : null,
      });
    }

    return stats;
  }

  /** Ring/list payload only — cover thumb + metadata; player uses getStories(). */
  async getStoriesList() {
    const active = await this.loadActiveLandingStories();
    if (active.length === 0) return { items: [] };

    const coverVideoIds = active.flatMap((item) => {
      for (const clip of item.clips) {
        if (clip.kind === "image" && clip.imageUrl) return [];
        if (clip.kind === "video") return [clip.videoPublicId];
      }
      return [];
    });
    const ready = coverVideoIds.length
      ? await videoServiceInstance.getEmbedByPublicIds(coverVideoIds, 80)
      : [];
    const byId = new Map(ready.map((video) => [video.publicId, video]));

    return {
      items: active.flatMap((item) => {
        let coverUrl: string | null = null;
        for (const clip of item.clips) {
          if (clip.kind === "image" && clip.imageUrl) {
            coverUrl = clip.imageUrl;
            break;
          }
          if (clip.kind === "video") {
            const thumb = byId.get(clip.videoPublicId)?.thumbnailUrl ?? null;
            if (thumb) {
              coverUrl = thumb;
              break;
            }
          }
        }
        if (!coverUrl) return [];
        return [
          {
            id: item.id,
            title: item.title,
            linkUrl: item.linkUrl ?? null,
            coverUrl,
          },
        ];
      }),
    };
  }

  async getStories() {
    const active = await this.loadActiveLandingStories();
    if (active.length === 0) return { items: [] };

    const ready = await videoServiceInstance.getEmbedByPublicIds(
      active.flatMap((item) =>
        item.clips.flatMap((clip) => (clip.kind === "video" ? [clip.videoPublicId] : [])),
      ),
      80,
    );
    const byId = new Map(ready.map((video) => [video.publicId, video]));
    const cards = await resolveStoryAttachments(
      active.flatMap((item) => item.clips.flatMap((clip) => clip.links)),
    );

    return {
      items: active.flatMap((item) => {
        type ClipExtras = { caption?: string; links?: StoryLinkCard[] };
        const clips: Array<
          | ({ kind: "image"; imageUrl: string; durationSec: number } & ClipExtras)
          | ({
              kind: "video";
              publicId: string;
              title: string | null;
              status: string;
              playerUrl: string | null;
              hlsUrl: string | null;
              mp4Url?: string | null;
              thumbnailUrl: string | null;
              durationSec: number | null;
            } & ClipExtras)
        > = [];
        for (const clip of item.clips) {
          const caption = clip.caption?.trim() || null;
          const links = clip.links.flatMap((link) => {
            const card = cards.get(storyLinkKey(link));
            return card ? [card] : [];
          });
          const extras: ClipExtras = {
            ...(caption ? { caption } : {}),
            ...(links.length ? { links } : {}),
          };
          if (clip.kind === "image") {
            clips.push({
              kind: "image",
              imageUrl: clip.imageUrl,
              durationSec: LANDING_STORY_IMAGE_SECONDS,
              ...extras,
            });
            continue;
          }
          const video = byId.get(clip.videoPublicId);
          if (!video) continue;
          clips.push({
            ...extras,
            kind: "video",
            publicId: video.publicId,
            title: video.title,
            status: video.status,
            playerUrl: video.playerUrl,
            hlsUrl: video.hlsUrl,
            ...(video.mp4Url ? { mp4Url: video.mp4Url } : {}),
            thumbnailUrl: video.thumbnailUrl,
            durationSec: video.durationSec,
          });
        }
        if (clips.length === 0) return [];
        return [{
          id: item.id,
          title: item.title,
          linkUrl: item.linkUrl ?? null,
          clips,
        }];
      }),
    };
  }

  private async loadActiveLandingStories() {
    const setting = await platformSettingsServiceInstance.get("landing_stories");
    return [...setting.items]
      .filter((item) => item.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id));
  }

  async getMedia() {
    const setting = await platformSettingsServiceInstance.get("landing_media");

    return {
      title: setting.title,
      items: filterActiveLandingShortcuts(setting.items).map(slimLandingShortcut),
    };
  }

  async getNews(limit = 8) {
    const items = await articleServiceInstance.listRecentForLanding(limit);
    return {
      items: items.map(slimLandingNews),
    };
  }

  async getEvents(limit = 4) {
    const items = await eventServiceInstance.listRecentForLanding(limit);
    return {
      items: items.map(slimLandingEvent),
    };
  }

  async getSpecialSales(limit = 12) {
    const [classifiedItems, ownerProductItems] = await Promise.all([
      classifiedListingServiceInstance.listSpecialSalesForLanding(Math.ceil(limit / 2)),
      ownerProductServiceInstance.listSpecialSalesForLanding(Math.floor(limit / 2)),
    ]);

    return {
      items: [
        ...classifiedItems.map((item) => slimLandingSpecialSale(item, "CLASSIFIED")),
        ...ownerProductItems.map((item) => slimLandingSpecialSale(item, "OWNER_PRODUCT")),
      ]
        .sort((a, b) => {
          const aUntil = a.promotionUntil ? new Date(a.promotionUntil).getTime() : 0;
          const bUntil = b.promotionUntil ? new Date(b.promotionUntil).getTime() : 0;
          return aUntil - bUntil || b.id - a.id;
        })
        .slice(0, limit),
    };
  }

  async getHotSearches(limit = 6) {
    const cached = this.hotCache.get(limit);
    if (cached && cached.expiresAt > Date.now()) {
      return { items: cached.items };
    }

    const settings = await platformSettingsServiceInstance.get("search_suggestions");
    const blockedKeys = new Set(settings.blockedTerms.map(normalizeSearchTermKey));
    const terms = await searchAnalyticsServiceInstance.listHotSearchTerms(
      settings.trendingDays,
      Math.max(limit * 4, 12),
      blockedKeys,
    );

    const items: HotSearchItem[] = [];
    const seen = new Set<string>();

    for (const row of terms) {
      if (items.length >= limit) break;

      const resolved = await this.resolveHotSearchItem(row.term, row.primaryResource, seen);
      if (!resolved) continue;

      const key = `${resolved.entityType}:${resolved.id}`;
      seen.add(key);
      items.push(resolved);
    }

    this.hotCache.set(limit, { expiresAt: Date.now() + HOT_CACHE_TTL_MS, items });
    return { items };
  }

  private async resolveHotSearchItem(
    term: string,
    primaryResource: SearchAnalyticsResource,
    seen: Set<string>,
  ) {
    const preferred: HotEntityType = primaryResource === "owner_product" ? "OWNER_PRODUCT" : "CLASSIFIED";
    const fallback: HotEntityType = preferred === "CLASSIFIED" ? "OWNER_PRODUCT" : "CLASSIFIED";

    const preferredBest = await this.bestMarketplaceItem(term, preferred, seen);
    if (preferredBest) {
      return slimLandingHotSearch(preferredBest.item, preferredBest.entityType, term);
    }

    const fallbackBest = await this.bestMarketplaceItem(term, fallback, seen);
    if (fallbackBest) {
      return slimLandingHotSearch(fallbackBest.item, fallbackBest.entityType, term);
    }

    return null;
  }

  private async bestMarketplaceItem(
    term: string,
    kind: HotEntityType,
    seen: Set<string>,
  ): Promise<ScoredHotCandidate | null> {
    const [titleHits, categoryId] = await Promise.all([
      this.searchMarketplaceFeed(kind, { search: term }),
      this.findCategoryIdForTerm(kind, term),
    ]);

    const categoryHits =
      categoryId != null ? await this.searchMarketplaceFeed(kind, { categoryId }) : [];

    const scored = new Map<string, ScoredHotCandidate>();

    const consider = (item: PackedHotCandidate, source: HotMatchSource) => {
      const key = `${kind}:${item.id}`;
      if (seen.has(key)) return;

      const score = scoreHotCandidate(item, term, source);
      const existing = scored.get(key);
      if (!existing || score > existing.score) {
        scored.set(key, { item, entityType: kind, score });
      }
    };

    for (const item of titleHits) consider(item, "title");
    for (const item of categoryHits) consider(item, "category");

    const ranked = [...scored.values()].sort(
      (a, b) => b.score - a.score || b.item.id - a.item.id,
    );

    const withCover = ranked.find((row) => Boolean(row.item.coverImage));
    return withCover ?? ranked[0] ?? null;
  }

  private async searchMarketplaceFeed(
    kind: HotEntityType,
    query: { search?: string; categoryId?: number },
  ): Promise<PackedHotCandidate[]> {
    if (kind === "CLASSIFIED") {
      const result = await classifiedListingServiceInstance.listFeed({
        ...HOT_FEED_QUERY,
        ...query,
      });
      return result.data.map(toPackedHotCandidate);
    }

    const result = await ownerProductServiceInstance.listFeed({
      ...HOT_FEED_QUERY,
      ...query,
      hasLocation: undefined,
    });
    return result.data.map(toPackedHotCandidate);
  }

  private async findCategoryIdForTerm(kind: HotEntityType, term: string) {
    const needle = likeSafe(term);
    if (needle.length < 2) return null;

    const domain = kind === "CLASSIFIED" ? "CLASSIFIED" : "OWNER_PRODUCT";
    const [row] = await dbServiceInstance.instance
      .select({ id: categories.id })
      .from(categories)
      .where(
        and(
          eq(categories.domain, domain),
          eq(categories.status, "ACTIVE"),
          isNull(categories.deletedAt),
          eq(categories.name, needle),
        ),
      )
      .limit(1);

    return row?.id ?? null;
  }

  private attachShortcutCount(
    item: LandingShortcutItem,
    counts: Awaited<ReturnType<LandingService["getCounts"]>>,
  ) {
    if (!item.countKey) return { ...item, count: null };

    return {
      ...item,
      count: counts[item.countKey] ?? 0,
    };
  }
}

export const landingServiceInstance = new LandingService();
