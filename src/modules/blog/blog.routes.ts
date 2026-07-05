import { Router } from "express";

import { validate } from "@/core";

import { blogControllerInstance } from "@modules/blog/blog.controller";
import {
  BlogFeedQuerySchema,
  BlogPostIdParamSchema,
  BlogRecommendedQuerySchema,
} from "@modules/blog/blog.dto";

const router = Router();

router.get("/categories", blogControllerInstance.listCategories);
router.get("/posts", validate({ query: BlogFeedQuerySchema }), blogControllerInstance.listPosts);
router.get("/spotlight", blogControllerInstance.getSpotlight);
router.get("/recommended", validate({ query: BlogRecommendedQuerySchema }), blogControllerInstance.listRecommended);
router.get("/posts/:id", validate({ params: BlogPostIdParamSchema }), blogControllerInstance.getPostById);

export { router as blogRoutes };
