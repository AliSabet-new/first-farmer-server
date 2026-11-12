import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { identityController } from "@modules/identity/identity.controller";
import { ShahkarCheckBodySchema } from "@modules/identity/identity.dto";

const router = Router();

router.use(authMiddlewareInstance.authenticate);

/** Verify national ID belongs to the caller's account phone (Shahkar). */
router.post(
  "/shahkar-check",
  validate({ body: ShahkarCheckBodySchema }),
  identityController.checkShahkar,
);

export { router as identityRoutes };
