import { Router } from "express";

import {
  adminSmsBroadcastController,
  adminSmsBroadcastUpload,
} from "@modules/admin/sms-broadcast/admin-sms-broadcast.controller";

const router = Router();

router.get("/contacts", adminSmsBroadcastController.list);
router.post("/preview", adminSmsBroadcastUpload, adminSmsBroadcastController.preview);
router.post("/send", adminSmsBroadcastController.send);
router.post("/keep", adminSmsBroadcastController.keep);

export { router as adminSmsBroadcastRoutes };
