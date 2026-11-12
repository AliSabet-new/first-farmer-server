import { Router } from "express";

import { validate } from "@/core";

import { businessControllerInstance } from "@modules/business/business.controller";
import {
  AdminApplicationListQuerySchema,
  AdminBusinessByPhoneQuerySchema,
  AdminBusinessListQuerySchema,
  AdminClaimOwnerPhoneSchema,
  AdminProvisionBusinessSchema,
  AdminProvisionPlatformBusinessSchema,
  AdminReviewApplicationSchema,
  AdminVerifyOwnerClaimSchema,
  AdminRevokeBusinessKindSchema,
  AdminSoftDeleteBusinessSchema,
  AdminSetListingModeSchema,
  AdminUpdatePlatformBusinessSchema,
  AdminSuspendBusinessSchema,
  BusinessApplicationIdParamSchema,
  UpdateBusinessApplicationSchema,
} from "@modules/business/business.dto";
import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import {
  businessApplicationMediaUpload,
  businessProfileMediaUpload,
  hydrateBusinessApplicationBody,
  hydrateBusinessProfileBody,
} from "@modules/business/business-application-upload";

const router = Router();

router.get("/", validate({ query: AdminApplicationListQuerySchema }), businessControllerInstance.adminList);
router.get("/by-phone", validate({ query: AdminBusinessByPhoneQuerySchema }), businessControllerInstance.adminLookupByPhone);
router.post(
  "/provision",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ body: AdminProvisionBusinessSchema }),
  businessControllerInstance.adminProvision,
);
router.post(
  "/provision-platform",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ body: AdminProvisionPlatformBusinessSchema }),
  businessControllerInstance.adminProvisionPlatform,
);
router.get("/:id", validate({ params: BusinessApplicationIdParamSchema }), businessControllerInstance.adminGet);
router.post(
  "/:id/shahkar-check",
  validate({ params: BusinessApplicationIdParamSchema }),
  businessControllerInstance.adminCheckShahkar,
);
router.patch(
  "/:id",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ params: BusinessApplicationIdParamSchema, body: UpdateBusinessApplicationSchema }),
  businessControllerInstance.adminUpdate,
);
router.post(
  "/:id/review",
  validate({ params: BusinessApplicationIdParamSchema, body: AdminReviewApplicationSchema }),
  businessControllerInstance.adminReview,
);

export { router as adminBusinessApplicationRoutes };

const businessAdminRouter = Router();
businessAdminRouter.get(
  "/",
  validate({ query: AdminBusinessListQuerySchema }),
  businessControllerInstance.adminListBusinesses,
);
businessAdminRouter.get(
  "/:id",
  validate({ params: AdminIntIdParamSchema }),
  businessControllerInstance.adminGetBusiness,
);
businessAdminRouter.patch(
  "/:id/profile",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ params: AdminIntIdParamSchema, body: AdminUpdatePlatformBusinessSchema }),
  businessControllerInstance.adminUpdatePlatform,
);
businessAdminRouter.patch(
  "/:id/listing-mode",
  validate({ params: AdminIntIdParamSchema, body: AdminSetListingModeSchema }),
  businessControllerInstance.adminSetListingMode,
);
businessAdminRouter.post(
  "/:id/owner-claim",
  validate({ params: AdminIntIdParamSchema, body: AdminClaimOwnerPhoneSchema }),
  businessControllerInstance.adminSendOwnerClaim,
);
businessAdminRouter.post(
  "/:id/owner-claim/verify",
  validate({ params: AdminIntIdParamSchema, body: AdminVerifyOwnerClaimSchema }),
  businessControllerInstance.adminVerifyOwnerClaim,
);
businessAdminRouter.post(
  "/:id/suspend",
  validate({ params: AdminIntIdParamSchema, body: AdminSuspendBusinessSchema }),
  businessControllerInstance.adminSuspend,
);
businessAdminRouter.post(
  "/:id/revoke-kind",
  validate({ params: AdminIntIdParamSchema, body: AdminRevokeBusinessKindSchema }),
  businessControllerInstance.adminRevokeKind,
);
businessAdminRouter.post(
  "/:id/soft-delete",
  validate({ params: AdminIntIdParamSchema, body: AdminSoftDeleteBusinessSchema }),
  businessControllerInstance.adminSoftDelete,
);
export { businessAdminRouter as adminBusinessRoutes };
