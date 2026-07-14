import { Router } from "express";
import { z } from "zod";

import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { AdminListingByPhoneQuery } from "@modules/admin/listings/admin-listing-by-phone.dto";
import { adminOwnerProductController } from "@modules/admin/owner-products/admin-owner-product.controller";
import {
  AdminOwnerProductCreateBody,
  AdminOwnerProductListQuery,
  AdminOwnerProductUpdateBody,
} from "@modules/admin/owner-products/admin-owner-product.dto";

const router = Router();

const mediaUpload = uploadMiddleware.multiple("media", 10, {
  destination: "./public/owner-products",
  allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
});
const mediaParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  mediaId: z.coerce.number().int().positive(),
});

router.get("/", validate({ query: AdminOwnerProductListQuery }), adminOwnerProductController.find);
router.get(
  "/by-phone",
  validate({ query: AdminListingByPhoneQuery }),
  adminOwnerProductController.findByOwnerPhone,
);
router.post("/", mediaUpload, validate({ body: AdminOwnerProductCreateBody }), adminOwnerProductController.create);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminOwnerProductController.findOne);
router.patch(
  "/:id",
  mediaUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminOwnerProductUpdateBody }),
  adminOwnerProductController.update,
);
router.post("/:id/media", mediaUpload, validate({ params: AdminIntIdParamSchema }), adminOwnerProductController.addMedia);
router.delete(
  "/:id/media/:mediaId",
  validate({ params: mediaParamSchema }),
  adminOwnerProductController.removeMedia,
);
router.patch(
  "/:id/media/:mediaId/cover",
  validate({ params: mediaParamSchema }),
  adminOwnerProductController.setCover,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminOwnerProductController.remove);

export { router as adminOwnerProductRoutes };
