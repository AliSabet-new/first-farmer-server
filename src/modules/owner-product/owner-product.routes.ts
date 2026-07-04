import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { ownerProductControllerInstance, ownerProductMediaUpload } from "@modules/owner-product/owner-product.controller";
import {
  CreateOwnerProductSchema,
  OwnerProductFeedQuerySchema,
  OwnerProductIdParamSchema,
  OwnerProductMineQuerySchema,
  UpdateOwnerProductSchema,
} from "@modules/owner-product/owner-product.dto";
import { ListingRecentQuerySchema } from "@modules/listing/listing-feed.dto";

const router = Router();

router.get("/", validate({ query: OwnerProductFeedQuerySchema }), ownerProductControllerInstance.listFeed);
router.get(
  "/recent",
  validate({ query: ListingRecentQuerySchema }),
  ownerProductControllerInstance.listRecentForLanding,
);
router.get(
  "/special-sales",
  validate({ query: ListingRecentQuerySchema }),
  ownerProductControllerInstance.listSpecialSales,
);

router.get(
  "/mine",
  authMiddlewareInstance.authenticate,
  validate({ query: OwnerProductMineQuerySchema }),
  ownerProductControllerInstance.listMine,
);

router.get(
  "/mine/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: OwnerProductIdParamSchema }),
  ownerProductControllerInstance.getMine,
);

router.get("/:id", validate({ params: OwnerProductIdParamSchema }), ownerProductControllerInstance.getPublic);

router.post(
  "/",
  authMiddlewareInstance.authenticate,
  ownerProductMediaUpload,
  validate({ body: CreateOwnerProductSchema }),
  ownerProductControllerInstance.create,
);

router.patch(
  "/:id",
  authMiddlewareInstance.authenticate,
  ownerProductMediaUpload,
  validate({ params: OwnerProductIdParamSchema, body: UpdateOwnerProductSchema }),
  ownerProductControllerInstance.update,
);

router.delete(
  "/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: OwnerProductIdParamSchema }),
  ownerProductControllerInstance.remove,
);

export { router as ownerProductRoutes };
