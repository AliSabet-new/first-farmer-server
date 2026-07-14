import { Router } from "express";
import { z } from "zod";

import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { AdminListingByPhoneQuery } from "@modules/admin/listings/admin-listing-by-phone.dto";
import { adminClassifiedListingController } from "@modules/admin/classified-listings/admin-classified-listing.controller";
import {
  AdminClassifiedCreateBody,
  AdminClassifiedListQuery,
  AdminClassifiedUpdateBody,
} from "@modules/admin/classified-listings/admin-classified-listing.dto";

const router = Router();

const mediaUpload = uploadMiddleware.multiple("media", 10, {
  destination: "./public/classified-listings",
  allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
});
const mediaParamSchema = z.object({
  id: z.coerce.number().int().positive(),
  mediaId: z.coerce.number().int().positive(),
});

router.get("/", validate({ query: AdminClassifiedListQuery }), adminClassifiedListingController.find);
router.get(
  "/by-phone",
  validate({ query: AdminListingByPhoneQuery }),
  adminClassifiedListingController.findByOwnerPhone,
);
router.post("/", mediaUpload, validate({ body: AdminClassifiedCreateBody }), adminClassifiedListingController.create);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminClassifiedListingController.findOne);
router.patch(
  "/:id",
  mediaUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminClassifiedUpdateBody }),
  adminClassifiedListingController.update,
);
router.post(
  "/:id/media",
  mediaUpload,
  validate({ params: AdminIntIdParamSchema }),
  adminClassifiedListingController.addMedia,
);
router.delete(
  "/:id/media/:mediaId",
  validate({ params: mediaParamSchema }),
  adminClassifiedListingController.removeMedia,
);
router.patch(
  "/:id/media/:mediaId/cover",
  validate({ params: mediaParamSchema }),
  adminClassifiedListingController.setCover,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminClassifiedListingController.remove);

export { router as adminClassifiedListingRoutes };
