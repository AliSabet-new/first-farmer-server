import { Router } from "express";

import { validate } from "@/core";

import { catalogProductControllerInstance } from "@modules/catalog-product/catalog-product.controller";
import { CatalogProductListQuerySchema } from "@modules/catalog-product/catalog-product.dto";

const router = Router();

router.get("/", validate({ query: CatalogProductListQuerySchema }), catalogProductControllerInstance.list);

export { router as catalogProductRoutes };
