import { filterActiveLandingBanners } from "@modules/platform-settings/platform-settings.registry";
import { platformSettingsServiceInstance } from "@modules/platform-settings";
import { classifiedListingServiceInstance } from "@modules/classified-listing/classified-listing.service";
import { ownerProductServiceInstance } from "@modules/owner-product/owner-product.service";
import { articleServiceInstance } from "@modules/article/article.service";
import { eventServiceInstance } from "@modules/event/event.service";
import { marketPriceServiceInstance } from "@modules/market-price/market-price.service";

import type { LandingQuerySchemaType } from "@modules/landing/landing.dto";

export class LandingService {
  async getHome(query: LandingQuerySchemaType) {
    const [
      bannersSetting,
      counts,
      classifiedListings,
      ownerProducts,
      articles,
      events,
      marketPrices,
    ] = await Promise.all([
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
    const [classifiedListings, ownerProducts] = await Promise.all([
      classifiedListingServiceInstance.countApprovedPublic(),
      ownerProductServiceInstance.countApprovedPublic(),
    ]);

    return {
      classifiedListings,
      ownerProducts,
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
}

export const landingServiceInstance = new LandingService();
