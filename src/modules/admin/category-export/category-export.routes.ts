import { Router } from "express";

import { validate } from "@/core";

import { adminCategoryExportController } from "@modules/admin/category-export/category-export.controller";
import { AdminCategoryExportQuery } from "@modules/admin/category-export/category-export.dto";

const router = Router();

router.get("/categories", adminCategoryExportController.listCategories);
router.get("/", validate({ query: AdminCategoryExportQuery }), adminCategoryExportController.exportFile);

export { router as adminCategoryExportRoutes };
