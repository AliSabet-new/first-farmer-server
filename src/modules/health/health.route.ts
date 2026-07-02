import { Router } from "express";

import { healthControllerInstance } from "@modules/health/health.controller";

const router = Router();

router.get("/check", healthControllerInstance.check);
router.get("/get-detail", healthControllerInstance.getDetail);

export { router as healthRoutes };
