import { Router } from "express";

import {
  adminSmsBroadcastController,
  adminSmsBroadcastUpload,
} from "@modules/admin/sms-broadcast/admin-sms-broadcast.controller";

const router = Router();

router.post("/", adminSmsBroadcastUpload, adminSmsBroadcastController.send);

export { router as adminSmsBroadcastRoutes };
