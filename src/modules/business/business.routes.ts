import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { businessControllerInstance, supplierTrustUpload } from "@modules/business/business.controller";
import {
  BusinessApplicationIdParamSchema,
  BusinessHubQuerySchema,
  BusinessMineQuerySchema,
  BusinessSlugParamSchema,
  CreateBusinessApplicationSchema,
  PatchBusinessChildSchema,
  PatchServiceProfileSchema,
  PatchMyBusinessSchema,
  PublicSupplierQuerySchema,
  PublicSupplierSuggestQuerySchema,
  SubmitBusinessApplicationSchema,
  UpdateBusinessApplicationSchema,
} from "@modules/business/business.dto";
import {
  BusinessTrustParamSchema,
  BusinessTrustQuerySchema,
  CreateFeaturedTrustRequestSchema,
  CreateSpecialtyTrustVerificationSchema,
} from "@modules/business/supplier-trust.dto";
import {
  businessApplicationMediaUpload,
  businessProfileMediaUpload,
  hydrateBusinessApplicationBody,
  hydrateBusinessProfileBody,
} from "@modules/business/business-application-upload";
import { createOwnerInboxRoutes, createOwnerListingRoutes } from "@modules/supply/supply.routes";
import { LockCollateralBodySchema } from "@modules/supply/supply-contract.dto";
import { meServiceRoutes } from "@modules/service-providers";

const applicationRouter = Router();
applicationRouter.use(authMiddlewareInstance.authenticate);
applicationRouter.get("/mine", validate({ query: BusinessMineQuerySchema }), businessControllerInstance.listMineApplications);
applicationRouter.post(
  "/",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ body: CreateBusinessApplicationSchema }),
  businessControllerInstance.createApplication,
);
applicationRouter.get("/:id", validate({ params: BusinessApplicationIdParamSchema }), businessControllerInstance.getApplication);
applicationRouter.delete(
  "/:id",
  validate({ params: BusinessApplicationIdParamSchema }),
  businessControllerInstance.deleteRejectedApplication,
);
applicationRouter.patch(
  "/:id",
  businessApplicationMediaUpload,
  hydrateBusinessApplicationBody,
  validate({ params: BusinessApplicationIdParamSchema, body: UpdateBusinessApplicationSchema }),
  businessControllerInstance.updateApplication,
);
applicationRouter.post(
  "/:id/submit",
  validate({ params: BusinessApplicationIdParamSchema, body: SubmitBusinessApplicationSchema }),
  businessControllerInstance.submitApplication,
);

const meRouter = Router();
meRouter.use("/product/listings", createOwnerListingRoutes("PRODUCT"));
meRouter.use("/inputs/listings", createOwnerListingRoutes("INPUTS"));
meRouter.use("/equipment/listings", createOwnerListingRoutes("EQUIPMENT"));
meRouter.use("/product/requests", createOwnerInboxRoutes("PRODUCT"));
meRouter.use("/inputs/requests", createOwnerInboxRoutes("INPUTS"));
meRouter.use("/equipment/requests", createOwnerInboxRoutes("EQUIPMENT"));
meRouter.use(authMiddlewareInstance.authenticate);
meRouter.post(
  "/product/collateral/lock",
  validate({ body: LockCollateralBodySchema }),
  businessControllerInstance.lockProductCollateral,
);
meRouter.get("/", validate({ query: BusinessHubQuerySchema }), businessControllerInstance.getMine);
meRouter.patch("/", validate({ body: PatchMyBusinessSchema }), businessControllerInstance.patchMine);
meRouter.patch(
  "/product",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ body: PatchBusinessChildSchema }),
  businessControllerInstance.patchProductChild,
);
meRouter.patch(
  "/inputs",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ body: PatchBusinessChildSchema }),
  businessControllerInstance.patchInputsChild,
);
meRouter.patch(
  "/equipment",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ body: PatchBusinessChildSchema }),
  businessControllerInstance.patchEquipmentChild,
);
/** Must be registered before mounting meServiceRoutes under /service. */
meRouter.patch(
  "/service",
  businessProfileMediaUpload,
  hydrateBusinessProfileBody,
  validate({ body: PatchServiceProfileSchema }),
  businessControllerInstance.patchServiceChild,
);
/** Legacy alias: /me/business/service/* → same owner manage routes as /me/service/* */
meRouter.use("/service", meServiceRoutes);
meRouter.get(
  "/:id/trust",
  validate({ params: BusinessTrustParamSchema, query: BusinessTrustQuerySchema }),
  businessControllerInstance.getTrustSummary,
);
meRouter.get(
  "/:id/trust-verification",
  validate({ params: BusinessTrustParamSchema }),
  businessControllerInstance.getTrustVerification,
);
meRouter.post(
  "/:id/specialty-verification",
  validate({ params: BusinessTrustParamSchema, query: BusinessTrustQuerySchema }),
  supplierTrustUpload,
  validate({ body: CreateSpecialtyTrustVerificationSchema }),
  businessControllerInstance.createSpecialtyVerification,
);
meRouter.post(
  "/:id/featured-request",
  validate({ params: BusinessTrustParamSchema, body: CreateFeaturedTrustRequestSchema }),
  businessControllerInstance.createFeaturedRequest,
);

const supplierRouter = Router();
supplierRouter.get(
  "/search-suggest",
  validate({ query: PublicSupplierSuggestQuerySchema }),
  businessControllerInstance.suggestSuppliers,
);
supplierRouter.get("/", validate({ query: PublicSupplierQuerySchema }), businessControllerInstance.listSuppliers);
supplierRouter.get("/:slug", validate({ params: BusinessSlugParamSchema }), businessControllerInstance.getSupplier);

const inputsPublicRouter = Router();
inputsPublicRouter.get(
  "/search-suggest",
  validate({ query: PublicSupplierSuggestQuerySchema }),
  businessControllerInstance.suggestInputs,
);
inputsPublicRouter.get("/", validate({ query: PublicSupplierQuerySchema }), businessControllerInstance.listInputs);
inputsPublicRouter.get("/:slug", validate({ params: BusinessSlugParamSchema }), businessControllerInstance.getInputsBusiness);

const equipmentPublicRouter = Router();
equipmentPublicRouter.get(
  "/search-suggest",
  validate({ query: PublicSupplierSuggestQuerySchema }),
  businessControllerInstance.suggestEquipment,
);
equipmentPublicRouter.get("/", validate({ query: PublicSupplierQuerySchema }), businessControllerInstance.listEquipment);
equipmentPublicRouter.get("/:slug", validate({ params: BusinessSlugParamSchema }), businessControllerInstance.getEquipmentBusiness);

export {
  applicationRouter as businessApplicationRoutes,
  meRouter as myBusinessRoutes,
  supplierRouter as supplierRoutes,
  inputsPublicRouter as inputsPublicRoutes,
  equipmentPublicRouter as equipmentPublicRoutes,
};
