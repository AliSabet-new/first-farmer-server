import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  serviceOfferingMediaUpload,
  serviceProvidersControllerInstance,
  serviceRequestMediaUpload,
  serviceTrustUpload,
} from "@modules/service-providers/service.controller";
import { CreateSpecialtyTrustVerificationSchema } from "@modules/service-providers/service-trust.dto";
import {
  AdminReviewServiceRequestSchema,
  AdminServiceRequestQuerySchema,
  CreateAvailabilitySlotSchema,
  CreateServiceOfferingSchema,
  CreateServiceQuoteSchema,
  CreateServiceRequestSchema,
  ListAvailabilitySlotsQuerySchema,
  PatchPresenceSharingSchema,
  PatchServiceRequestStatusSchema,
  PublicServiceOfferingQuerySchema,
  PublicServiceProviderQuerySchema,
  PublicServiceSuggestQuerySchema,
  PublicAvailabilityQuerySchema,
  QuoteIdParamSchema,
  ServiceCategoryParamSchema,
  ServiceIdParamSchema,
  ServiceMarkersQuerySchema,
  ServiceOfferingMineQuerySchema,
  ServiceRequestMineQuerySchema,
  ServiceSlugParamSchema,
  UpdateAvailabilitySlotSchema,
  UpdateServiceOfferingSchema,
  UpdateServiceQuoteSchema,
  UpsertServicePresenceSchema,
} from "@modules/service-providers/service.dto";
import {
  CreateServiceProfileReviewSchema,
  ServiceProfileReviewParamsSchema,
} from "@modules/service-providers/service-review.dto";
import { PatchServiceProfileSchema } from "@modules/business/business.dto";
import {
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
} from "@modules/business/business-application-upload";

const c = serviceProvidersControllerInstance;

/** Public hub + provider directory */
const directoryRouter = Router();
directoryRouter.get("/categories", c.listCategories);
directoryRouter.get("/categories/:category", validate({ params: ServiceCategoryParamSchema }), c.getCategory);
directoryRouter.get(
  "/availability",
  validate({ query: PublicAvailabilityQuerySchema }),
  c.listPublicAvailability,
);
directoryRouter.get("/", validate({ query: PublicServiceProviderQuerySchema }), c.listProviders);
directoryRouter.get(
  "/search-suggest",
  validate({ query: PublicServiceSuggestQuerySchema }),
  c.suggestProviders,
);
directoryRouter.get(
  "/:slug/reviews",
  validate({ params: ServiceProfileReviewParamsSchema }),
  c.listProviderReviews,
);
directoryRouter.post(
  "/:slug/reviews",
  authMiddlewareInstance.authenticate,
  validate({ params: ServiceProfileReviewParamsSchema, body: CreateServiceProfileReviewSchema }),
  c.createProviderReview,
);
directoryRouter.get("/:slug", validate({ params: ServiceSlugParamSchema }), c.getProvider);

/** Category browse: offerings + LIVE/STATIC markers */
const categoryRouter = Router({ mergeParams: true });
categoryRouter.get(
  "/offerings",
  validate({ params: ServiceCategoryParamSchema, query: PublicServiceOfferingQuerySchema }),
  c.listOfferingsByCategory,
);
categoryRouter.get(
  "/markers",
  validate({ params: ServiceCategoryParamSchema, query: ServiceMarkersQuerySchema }),
  c.listMarkers,
);

const offeringsPublicRouter = Router();
offeringsPublicRouter.get("/:id", validate({ params: ServiceIdParamSchema }), c.getOfferingPublic);

/** Owner manage: profile + offerings + presence */
const meServiceRouter = Router();
meServiceRouter.use(authMiddlewareInstance.authenticate);
meServiceRouter.patch(
  "/profile",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ body: PatchServiceProfileSchema }),
  c.patchProfile,
);
meServiceRouter.get("/offerings", validate({ query: ServiceOfferingMineQuerySchema }), c.listMineOfferings);
meServiceRouter.post(
  "/offerings",
  serviceOfferingMediaUpload,
  validate({ body: CreateServiceOfferingSchema }),
  c.createOffering,
);
meServiceRouter.get("/offerings/:id", validate({ params: ServiceIdParamSchema }), c.getMineOffering);
meServiceRouter.patch(
  "/offerings/:id",
  serviceOfferingMediaUpload,
  validate({ params: ServiceIdParamSchema, body: UpdateServiceOfferingSchema }),
  c.updateOffering,
);
meServiceRouter.delete("/offerings/:id", validate({ params: ServiceIdParamSchema }), c.removeOffering);
meServiceRouter.put("/presence", validate({ body: UpsertServicePresenceSchema }), c.upsertPresence);
meServiceRouter.post("/presence/offline", c.setPresenceOffline);
/** @deprecated Prefer POST /presence/offline — :id ignored (presence is 1:1 per profile). */
meServiceRouter.post(
  "/presence/:id/offline",
  validate({ params: ServiceIdParamSchema }),
  c.setPresenceOffline,
);
meServiceRouter.patch(
  "/presence-sharing",
  validate({ body: PatchPresenceSharingSchema }),
  c.patchPresenceSharing,
);
meServiceRouter.get(
  "/calendar/slots",
  validate({ query: ListAvailabilitySlotsQuerySchema }),
  c.listAvailabilitySlots,
);
meServiceRouter.post(
  "/calendar/slots",
  validate({ body: CreateAvailabilitySlotSchema }),
  c.createAvailabilitySlot,
);
meServiceRouter.patch(
  "/calendar/slots/:id",
  validate({ params: ServiceIdParamSchema, body: UpdateAvailabilitySlotSchema }),
  c.updateAvailabilitySlot,
);
meServiceRouter.delete(
  "/calendar/slots/:id",
  validate({ params: ServiceIdParamSchema }),
  c.removeAvailabilitySlot,
);
meServiceRouter.get("/requests", validate({ query: ServiceRequestMineQuerySchema }), c.listMineRequests);
meServiceRouter.get("/trust", c.getTrustSummary);
meServiceRouter.post(
  "/specialty-verification",
  serviceTrustUpload,
  validate({ body: CreateSpecialtyTrustVerificationSchema }),
  c.createSpecialtyVerification,
);

meServiceRouter.delete(
  "/greenhouse/inventory/:id",
  validate({ params: ServiceIdParamSchema }),
  c.deleteGreenhouseInventory,
);
meServiceRouter.patch(
  "/greenhouse/inventory/:id",
  validate({ params: ServiceIdParamSchema }),
  c.updateGreenhouseInventory,
);
meServiceRouter.post("/greenhouse/inventory", c.createGreenhouseInventory);
meServiceRouter.get("/greenhouse/inventory", c.listGreenhouseInventory);
meServiceRouter.delete(
  "/greenhouse/capacity/:id",
  validate({ params: ServiceIdParamSchema }),
  c.deleteGreenhouseCapacity,
);
meServiceRouter.patch(
  "/greenhouse/capacity/:id",
  validate({ params: ServiceIdParamSchema }),
  c.updateGreenhouseCapacity,
);
meServiceRouter.post("/greenhouse/capacity", c.createGreenhouseCapacity);
meServiceRouter.get("/greenhouse/capacity", c.listGreenhouseCapacity);

/** Farmer + provider jobs */
const jobsRouter = Router();
jobsRouter.use(authMiddlewareInstance.authenticate);
jobsRouter.get("/", validate({ query: ServiceRequestMineQuerySchema }), c.listMineRequests);
jobsRouter.post("/", serviceRequestMediaUpload, validate({ body: CreateServiceRequestSchema }), c.createRequest);
jobsRouter.get("/:id", validate({ params: ServiceIdParamSchema }), c.getMineRequest);
jobsRouter.patch(
  "/:id/status",
  validate({ params: ServiceIdParamSchema, body: PatchServiceRequestStatusSchema }),
  c.patchRequestStatus,
);
jobsRouter.post(
  "/:id/quotes",
  serviceRequestMediaUpload,
  validate({ params: ServiceIdParamSchema, body: CreateServiceQuoteSchema }),
  c.createQuote,
);
jobsRouter.patch(
  "/:id/quotes/:quoteId",
  validate({ params: QuoteIdParamSchema, body: UpdateServiceQuoteSchema }),
  c.updateQuote,
);
jobsRouter.post(
  "/:id/quotes/:quoteId/withdraw",
  validate({ params: QuoteIdParamSchema }),
  c.withdrawQuote,
);
jobsRouter.post(
  "/:id/quotes/:quoteId/accept",
  validate({ params: QuoteIdParamSchema }),
  c.acceptQuote,
);
jobsRouter.post(
  "/:id/quotes/:quoteId/reject",
  validate({ params: QuoteIdParamSchema }),
  c.rejectQuote,
);
jobsRouter.post(
  "/:id/repost",
  validate({ params: ServiceIdParamSchema }),
  c.repostRequest,
);

/** Admin */
const adminServiceRouter = Router();
adminServiceRouter.get(
  "/requests",
  validate({ query: AdminServiceRequestQuerySchema }),
  c.adminListRequests,
);
adminServiceRouter.get(
  "/requests/:id",
  validate({ params: ServiceIdParamSchema }),
  c.adminGetRequest,
);
adminServiceRouter.post(
  "/requests/:id/review",
  validate({ params: ServiceIdParamSchema, body: AdminReviewServiceRequestSchema }),
  c.adminReviewRequest,
);

export {
  directoryRouter as serviceProvidersPublicRoutes,
  categoryRouter as serviceCategoryRoutes,
  offeringsPublicRouter as serviceOfferingsPublicRoutes,
  meServiceRouter as meServiceRoutes,
  jobsRouter as serviceJobsRoutes,
  adminServiceRouter as adminServiceRoutes,
};
