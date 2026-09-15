import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminServiceTrustController } from "@modules/admin/service-trust/admin-service-trust.controller";
import {
  AdminServiceTrustListQuery,
  AdminServiceTrustReviewBody,
  AdminSetServiceTrustLevelBody,
} from "@modules/service-providers/service-trust.dto";

const router = Router();

router.get("/", validate({ query: AdminServiceTrustListQuery }), adminServiceTrustController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminServiceTrustController.findOne);
router.post(
  "/:id/shahkar-check",
  validate({ params: AdminIntIdParamSchema }),
  adminServiceTrustController.checkShahkar,
);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminServiceTrustReviewBody }),
  adminServiceTrustController.review,
);
router.patch(
  "/service/:id/level",
  validate({ params: AdminIntIdParamSchema, body: AdminSetServiceTrustLevelBody }),
  adminServiceTrustController.setServiceLevel,
);

export { router as adminServiceTrustRoutes };
