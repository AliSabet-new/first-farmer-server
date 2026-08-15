import { Router } from "express";

import { validate } from "@/core";

import { productAnalyticsControllerInstance } from "@modules/product-analytics/product-analytics.controller";
import { ProductAnalyticsQuerySchema } from "@modules/product-analytics/product-analytics.dto";

const router = Router();

router.get(
  "/owner-products",
  validate({ query: ProductAnalyticsQuerySchema }),
  productAnalyticsControllerInstance.ownerProductStats,
);

export { router as productAnalyticsRoutes };
