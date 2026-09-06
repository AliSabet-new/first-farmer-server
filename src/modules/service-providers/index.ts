/**
 * Service PROVIDERS module — farming work / operated capacity.
 *
 * NOT goods suppliers:
 * - no catalog listings
 * - no price inquiries / supply RFP
 * - unit of work = offering; matching = service job + quote
 *
 * Public: /service-providers, /services/:category
 * Manage: /me/business/service (offerings, presence, inbox)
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

export { serviceOfferingServiceInstance } from "@modules/service-providers/service-offering.service";
export { servicePresenceServiceInstance } from "@modules/service-providers/service-presence.service";
export { serviceRequestServiceInstance } from "@modules/service-providers/service-request.service";
export { serviceDirectoryServiceInstance } from "@modules/service-providers/service-directory.service";
export { SERVICE_CATEGORY_REGISTRY, getServiceCategoryConfig } from "@/config/schema/service-category.registry";
