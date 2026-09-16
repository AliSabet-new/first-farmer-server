import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { serviceProvidersControllerInstance } from "@modules/service-providers/service.controller";
import {
  AdminServiceProfileQuerySchema,
  AdminServiceProfileStatusSchema,
} from "@modules/service-providers/service.dto";

const router = Router();
const c = serviceProvidersControllerInstance;

router.get("/", validate({ query: AdminServiceProfileQuerySchema }), c.adminListProfiles);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), c.adminGetProfile);
router.post(
  "/:id/status",
  validate({ params: AdminIntIdParamSchema, body: AdminServiceProfileStatusSchema }),
  c.adminSetProfileStatus,
);

export { router as adminServiceProfileRoutes };
