import { Router } from "express";

import { IMAGE_SIZES } from "@/common";
import { validate } from "@/core";
import uploadMiddleware from "@/core/middlewares/upload/upload.middleware";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminCategoryController } from "@modules/admin/categories/admin-category.controller";
import {
  AdminCategoryCreateBody,
  AdminCategoryItemsQuery,
  AdminCategoryListQuery,
  AdminCategoryUpdateBody,
} from "@modules/admin/categories/admin-category.dto";

const router = Router();

const iconUpload = uploadMiddleware.fields(
  [{ name: "icon", maxCount: 1 }],
  {
    destination: "./public/categories",
    allowedExtensions: uploadMiddleware.getExtensionPreset("images"),
  },
  { format: "webp", quality: 80, resize: IMAGE_SIZES.SMALL },
);

router.get("/", validate({ query: AdminCategoryListQuery }), adminCategoryController.find);
router.get(
  "/:id/items",
  validate({ params: AdminIntIdParamSchema, query: AdminCategoryItemsQuery }),
  adminCategoryController.listTitles,
);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminCategoryController.findOne);
router.post("/", iconUpload, validate({ body: AdminCategoryCreateBody }), adminCategoryController.create);
router.patch(
  "/:id",
  iconUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminCategoryUpdateBody }),
  adminCategoryController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminCategoryController.remove);

export { router as adminCategoryRoutes };
