import {
  marketHubs,
  marketHubTrackedItems,
  marketPriceSnapshots,
  priceCommodities,
  priceCommodityVariants,
} from "@/config";

export const MARKET_HUB_SELECT = {
  id: marketHubs.id,
  name: marketHubs.name,
  slug: marketHubs.slug,
  provinceId: marketHubs.provinceId,
  cityId: marketHubs.cityId,
  sortOrder: marketHubs.sortOrder,
};

export const MARKET_HUB_DETAIL_SELECT = {
  ...MARKET_HUB_SELECT,
  publishDeadline: marketHubs.publishDeadline,
};

export const LANDING_PRICE_ITEM_SELECT = {
  hubId: marketPriceSnapshots.hubId,
  commodityId: marketPriceSnapshots.commodityId,
  variantId: marketPriceSnapshots.variantId,
  minPrice: marketPriceSnapshots.minPrice,
  maxPrice: marketPriceSnapshots.maxPrice,
  referencePrice: marketPriceSnapshots.referencePrice,
  effectiveDate: marketPriceSnapshots.effectiveDate,
  commodityName: priceCommodities.name,
  commodityUnit: priceCommodities.unit,
  variantName: priceCommodityVariants.name,
  displayOrder: marketHubTrackedItems.displayOrder,
};

export const DEFAULT_LANDING_HUB_LIMIT = 3;
export const DEFAULT_LANDING_ITEMS_PER_HUB = 8;
