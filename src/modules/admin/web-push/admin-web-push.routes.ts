import { Router } from "express";

import { validate } from "@/core";

import { adminWebPushController } from "@/modules/admin/web-push/admin-web-push.controller";
import { AdminSendWebPushSchema, AdminWebPushSubscribersQuery } from "@/modules/admin/web-push/admin-web-push.dto";

const router = Router();

router.get("/stats", adminWebPushController.stats);
router.get("/subscribers", validate({ query: AdminWebPushSubscribersQuery }), adminWebPushController.subscribers);
router.post("/send", validate({ body: AdminSendWebPushSchema }), adminWebPushController.send);

export { router as adminWebPushRoutes };
