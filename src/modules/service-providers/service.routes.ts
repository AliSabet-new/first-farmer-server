import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  serviceOfferingMediaUpload,
  serviceProvidersControllerInstance,
  serviceRequestMediaUpload,
} from "@modules/service-providers/service.controller";
import {
  AdminReviewServiceRequestSchema,
  AdminServiceRequestQuerySchema,
  CreateServiceOfferingSchema,
  CreateServiceQuoteSchema,
  CreateServiceRequestSchema,
  PatchPresenceSharingSchema,
  PatchServiceRequestStatusSchema,
  PublicServiceOfferingQuerySchema,
  PublicServiceProviderQuerySchema,
  QuoteIdParamSchema,
  ServiceCategoryParamSchema,
  ServiceIdParamSchema,
  ServiceMarkersQuerySchema,
  ServiceOfferingMineQuerySchema,
  ServiceRequestMineQuerySchema,
  ServiceSlugParamSchema,
  UpdateServiceOfferingSchema,
  UpdateServiceQuoteSchema,
  UpsertServicePresenceSchema,
} from "@modules/service-providers/service.dto";

const c = serviceProvidersControllerInstance;

/** Public hub + provider directory */
const directoryRouter = Router();
directoryRouter.get("/categories", c.listCategories);
directoryRouter.get("/categories/:category", validate({ params: ServiceCategoryParamSchema }), c.getCategory);
directoryRouter.get("/", validate({ query: PublicServiceProviderQuerySchema }), c.listProviders);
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

/** Owner manage: offerings + presence */
const meServiceRouter = Router();
meServiceRouter.use(authMiddlewareInstance.authenticate);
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
meServiceRouter.get("/requests", validate({ query: ServiceRequestMineQuerySchema }), c.listMineRequests);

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

/** Admin */
const adminServiceRouter = Router();
adminServiceRouter.get(
  "/requests",
  validate({ query: AdminServiceRequestQuerySchema }),
  c.adminListRequests,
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
