import { Router } from "express";

import { IMAGE_SIZES } from "@/common";
import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminTagController } from "@modules/admin/tags/admin-tag.controller";
import {
  AdminTagCreateBody,
  AdminTagListQuery,
  AdminTagUpdateBody,
} from "@modules/admin/tags/admin-tag.dto";

const router = Router();

const iconUpload = uploadMiddleware.fields(
  [{ name: "icon", maxCount: 1 }],
  {
    destination: "./public/tags",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 80, resize: IMAGE_SIZES.SMALL },
);

router.get("/", validate({ query: AdminTagListQuery }), adminTagController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminTagController.findOne);
router.post("/", iconUpload, validate({ body: AdminTagCreateBody }), adminTagController.create);
router.patch(
  "/:id",
  iconUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminTagUpdateBody }),
  adminTagController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminTagController.remove);

export { router as adminTagRoutes };
