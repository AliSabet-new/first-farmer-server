import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminSupplierTrustController } from "@modules/admin/supplier-trust/admin-supplier-trust.controller";
import {
  AdminSetBusinessTrustLevelBody,
  AdminSupplierTrustListQuery,
  AdminSupplierTrustReviewBody,
} from "@modules/business/supplier-trust.dto";

const router = Router();

router.get("/", validate({ query: AdminSupplierTrustListQuery }), adminSupplierTrustController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminSupplierTrustController.findOne);
router.post(
  "/:id/shahkar-check",
  validate({ params: AdminIntIdParamSchema }),
  adminSupplierTrustController.checkShahkar,
);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminSupplierTrustReviewBody }),
  adminSupplierTrustController.review,
);
router.patch(
  "/business/:id/level",
  validate({ params: AdminIntIdParamSchema, body: AdminSetBusinessTrustLevelBody }),
  adminSupplierTrustController.setBusinessLevel,
);

export { router as adminSupplierTrustRoutes };
