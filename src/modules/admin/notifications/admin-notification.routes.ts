import { Router } from "express";

import { validate } from "@/core";

import { AdminIntIdParamSchema } from "@modules/admin/shared.dto";
import { adminNotificationController } from "@modules/admin/notifications/admin-notification.controller";
import {
  AdminNotificationDeleteQuery,
  BulkDeleteNotificationsBody,
  CreateNotificationBody,
  FindNotificationsQuery,
  UpdateNotificationBody,
} from "@modules/admin/notifications/admin-notification.dto";

const router = Router();

router.get("/", validate({ query: FindNotificationsQuery }), adminNotificationController.find);
router.post("/bulk-delete", validate({ body: BulkDeleteNotificationsBody }), adminNotificationController.bulkRemove);
router.get("/:id", validate({ params: AdminIntIdParamSchema }), adminNotificationController.findOne);
router.post("/", validate({ body: CreateNotificationBody }), adminNotificationController.create);
router.patch(
  "/:id",
  validate({ params: AdminIntIdParamSchema, body: UpdateNotificationBody }),
  adminNotificationController.update,
);
router.delete(
  "/:id",
  validate({ params: AdminIntIdParamSchema, query: AdminNotificationDeleteQuery }),
  adminNotificationController.remove,
);

export { router as adminNotificationRoutes };
