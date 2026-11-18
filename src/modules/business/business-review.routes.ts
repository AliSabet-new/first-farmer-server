import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { businessReviewControllerInstance } from "@modules/business/business-review.controller";
import {
  BusinessReviewParamsSchema,
  CreateBusinessReviewSchema,
} from "@modules/business/business-review.dto";

const c = businessReviewControllerInstance;

const businessReviewRoutes = Router();

businessReviewRoutes.get(
  "/:businessId/reviews",
  validate({ params: BusinessReviewParamsSchema }),
  c.listPublic,
);

businessReviewRoutes.post(
  "/:businessId/reviews",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessReviewParamsSchema, body: CreateBusinessReviewSchema }),
  c.create,
);

export { businessReviewRoutes };
