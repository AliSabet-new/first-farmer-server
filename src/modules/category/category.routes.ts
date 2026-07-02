import { Router } from "express";

import { validate } from "@/core";

import { categoryControllerInstance } from "@modules/category/category.controller";
import {
  CategoryIdParamSchema,
  CategoryListQuerySchema,
  CategoryTreeQuerySchema,
} from "@modules/category/category.dto";

const router = Router();

router.get("/tree", validate({ query: CategoryTreeQuerySchema }), categoryControllerInstance.tree);
router.get("/", validate({ query: CategoryListQuerySchema }), categoryControllerInstance.list);
router.get("/:id", validate({ params: CategoryIdParamSchema }), categoryControllerInstance.getPublic);

export { router as categoryRoutes };
