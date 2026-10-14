import { Router } from "express";

import { authMiddlewareInstance, validate } from "@/core";

import { webPushControllerInstance } from "@/modules/web-push/web-push.controller";
import {
  RemoveWebPushSubscriptionSchema,
  SaveWebPushSubscriptionSchema,
} from "@/modules/web-push/web-push.dto";

const router = Router();

router.get("/vapid-public-key", webPushControllerInstance.publicKey);
router.post(
  "/subscriptions",
  authMiddlewareInstance.authenticate,
  validate({ body: SaveWebPushSubscriptionSchema }),
  webPushControllerInstance.save,
);
router.delete(
  "/subscriptions",
  authMiddlewareInstance.authenticate,
  validate({ body: RemoveWebPushSubscriptionSchema }),
  webPushControllerInstance.remove,
);

export { router as webPushRoutes };
