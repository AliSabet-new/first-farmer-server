/**
 * Service PROVIDERS module — farming work / operated capacity.
 *
 * NOT goods suppliers:
 * - no catalog listings
 * - no price inquiries / supply RFP
 * - unit of work = profile calendar (MVP) + optional rate-card offerings
 * - matching = OPEN_REQUEST / DIRECT_INQUIRY jobs + quotes on free time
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
export { serviceCalendarServiceInstance } from "@modules/service-providers/service-calendar.service";
export { serviceDirectoryServiceInstance } from "@modules/service-providers/service-directory.service";
export { serviceApplicationServiceInstance } from "@modules/service-providers/service-application.service";
export { SERVICE_CATEGORY_REGISTRY, getServiceCategoryConfig } from "@/config/schema/service-category.registry";
