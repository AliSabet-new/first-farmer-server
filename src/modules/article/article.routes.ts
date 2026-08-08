import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { articleControllerInstance, articleCoverUpload } from "@modules/article/article.controller";
import {
  ArticleBreakingNewsQuerySchema,
  ArticleFeedQuerySchema,
  ArticleIdParamSchema,
  ArticleMineQuerySchema,
  ArticleSlugParamSchema,
  CreateArticleSchema,
  UpdateArticleSchema,
} from "@modules/article/article.dto";

const router = Router();

router.get("/", validate({ query: ArticleFeedQuerySchema }), articleControllerInstance.listFeed);
router.get(
  "/breaking-news",
  validate({ query: ArticleBreakingNewsQuerySchema }),
  articleControllerInstance.listBreakingNews,
);
router.get("/slug/:slug", validate({ params: ArticleSlugParamSchema }), articleControllerInstance.getPublicBySlug);

router.get(
  "/mine",
  authMiddlewareInstance.authenticate,
  validate({ query: ArticleMineQuerySchema }),
  articleControllerInstance.listMine,
);

router.get(
  "/mine/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: ArticleIdParamSchema }),
  articleControllerInstance.getMine,
);

router.get("/:id", validate({ params: ArticleIdParamSchema }), articleControllerInstance.getPublicById);

router.post(
  "/",
  authMiddlewareInstance.authenticate,
  articleCoverUpload,
  validate({ body: CreateArticleSchema }),
  articleControllerInstance.create,
);

router.patch(
  "/:id",
  authMiddlewareInstance.authenticate,
  articleCoverUpload,
  validate({ params: ArticleIdParamSchema, body: UpdateArticleSchema }),
  articleControllerInstance.update,
);

router.delete(
  "/:id",
  authMiddlewareInstance.authenticate,
  validate({ params: ArticleIdParamSchema }),
  articleControllerInstance.remove,
);

export { router as articleRoutes };
