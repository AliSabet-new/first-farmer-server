import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  businessControllerInstance,
  supplierTrustUpload,
} from "@modules/business/business.controller";
import {
  BusinessIdParamSchema,
  BusinessPublicListQuerySchema,
  BusinessSlugParamSchema,
  UpdateMyBusinessSchema,
} from "@modules/business/business.dto";
import { CreateSupplierTrustVerificationSchema } from "@modules/business/supplier-trust.dto";

const router = Router();

router.get("/me", authMiddlewareInstance.authenticate, businessControllerInstance.getMine);
router.get(
  "/me/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  businessControllerInstance.getMineById,
);
router.patch(
  "/me/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema, body: UpdateMyBusinessSchema }),
  businessControllerInstance.updateMineById,
);
router.get(
  "/me/:id/trust-verification",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  businessControllerInstance.getTrustVerification,
);
router.post(
  "/me/:id/trust-verification",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  supplierTrustUpload,
  validate({ body: CreateSupplierTrustVerificationSchema }),
  businessControllerInstance.createTrustVerification,
);

router.get("/", validate({ query: BusinessPublicListQuerySchema }), businessControllerInstance.listPublic);
router.get("/:slug", validate({ params: BusinessSlugParamSchema }), businessControllerInstance.getPublicBySlug);

export { router as businessRoutes };
