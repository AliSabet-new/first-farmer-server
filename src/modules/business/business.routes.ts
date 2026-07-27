import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  businessControllerInstance,
  businessProfileMediaUpload,
  supplierTrustUpload,
} from "@modules/business/business.controller";
import {
  BusinessIdParamSchema,
  BusinessPublicListQuerySchema,
  BusinessSlugParamSchema,
  CreateBusinessReviewSchema,
  UpdateMyBusinessSchema,
} from "@modules/business/business.dto";
import {
  CreateFeaturedTrustRequestSchema,
  CreateIdentityTrustVerificationSchema,
  CreateSpecialtyTrustVerificationSchema,
} from "@modules/business/supplier-trust.dto";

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
  businessProfileMediaUpload,
  validate({ params: BusinessIdParamSchema, body: UpdateMyBusinessSchema }),
  businessControllerInstance.updateMineById,
);

router.get(
  "/me/:id/trust",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  businessControllerInstance.getTrustSummary,
);
router.get(
  "/me/:id/trust-verification",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  businessControllerInstance.getTrustVerification,
);
router.post(
  "/me/:id/specialty-verification",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  supplierTrustUpload,
  validate({ body: CreateSpecialtyTrustVerificationSchema }),
  businessControllerInstance.createSpecialtyVerification,
);
router.post(
  "/me/:id/trust-verification",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema }),
  supplierTrustUpload,
  validate({ body: CreateIdentityTrustVerificationSchema }),
  businessControllerInstance.createTrustVerification,
);
router.post(
  "/me/:id/featured-request",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema, body: CreateFeaturedTrustRequestSchema }),
  businessControllerInstance.createFeaturedRequest,
);

router.get("/:id/reviews", validate({ params: BusinessIdParamSchema }), businessControllerInstance.listReviews);
router.post(
  "/:id/reviews",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessIdParamSchema, body: CreateBusinessReviewSchema }),
  businessControllerInstance.createReview,
);

router.get("/", validate({ query: BusinessPublicListQuerySchema }), businessControllerInstance.listPublic);
router.get("/:slug", validate({ params: BusinessSlugParamSchema }), businessControllerInstance.getPublicBySlug);

export { router as businessRoutes };
