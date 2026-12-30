import { Router } from "express";

import { validate } from "@/core";

import { adminUserReportController } from "@modules/admin/user-reports/admin-user-report.controller";
import {
  AdminUserAdReportQuery,
  AdminUserProductReportQuery,
} from "@modules/admin/user-reports/admin-user-report.dto";

const router = Router();

router.get("/products", validate({ query: AdminUserProductReportQuery }), adminUserReportController.productReport);
router.get("/products/export", validate({ query: AdminUserProductReportQuery }), adminUserReportController.exportProductReport);
router.get("/ads", validate({ query: AdminUserAdReportQuery }), adminUserReportController.adReport);
router.get("/ads/export", validate({ query: AdminUserAdReportQuery }), adminUserReportController.exportAdReport);

export { router as adminUserReportRoutes };
