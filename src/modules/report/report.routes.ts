import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { reportControllerInstance } from "@modules/report/report.controller";
import {
  CreateReportSchema,
  ReportIdParamSchema,
  ReportMineQuerySchema,
  UpdateReportSchema,
} from "@modules/report/report.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

router.get("/mine", validate({ query: ReportMineQuerySchema }), reportControllerInstance.listMine);
router.get("/mine/:id", validate({ params: ReportIdParamSchema }), reportControllerInstance.getMine);
router.post("/", validate({ body: CreateReportSchema }), reportControllerInstance.create);
router.patch(
  "/:id",
  validate({ params: ReportIdParamSchema, body: UpdateReportSchema }),
  reportControllerInstance.updateMine,
);
router.delete("/:id", validate({ params: ReportIdParamSchema }), reportControllerInstance.removeMine);

export { router as reportRoutes };
