import { Router } from "express";

import { validate } from "@/core";
import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminListingPromotionController } from "@modules/admin/listing-promotions/admin-listing-promotion.controller";
import { AdminListingPromotionRecordsQuerySchema } from "@modules/admin/listing-promotions/admin-listing-promotion.dto";
import {
  AdminListingPromotionGrantBodySchema,
  ListingPromotionListingParamSchema,
} from "@modules/listing-promotion/listing-promotion.dto";

const router = Router();

router.get(
  "/records",
  validate({ query: AdminListingPromotionRecordsQuerySchema }),
  adminListingPromotionController.listRecords,
);

router.get(
  "/records/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminListingPromotionController.getRecord,
);

router.post(
  "/:entity/:id/grant",
  validate({ params: ListingPromotionListingParamSchema, body: AdminListingPromotionGrantBodySchema }),
  adminListingPromotionController.grant,
);

export { router as adminListingPromotionRoutes };
