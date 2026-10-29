import { Router } from "express";

import { validate } from "@/core";

import { blogControllerInstance } from "@modules/blog/blog.controller";
import {
  BlogFeedQuerySchema,
  BlogPodcastGroupSlugParamSchema,
  BlogPostIdParamSchema,
  BlogRecommendedQuerySchema,
} from "@modules/blog/blog.dto";

const router = Router();

router.get("/tags", blogControllerInstance.listTags);
router.get("/posts", validate({ query: BlogFeedQuerySchema }), blogControllerInstance.listPosts);
router.get("/spotlight", blogControllerInstance.getSpotlight);
router.get("/recommended", validate({ query: BlogRecommendedQuerySchema }), blogControllerInstance.listRecommended);
router.get("/podcast-groups", blogControllerInstance.listPodcastGroups);
router.get(
  "/podcast-groups/:slug",
  validate({ params: BlogPodcastGroupSlugParamSchema }),
  blogControllerInstance.getPodcastGroupBySlug,
);
router.get("/posts/:id", validate({ params: BlogPostIdParamSchema }), blogControllerInstance.getPostById);

export { router as blogRoutes };
