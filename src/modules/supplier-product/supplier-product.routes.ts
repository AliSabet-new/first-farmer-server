import { Router } from "express";

import { IMAGE_SIZES } from "@/common";
import { authMiddlewareInstance, validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { supplierProductControllerInstance } from "@modules/supplier-product/supplier-product.controller";
import { ListingVisibilitySchema } from "@modules/listing/listing-feed.dto";
import {
  CreateSupplierProductSchema,
  ListMineSupplierProductsQuerySchema,
  ListSupplierProductsQuerySchema,
  MatchOwnerProductsQuerySchema,
  SupplierProductIdParamSchema,
  SupplierProductMediaIdParamSchema,
  UpdateSupplierProductSchema,
} from "@modules/supplier-product/supplier-product.dto";

const router = Router();

const mediaUpload = uploadMiddleware.fields([
  {
    name: "media",
    maxCount: 12,
    destination: "./public/supplier-products",
    sharp: { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
  },
]);

router.get("/", validate({ query: ListSupplierProductsQuerySchema }), supplierProductControllerInstance.listPublic);

router.get(
  "/mine",
  authMiddlewareInstance.authenticate,
  validate({ query: ListMineSupplierProductsQuerySchema }),
  supplierProductControllerInstance.listMine,
);
router.get(
  "/mine/matching-owner-products",
  authMiddlewareInstance.authenticate,
  validate({ query: MatchOwnerProductsQuerySchema }),
  supplierProductControllerInstance.listMatchingOwnerProducts,
);
router.get(
  "/mine/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: SupplierProductIdParamSchema }),
  supplierProductControllerInstance.getMineOne,
);

router.get("/:id", validate({ params: SupplierProductIdParamSchema }), supplierProductControllerInstance.getOne);

router.post(
  "/",
  authMiddlewareInstance.authenticate,
  mediaUpload,
  validate({ body: CreateSupplierProductSchema }),
  supplierProductControllerInstance.create,
);
router.patch(
  "/:id/visibility",
  authMiddlewareInstance.authenticate,
  validate({ params: SupplierProductIdParamSchema, body: ListingVisibilitySchema }),
  supplierProductControllerInstance.setVisibility,
);
router.patch(
  "/:id",
  authMiddlewareInstance.authenticate,
  mediaUpload,
  validate({ params: SupplierProductIdParamSchema, body: UpdateSupplierProductSchema }),
  supplierProductControllerInstance.update,
);
router.delete(
  "/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: SupplierProductIdParamSchema }),
  supplierProductControllerInstance.remove,
);
router.post(
  "/:id/media",
  authMiddlewareInstance.authenticate,
  mediaUpload,
  validate({ params: SupplierProductIdParamSchema }),
  supplierProductControllerInstance.addMedia,
);
router.delete(
  "/:id/media/:mediaId",
  authMiddlewareInstance.authenticate,
  validate({ params: SupplierProductMediaIdParamSchema }),
  supplierProductControllerInstance.removeMedia,
);

export { router as supplierProductRoutes };
