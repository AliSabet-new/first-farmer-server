/**
 * Landing responses should carry only fields the home page reads.
 * Keep shared list/detail serializers untouched for other routes.
 */

type LooseRecord = Record<string, unknown>;

const asRecord = (value: unknown): LooseRecord =>
  value && typeof value === "object" ? (value as LooseRecord) : {};

const pickString = (value: unknown): string | null => {
  if (value == null) return null;
  const text = String(value);
  return text.length > 0 ? text : null;
};

const pickNumber = (value: unknown): number | null => {
  if (value == null || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

export const slimLandingBanner = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: String(row.id ?? ""),
    title: pickString(row.title),
    imagePath: pickString(row.imagePath) ?? "",
    linkUrl: pickString(row.linkUrl),
  };
};

export const slimLandingAd = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title) ?? "",
    price: pickString(row.price),
    isNegotiable: Boolean(row.isNegotiable),
    discount: pickString(row.discount),
    coverImage: pickString(row.coverImage),
    hasVideo: Boolean(row.hasVideo),
    cityName: pickString(row.cityName),
    locationLabel: pickString(row.locationLabel),
    categoryName: pickString(row.categoryName),
    publishedAt: pickString(row.publishedAt),
    createdAt: pickString(row.createdAt),
  };
};

export const slimLandingOwnerProduct = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title),
    price: pickString(row.price) ?? "0",
    weight: pickString(row.weight),
    weightUnit: pickString(row.weightUnit),
    isNegotiable: Boolean(row.isNegotiable),
    discount: pickString(row.discount),
    coverImage: pickString(row.coverImage),
    hasVideo: Boolean(row.hasVideo),
    cityName: pickString(row.cityName),
    locationLabel: pickString(row.locationLabel),
    publishedAt: pickString(row.publishedAt),
    createdAt: pickString(row.createdAt),
    processStatus: pickString(row.processStatus),
  };
};

export const slimLandingHotSearch = (
  item: unknown,
  entityType: "CLASSIFIED" | "OWNER_PRODUCT",
  searchTerm: string,
) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title) ?? "",
    coverImage: pickString(row.coverImage),
    cityName: pickString(row.cityName),
    locationLabel: pickString(row.locationLabel),
    entityType,
    searchTerm,
  };
};

export const slimLandingSpecialSale = (
  item: unknown,
  entityType: "CLASSIFIED" | "OWNER_PRODUCT",
) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title) ?? "",
    price: pickString(row.price),
    isNegotiable: Boolean(row.isNegotiable),
    discount: pickString(row.discount),
    coverImage: pickString(row.coverImage),
    cityName: pickString(row.cityName),
    promotionUntil: pickString(row.promotionUntil),
    promotionDiscountPercent: pickNumber(row.promotionDiscountPercent),
    entityType,
  };
};

export const slimLandingMarketPrice = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: String(row.id ?? ""),
    hubName: pickString(row.hubName) ?? "",
    commodityName: pickString(row.commodityName) ?? "",
    commodityIcon: pickString(row.commodityIcon),
    minPrice: pickString(row.minPrice),
    maxPrice: pickString(row.maxPrice),
    referencePrice: pickString(row.referencePrice),
    changePercent: pickNumber(row.changePercent),
    minChangePercent: pickNumber(row.minChangePercent),
    maxChangePercent: pickNumber(row.maxChangePercent),
    changeType: typeof row.changeType === "string" ? row.changeType : null,
    basisStatus: typeof row.basisStatus === "string" ? row.basisStatus : "missing-baseline",
    basisDate: pickString(row.basisDate),
    weeksDistance: pickNumber(row.weeksDistance),
    isSupplyDemand:
      row.isSupplyDemand === true || row.isSupplyDemand === 1 || row.isSupplyDemand === "1",
  };
};

export const slimLandingNews = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title) ?? "",
    blogPriority: pickNumber(row.blogPriority),
    type: pickString(row.type),
  };
};

export const slimLandingEvent = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: Number(row.id),
    title: pickString(row.title) ?? "",
    slug: pickString(row.slug) ?? "",
    coverImage: pickString(row.coverImage),
    location: pickString(row.location),
    startsAt: pickString(row.startsAt) ?? "",
  };
};

export const slimLandingShortcut = (item: unknown) => {
  const row = asRecord(item);
  return {
    id: String(row.id ?? ""),
    title: pickString(row.title) ?? "",
    href: pickString(row.href) ?? "",
    iconKey: pickString(row.iconKey) ?? "products",
    description: pickString(row.description),
    count: row.count == null ? null : pickNumber(row.count),
  };
};

export const slimLandingCounts = (counts: {
  classifiedListings: number;
  ownerProducts: number;
  activeUsers: number;
}) => ({
  classifiedListings: counts.classifiedListings,
  ownerProducts: counts.ownerProducts,
  activeUsers: counts.activeUsers,
});
