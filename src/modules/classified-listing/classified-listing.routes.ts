import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  classifiedListingControllerInstance,
  classifiedListingMediaUpload,
} from "@modules/classified-listing/classified-listing.controller";
import {
  ClassifiedFeedQuerySchema,
  ClassifiedIdParamSchema,
  ClassifiedMineQuerySchema,
  CreateClassifiedListingSchema,
  UpdateClassifiedListingSchema,
} from "@modules/classified-listing/classified-listing.dto";
import {
  ClassifiedReviewParamsSchema,
  CreateClassifiedReviewSchema,
} from "@modules/classified-listing/classified-listing-review.dto";
import { ListingRecentQuerySchema, ListingVisibilitySchema } from "@modules/listing/listing-feed.dto";

const router = Router();

router.get("/", validate({ query: ClassifiedFeedQuerySchema }), classifiedListingControllerInstance.listFeed);
router.get("/recent", validate({ query: ListingRecentQuerySchema }), classifiedListingControllerInstance.listRecentForLanding);
router.get("/special-sales", validate({ query: ListingRecentQuerySchema }), classifiedListingControllerInstance.listSpecialSales);

router.get(
  "/mine",
  authMiddlewareInstance.authenticate,
  validate({ query: ClassifiedMineQuerySchema }),
  classifiedListingControllerInstance.listMine,
);

router.get(
  "/mine/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.getMine,
);

router.get(
  "/:id/reviews",
  validate({ params: ClassifiedReviewParamsSchema }),
  classifiedListingControllerInstance.listReviews,
);

router.get(
  "/:id/similar",
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.listSimilar,
);

router.get("/:id", validate({ params: ClassifiedIdParamSchema }), classifiedListingControllerInstance.getPublic);

router.post(
  "/:id/reviews",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedReviewParamsSchema, body: CreateClassifiedReviewSchema }),
  classifiedListingControllerInstance.createReview,
);

router.post(
  "/",
  authMiddlewareInstance.authenticate,
  classifiedListingMediaUpload,
  validate({ body: CreateClassifiedListingSchema }),
  classifiedListingControllerInstance.create,
);

router.patch(
  "/:id/visibility",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema, body: ListingVisibilitySchema }),
  classifiedListingControllerInstance.setVisibility,
);

router.patch(
  "/:id",
  authMiddlewareInstance.authenticate,
  classifiedListingMediaUpload,
  validate({ params: ClassifiedIdParamSchema, body: UpdateClassifiedListingSchema }),
  classifiedListingControllerInstance.update,
);

router.post(
  "/:id/renew",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.renew,
);

router.post(
  "/:id/archive",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.archive,
);

router.post(
  "/:id/unarchive",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.unarchive,
);

router.delete(
  "/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: ClassifiedIdParamSchema }),
  classifiedListingControllerInstance.remove,
);

export { router as classifiedListingRoutes };
