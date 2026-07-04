import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { listingPromotionControllerInstance } from "@modules/listing-promotion/listing-promotion.controller";
import {
  ListingPromotionListingParamSchema,
  ListingPromotionPurchaseBodySchema,
} from "@modules/listing-promotion/listing-promotion.dto";

const router = Router();

router.get("/fees", listingPromotionControllerInstance.getFees);

router.post(
  "/:entity/:id/purchase",
  authMiddlewareInstance.authenticate,
  validate({ params: ListingPromotionListingParamSchema, body: ListingPromotionPurchaseBodySchema }),
  listingPromotionControllerInstance.purchase,
);

export { router as listingPromotionRoutes };
