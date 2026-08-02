import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import {
  businessControllerInstance,
  businessProfileMediaUpload,
  supplierTrustUpload,
} from "@modules/business/business.controller";
import {
  businessCoworkerAvatarUpload,
  businessCoworkerControllerInstance,
} from "@modules/business-coworker/business-coworker.controller";
import {
  BusinessCoworkerBusinessIdParamSchema,
  BusinessCoworkerIdParamSchema,
  CreateBusinessCoworkerSchema,
  UpdateBusinessCoworkerSchema,
} from "@modules/business-coworker/business-coworker.dto";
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

router.get(
  "/:id/coworkers",
  validate({ params: BusinessCoworkerBusinessIdParamSchema }),
  businessCoworkerControllerInstance.listPublic,
);
router.get(
  "/me/:id/coworkers",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessCoworkerBusinessIdParamSchema }),
  businessCoworkerControllerInstance.listMine,
);
router.post(
  "/me/:id/coworkers",
  authMiddlewareInstance.authenticate,
  businessCoworkerAvatarUpload,
  validate({ params: BusinessCoworkerBusinessIdParamSchema, body: CreateBusinessCoworkerSchema }),
  businessCoworkerControllerInstance.create,
);
router.patch(
  "/me/:id/coworkers/:coworkerId",
  authMiddlewareInstance.authenticate,
  businessCoworkerAvatarUpload,
  validate({ params: BusinessCoworkerIdParamSchema, body: UpdateBusinessCoworkerSchema }),
  businessCoworkerControllerInstance.update,
);
router.delete(
  "/me/:id/coworkers/:coworkerId",
  authMiddlewareInstance.authenticate,
  validate({ params: BusinessCoworkerIdParamSchema }),
  businessCoworkerControllerInstance.remove,
);

router.get("/", validate({ query: BusinessPublicListQuerySchema }), businessControllerInstance.listPublic);
router.get(
  "/:slug",
  authMiddlewareInstance.optionalAuth,
  validate({ params: BusinessSlugParamSchema }),
  businessControllerInstance.getPublicBySlug,
);

export { router as businessRoutes };
