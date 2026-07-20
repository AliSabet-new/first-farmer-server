import { Router } from "express";

import { validate } from "@/core";

import { adminListingPromotionController } from "@modules/admin/listing-promotions/admin-listing-promotion.controller";
import {
  AdminListingPromotionGrantBodySchema,
  ListingPromotionListingParamSchema,
} from "@modules/listing-promotion/listing-promotion.dto";

const router = Router();

router.post(
  "/:entity/:id/grant",
  validate({ params: ListingPromotionListingParamSchema, body: AdminListingPromotionGrantBodySchema }),
  adminListingPromotionController.grant,
);

export { router as adminListingPromotionRoutes };
