import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminSupplierTrustController } from "@modules/admin/supplier-trust/admin-supplier-trust.controller";
import {
  AdminSupplierTrustListQuery,
  AdminSupplierTrustReviewBody,
} from "@modules/business/supplier-trust.dto";

const router = Router();

router.get("/", validate({ query: AdminSupplierTrustListQuery }), adminSupplierTrustController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminSupplierTrustController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminSupplierTrustReviewBody }),
  adminSupplierTrustController.review,
);

export { router as adminSupplierTrustRoutes };
