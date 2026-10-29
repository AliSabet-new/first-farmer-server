import { Router } from "express";

import { IMAGE_SIZES } from "@/common";
import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminPodcastGroupController } from "@modules/admin/podcast-groups/admin-podcast-group.controller";
import {
  AdminPodcastGroupCreateBody,
  AdminPodcastGroupListQuery,
  AdminPodcastGroupUpdateBody,
} from "@modules/admin/podcast-groups/admin-podcast-group.dto";

const router = Router();

const coverUpload = uploadMiddleware.fields(
  [{ name: "cover", maxCount: 1 }],
  {
    destination: "./public/podcast-groups",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 82, resize: IMAGE_SIZES.LARGE },
);

router.get("/", validate({ query: AdminPodcastGroupListQuery }), adminPodcastGroupController.find);
router.get(
  "/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminPodcastGroupController.findOne,
);
router.post(
  "/",
  coverUpload,
  validate({ body: AdminPodcastGroupCreateBody }),
  adminPodcastGroupController.create,
);
router.patch(
  "/:id",
  coverUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminPodcastGroupUpdateBody }),
  adminPodcastGroupController.update,
);
router.delete(
  "/:id",
  validate({ params: AdminIntIdParamSchema }),
  adminPodcastGroupController.remove,
);

export { router as adminPodcastGroupRoutes };
