import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminCrmController } from "@modules/admin/crm/admin-crm.controller";
import { AdminCrmExportQuery, AdminCrmListQuery } from "@modules/admin/crm/admin-crm.dto";

const router = Router();

router.get("/", validate({ query: AdminCrmListQuery }), adminCrmController.list);
router.get("/export/users", validate({ query: AdminCrmExportQuery }), adminCrmController.exportUsers);
router.get("/export/ads", validate({ query: AdminCrmExportQuery }), adminCrmController.exportAds);
router.get("/export/advertisements", validate({ query: AdminCrmExportQuery }), adminCrmController.exportAds);
router.get("/export/products", validate({ query: AdminCrmExportQuery }), adminCrmController.exportProducts);
router.get("/export/properties", validate({ query: AdminCrmExportQuery }), adminCrmController.exportProducts);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminCrmController.findOne);

export { router as adminCrmRoutes };
