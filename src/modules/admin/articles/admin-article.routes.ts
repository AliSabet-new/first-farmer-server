import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import {
  adminArticleController,
  adminArticleCoverUpload,
} from "@modules/admin/articles/admin-article.controller";
import {
  AdminArticleCreateBody,
  AdminArticleListQuery,
  AdminArticleUpdateBody,
} from "@modules/admin/articles/admin-article.dto";

const router = Router();

router.get("/", validate({ query: AdminArticleListQuery }), adminArticleController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminArticleController.findOne);
router.post("/", adminArticleCoverUpload, validate({ body: AdminArticleCreateBody }), adminArticleController.create);
router.patch(
  "/:id",
  adminArticleCoverUpload,
  validate({ params: AdminIntIdParamSchema, body: AdminArticleUpdateBody }),
  adminArticleController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminArticleController.remove);

export { router as adminArticleRoutes };
