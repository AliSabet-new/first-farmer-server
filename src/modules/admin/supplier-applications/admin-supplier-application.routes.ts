import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminSupplierApplicationController } from "@modules/admin/supplier-applications/admin-supplier-application.controller";
import {
  AdminSupplierApplicationListQuery,
  AdminSupplierApplicationReviewBody,
} from "@modules/admin/supplier-applications/admin-supplier-application.dto";

const router = Router();

router.get("/", validate({ query: AdminSupplierApplicationListQuery }), adminSupplierApplicationController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminSupplierApplicationController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminSupplierApplicationReviewBody }),
  adminSupplierApplicationController.review,
);

export { router as adminSupplierApplicationRoutes };
