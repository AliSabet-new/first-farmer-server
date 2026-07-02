import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminReportController } from "@modules/admin/reports/admin-report.controller";
import { AdminReportListQuery, AdminReportUpdateBody } from "@modules/admin/reports/admin-report.dto";

const router = Router();

router.get("/", validate({ query: AdminReportListQuery }), adminReportController.find);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminReportController.findOne);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: AdminReportUpdateBody }),
  adminReportController.update,
);
router.delete("/:id", validate({ params: AdminIntIdParamSchema }), adminReportController.remove);

export { router as adminReportRoutes };
