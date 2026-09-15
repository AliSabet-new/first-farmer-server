/**
 * Service PROVIDERS module — farming work / operated capacity.
 *
 * Parity with goods suppliers (~80%): apply → approve → public profile,
 * single service request (optional target provider) → quotes → accept → chat.
 * Different: LIVE map pin, private calendar/outages, soft schedule (P1) /
 * paid reserve+بیعانه (P3) instead of catalog order/escrow.
 *
 * Phase roadmap: ../../../../docs/service-calendar-system.md
 * - Phase 1 (now): free match, farmer never sees provider calendar, no payment
 * - Phase 2: optional paid request boost (like supply promotions)
 * - Phase 3: بیعانه + real reserve (like SupplyContractService deposit)
 *
 * NOT goods suppliers:
 * - no catalog listings
 * - no supply RFP / product order tables in P1
 * - unit of work = profile calendar (MVP) + optional rate-card offerings
 *
 * Public: /service-providers, /services/:category, /service-offerings
 * Manage: /me/service (legacy alias: /me/business/service)
 * Jobs:   /service-jobs
 */
export {
  serviceProvidersPublicRoutes,
  serviceCategoryRoutes,
  serviceOfferingsPublicRoutes,
  meServiceRoutes,
  serviceJobsRoutes,
  adminServiceRoutes,
} from "@modules/service-providers/service.routes";

export {
  serviceApplicationRoutes,
  adminServiceApplicationRoutes,
} from "@modules/service-providers/service-application.routes";

export { serviceProfileServiceInstance } from "@modules/service-providers/service-profile.service";
export { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
export { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
export { serviceRequestServiceInstance } from "@modules/service-providers/service-request.service";
export { serviceReviewServiceInstance } from "@modules/service-providers/service-review.service";
export { serviceCalendarServiceInstance } from "@modules/service-providers/service-calendar.service";
export { serviceDirectoryServiceInstance } from "@modules/service-providers/service-directory.service";
export { serviceApplicationServiceInstance } from "@modules/service-providers/service-application.service";
export { serviceTrustServiceInstance } from "@modules/service-providers/service-trust.service";
export { SERVICE_CATEGORY_REGISTRY, getServiceCategoryConfig } from "@/config/schema/service-category.registry";
