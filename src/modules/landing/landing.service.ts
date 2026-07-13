import {
  filterActiveLandingBanners,
  filterActiveLandingPromoBanners,
  filterActiveLandingShortcuts,
  resolveActiveLandingAbout,
  resolveActiveLandingMapPromo,
  type LandingShortcutItem,
} from "@modules/platform-settings/platform-settings.registry";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { classifiedListingServiceInstance } from "@modules/classified-listing/classified-listing.service";
import { ownerProductServiceInstance } from "@modules/owner-product/owner-product.service";
import { articleServiceInstance } from "@modules/article/article.service";
import { eventServiceInstance } from "@modules/event/event.service";
import { marketPriceServiceInstance } from "@modules/market-price/market-price.service";
import { userServiceInstance } from "@modules/user/user.service";

import type { LandingMapMarkersQueryType, LandingQuerySchemaType } from "@modules/landing/landing.dto";

export class LandingService {
  async getHome(query: LandingQuerySchemaType) {
    const [bannersSetting, counts, classifiedListings, ownerProducts, articles, events, marketPrices] = await Promise.all([
      platformSettingsServiceInstance.get("landing_banners"),
      this.getCounts(),
      classifiedListingServiceInstance.listRecentForLanding(query.classifiedLimit),
      ownerProductServiceInstance.listRecentForLanding(query.ownerProductLimit),
      articleServiceInstance.listFeed({ page: 0, limit: query.articleLimit, sort: "newest" }),
      eventServiceInstance.listUpcoming({ page: 0, limit: query.eventLimit }),
      marketPriceServiceInstance.listLanding({
        hubLimit: query.hubLimit,
        itemsPerHub: query.itemsPerHub,
      }),
    ]);

    return {
      banners: filterActiveLandingBanners(bannersSetting.items),
      counts,
      marketPrices,
      ownerProducts,
      classifiedListings,
      articles: articles.data,
      events: events.data,
    };
  }

  async getCounts() {
    const [classifiedListings, ownerProducts, activeUsers] = await Promise.all([
      classifiedListingServiceInstance.countApprovedPublic(),
      ownerProductServiceInstance.countApprovedPublic(),
      userServiceInstance.countActivePublic(),
    ]);

    return {
      classifiedListings,
      ownerProducts,
      activeUsers,
      /** @deprecated use classifiedListings */
      advertisements: classifiedListings,
      /** @deprecated use ownerProducts */
      properties: ownerProducts,
    };
  }

  async getBanners() {
    const setting = await platformSettingsServiceInstance.get("landing_banners");
    return filterActiveLandingBanners(setting.items);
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
    return marketPriceServiceInstance.listLanding();
  }

  async getOwnerProducts(limit = 8) {
    return {
      items: await ownerProductServiceInstance.listRecentForLanding(limit),
    };
  }

  async getAds(limit = 8) {
    return {
      items: await classifiedListingServiceInstance.listRecentForLanding(limit),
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
    const [setting, counts] = await Promise.all([platformSettingsServiceInstance.get("landing_services"), this.getCounts()]);

    const items = filterActiveLandingShortcuts(setting.items).map((item) => this.attachShortcutCount(item, counts));

    return {
      title: setting.title,
      items,
      counts,
    };
  }

  async getMedia() {
    const setting = await platformSettingsServiceInstance.get("landing_media");

    return {
      title: setting.title,
      items: filterActiveLandingShortcuts(setting.items),
    };
  }

  async getNews(limit = 8) {
    return {
      items: await articleServiceInstance.listRecentForLanding(limit),
    };
  }

  async getEvents(limit = 4) {
    return {
      items: await eventServiceInstance.listRecentForLanding(limit),
    };
  }

  async getSpecialSales(limit = 12) {
    const [classifiedItems, ownerProductItems] = await Promise.all([
      classifiedListingServiceInstance.listSpecialSalesForLanding(Math.ceil(limit / 2)),
      ownerProductServiceInstance.listSpecialSalesForLanding(Math.floor(limit / 2)),
    ]);

    return {
      items: [
        ...classifiedItems.map((item) => ({ ...item, entityType: "CLASSIFIED" as const })),
        ...ownerProductItems.map((item) => ({ ...item, entityType: "OWNER_PRODUCT" as const })),
      ]
        .sort((a, b) => {
          const aUntil = a.promotionUntil ? new Date(a.promotionUntil).getTime() : 0;
          const bUntil = b.promotionUntil ? new Date(b.promotionUntil).getTime() : 0;
          return aUntil - bUntil || b.id - a.id;
        })
        .slice(0, limit),
    };
  }

  private attachShortcutCount(item: LandingShortcutItem, counts: Awaited<ReturnType<LandingService["getCounts"]>>) {
    if (!item.countKey) return { ...item, count: null };

    return {
      ...item,
      count: counts[item.countKey] ?? 0,
    };
  }
}

export const landingServiceInstance = new LandingService();
