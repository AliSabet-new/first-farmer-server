import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminMarketplaceRequestController } from "@modules/admin/marketplace/admin-marketplace-request.controller";
import {
  AdminMarketplaceRequestApprovalBody,
  AdminMarketplaceRequestListQuery,
} from "@modules/admin/marketplace/admin-marketplace-request.dto";

const router = Router();

router.get(
  "/",
  validate({ query: AdminMarketplaceRequestListQuery }),
  adminMarketplaceRequestController.find,
);
router.get(
  "/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminMarketplaceRequestController.findOne,
);
router.patch(
  "/:id/approval",
  validate({ params: AdminIntIdParamSchema, body: AdminMarketplaceRequestApprovalBody }),
  adminMarketplaceRequestController.review,
);

export { router as adminMarketplaceRequestRoutes };
